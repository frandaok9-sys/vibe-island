//! Vibe Island fork: the island's lights for what happens outside it (IslandLights.tsx). The
//! system volume when it changes (the volume keys, the flyout, another app), and the apps that
//! use the microphone, the camera or the screen (privacy_use.rs). One thread polls both: the
//! volume often enough that the light follows a held key, the consent store at a walking pace. A
//! second one waits on WMI for the laptop panel's brightness changes.

use serde::Serialize;
use std::{
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter};

use super::privacy_use::{self, Device};
use crate::win32::{
    audio::{AudioDevices, OutputRole, OutputVolume},
    brightness::Brightness,
    com::ComApartment,
};

// Mirrored in src/windows/island/api.ts.
pub(crate) const SYSTEM_VOLUME_CHANGED_EVENT: &str = "system-volume-changed";
pub(crate) const PRIVACY_IN_USE_CHANGED_EVENT: &str = "privacy-in-use-changed";
pub(crate) const SYSTEM_BRIGHTNESS_CHANGED_EVENT: &str = "system-brightness-changed";

const VOLUME_POLL: Duration = Duration::from_millis(120);
const PRIVACY_POLL: Duration = Duration::from_millis(1500);
/// How often the default output is looked up again (a headset plugged in, a new default).
const DEVICE_REFRESH: Duration = Duration::from_secs(3);
/// The volume keys step by 2%; smaller drifts are not something the user did.
const LEVEL_STEP: f32 = 0.005;
/// How long one wait for a brightness change lasts: short enough that a WMI restart is noticed.
const BRIGHTNESS_WAIT: Duration = Duration::from_secs(2);
/// Without a panel WMI controls (a desktop monitor), or after WMI restarted, look again this late.
const BRIGHTNESS_RETRY: Duration = Duration::from_secs(30);

/// Mirrored by SystemVolume in src/windows/island/api.ts.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemVolume {
    level: f32,
    muted: bool,
}

/// Mirrored by PrivacyInUse in src/windows/island/api.ts.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrivacyInUse {
    microphone: Vec<String>,
    camera: Vec<String>,
    screen: Vec<String>,
}

/// Mirrored by SystemBrightness in src/windows/island/api.ts. Level is 0..1, like the volume.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemBrightness {
    level: f32,
}

static PRIVACY: Mutex<PrivacyInUse> =
    Mutex::new(PrivacyInUse { microphone: Vec::new(), camera: Vec::new(), screen: Vec::new() });

/// The apps capturing now, for an island that just loaded and missed the last change.
#[tauri::command]
pub(crate) fn get_privacy_in_use() -> PrivacyInUse {
    PRIVACY.lock().unwrap_or_else(|poison| poison.into_inner()).clone()
}

pub(crate) fn start(app: &AppHandle) {
    start_brightness(app);
    let app = app.clone();
    let _ = thread::Builder::new().name("island-lights".into()).spawn(move || {
        let Ok(_apartment) = ComApartment::multithreaded() else {
            return;
        };
        let mut volume = VolumeWatch::default();
        let mut next_privacy = Instant::now();
        loop {
            if let Some(change) = volume.poll() {
                let _ = app.emit(SYSTEM_VOLUME_CHANGED_EVENT, change);
            }
            if Instant::now() >= next_privacy {
                next_privacy = Instant::now() + PRIVACY_POLL;
                let current = PrivacyInUse {
                    microphone: privacy_use::read(Device::Microphone),
                    camera: privacy_use::read(Device::Camera),
                    screen: privacy_use::read(Device::Screen),
                };
                let changed = {
                    let mut state = PRIVACY.lock().unwrap_or_else(|poison| poison.into_inner());
                    *state != current && {
                        *state = current.clone();
                        true
                    }
                };
                if changed {
                    let _ = app.emit(PRIVACY_IN_USE_CHANGED_EVENT, current);
                }
            }
            thread::sleep(VOLUME_POLL);
        }
    });
}

/// Every change of the laptop panel's brightness, as WMI reports it. Waits in short steps so a
/// WMI restart breaks the wait and the subscription is made again.
fn start_brightness(app: &AppHandle) {
    let app = app.clone();
    let _ = thread::Builder::new().name("island-brightness".into()).spawn(move || {
        let Ok(_apartment) = ComApartment::multithreaded() else {
            return;
        };
        loop {
            // The services object stays alive with the subscription it made.
            let subscription = Brightness::connect().and_then(|wmi| {
                let panel = wmi.current()?;
                let changes = wmi.changes()?;
                Ok((wmi, panel, changes))
            });
            if let Ok((_wmi, Some(_), changes)) = subscription {
                while let Ok(change) = changes.next(BRIGHTNESS_WAIT) {
                    if let Some(percent) = change {
                        let level = f32::from(percent) / 100.0;
                        let _ = app.emit(SYSTEM_BRIGHTNESS_CHANGED_EVENT, SystemBrightness { level });
                    }
                }
            }
            thread::sleep(BRIGHTNESS_RETRY);
        }
    });
}

/// The default output's volume, reporting only changes: not the first reading, and not the jump
/// when the default device changes, which the user did not make with the volume.
#[derive(Default)]
struct VolumeWatch {
    devices: Option<AudioDevices>,
    output: Option<(String, OutputVolume)>,
    next_refresh: Option<Instant>,
    last: Option<SystemVolume>,
}

impl VolumeWatch {
    fn poll(&mut self) -> Option<SystemVolume> {
        if self.next_refresh.is_none_or(|at| at <= Instant::now()) {
            self.refresh();
        }
        let reading = self.output.as_ref().and_then(|(_, volume)| {
            Some(SystemVolume { level: volume.level().ok()?.clamp(0.0, 1.0), muted: volume.muted().ok()? })
        });
        let Some(now) = reading else {
            // The device went away or the audio service restarted: look again soon, from scratch.
            self.output = None;
            self.last = None;
            return None;
        };
        self.last.replace(now).filter(|before| is_change(*before, now)).map(|_| now)
    }

    fn refresh(&mut self) {
        self.next_refresh = Some(Instant::now() + DEVICE_REFRESH);
        if self.devices.is_none() {
            self.devices = AudioDevices::open().ok();
        }
        let Some(devices) = &self.devices else {
            return;
        };
        let Ok(device) = devices.default_output(OutputRole::Multimedia) else {
            self.devices = None;
            self.output = None;
            return;
        };
        let Ok(id) = device.id() else {
            return;
        };
        if self.output.as_ref().is_some_and(|(current, _)| *current == id) {
            return;
        }
        self.output = device.volume().ok().map(|volume| (id, volume));
        self.last = None;
    }
}

fn is_change(before: SystemVolume, now: SystemVolume) -> bool {
    before.muted != now.muted || (before.level - now.level).abs() >= LEVEL_STEP
}

#[cfg(test)]
mod tests {
    use super::*;

    fn volume(level: f32, muted: bool) -> SystemVolume {
        SystemVolume { level, muted }
    }

    #[test]
    fn a_key_step_or_a_mute_is_a_change_and_drift_is_not() {
        assert!(is_change(volume(0.5, false), volume(0.52, false)));
        assert!(is_change(volume(0.5, false), volume(0.5, true)));
        assert!(!is_change(volume(0.5, false), volume(0.5001, false)));
    }

    #[test]
    #[ignore = "requires a live default Windows multimedia output"]
    fn the_first_reading_is_a_baseline_not_a_change() {
        let _apartment = ComApartment::multithreaded().unwrap();
        let mut watch = VolumeWatch::default();
        assert_eq!(watch.poll(), None);
        assert!(watch.last.is_some());
        assert_eq!(watch.poll(), None);
    }
}
