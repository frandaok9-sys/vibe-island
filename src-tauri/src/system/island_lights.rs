//! Vibe Island fork: the island's lights for what happens outside it (IslandLights.tsx). The
//! system volume when it changes (the volume keys, the flyout, another app), and the apps that
//! use the microphone, the camera or the screen (privacy_use.rs). One thread sleeps until Windows
//! says either changed: the audio endpoint calls back, and the consent store's registry keys are
//! watched. It polls only what has no event: the default output device, a capture whose app may
//! have died, and everything when an event cannot be had. A second thread waits on WMI for the
//! laptop panel's brightness changes.

use serde::Serialize;
use std::{
    sync::{Arc, Mutex},
    thread,
    time::{Duration, Instant},
};
use windows::Win32::System::Registry::HKEY_CURRENT_USER;
use tauri::{AppHandle, Emitter};

use super::privacy_use::{self, Device};
use crate::win32::{
    audio::{AudioDevices, OutputRole, OutputVolume, VolumeChanges},
    brightness::Brightness,
    com::ComApartment,
    registry_watch::KeyWatch,
    signal::{wait_any, Signal},
};

// Mirrored in src/windows/island/api.ts.
pub(crate) const SYSTEM_VOLUME_CHANGED_EVENT: &str = "system-volume-changed";
pub(crate) const PRIVACY_IN_USE_CHANGED_EVENT: &str = "privacy-in-use-changed";
pub(crate) const SYSTEM_BRIGHTNESS_CHANGED_EVENT: &str = "system-brightness-changed";

/// Without the endpoint's callback the volume is read this often: the light follows a held key.
const VOLUME_POLL: Duration = Duration::from_millis(120);
/// While something captures, and without the registry watch: an app that dies mid-capture
/// writes nothing, so its process is looked for again.
const PRIVACY_POLL: Duration = Duration::from_millis(1500);
/// With the registry watched and nothing capturing: only in case a change was missed.
const PRIVACY_IDLE_POLL: Duration = Duration::from_secs(30);
/// Windows writes a capture's start and stop as several values: read them once they are all in.
const PRIVACY_SETTLE: Duration = Duration::from_millis(100);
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
        let volume_changed = Signal::new().ok().map(Arc::new);
        let mut volume = VolumeWatch { changed: volume_changed.clone(), ..VolumeWatch::default() };
        let mut privacy = PrivacyWatch::new();
        loop {
            if let Some(change) = volume.poll() {
                let _ = app.emit(SYSTEM_VOLUME_CHANGED_EVENT, change);
            }
            if let Some(current) = privacy.poll() {
                let _ = app.emit(PRIVACY_IN_USE_CHANGED_EVENT, current);
            }
            let mut signals: Vec<&Signal> = volume_changed.as_deref().into_iter().collect();
            let own = signals.len();
            signals.extend(privacy.stores.iter().map(KeyWatch::changed));
            let next_look = volume.next_look().min(privacy.next);
            if let Some(store) = wait_any(&signals, next_look.saturating_duration_since(Instant::now())).and_then(|set| set.checked_sub(own)) {
                privacy.store_changed(store);
            }
        }
    });
}

/// The apps capturing now, read when the consent store changed and, while any captures, at a
/// walking pace.
struct PrivacyWatch {
    /// One watch per device's key; empty when any of them cannot be watched.
    stores: Vec<KeyWatch>,
    next: Instant,
}

impl PrivacyWatch {
    fn new() -> Self {
        let stores = [Device::Microphone, Device::Camera, Device::Screen]
            .into_iter()
            .map(|device| KeyWatch::subtree(HKEY_CURRENT_USER, &privacy_use::store_path(device)))
            .collect::<Option<Vec<_>>>()
            .unwrap_or_default();
        Self { stores, next: Instant::now() }
    }

    /// What captures now, when it is time to look and that differs from the last look.
    fn poll(&mut self) -> Option<PrivacyInUse> {
        let now = Instant::now();
        if now < self.next {
            return None;
        }
        let current = PrivacyInUse {
            microphone: privacy_use::read(Device::Microphone),
            camera: privacy_use::read(Device::Camera),
            screen: privacy_use::read(Device::Screen),
        };
        self.next = now + next_privacy_look(current.any(), !self.stores.is_empty());
        let mut state = PRIVACY.lock().unwrap_or_else(|poison| poison.into_inner());
        (*state != current).then(|| {
            *state = current.clone();
            current
        })
    }

    /// The key of `stores[index]` was written: watch it again and look soon.
    fn store_changed(&mut self, index: usize) {
        if !self.stores.get(index).is_some_and(KeyWatch::arm) {
            self.stores.clear();
        }
        self.next = self.next.min(Instant::now() + PRIVACY_SETTLE);
    }
}

/// How long until the consent store is read again with nothing reported changed.
fn next_privacy_look(capturing: bool, watched: bool) -> Duration {
    if capturing || !watched { PRIVACY_POLL } else { PRIVACY_IDLE_POLL }
}

impl PrivacyInUse {
    fn any(&self) -> bool {
        !(self.microphone.is_empty() && self.camera.is_empty() && self.screen.is_empty())
    }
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
    /// Set by the output at every change, while `subscription` lives; without it the volume is polled.
    changed: Option<Arc<Signal>>,
    subscription: Option<VolumeChanges>,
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
            self.subscription = None;
            self.output = None;
            self.last = None;
            return None;
        };
        self.last.replace(now).filter(|before| is_change(*before, now)).map(|_| now)
    }

    /// When to call `poll` next if the output reports nothing before.
    fn next_look(&self) -> Instant {
        let refresh = self.next_refresh.unwrap_or_else(Instant::now);
        if self.output.is_some() && self.subscription.is_none() {
            refresh.min(Instant::now() + VOLUME_POLL)
        } else {
            refresh
        }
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
            self.subscription = None;
            self.output = None;
            return;
        };
        let Ok(id) = device.id() else {
            return;
        };
        if self.output.as_ref().is_some_and(|(current, _)| *current == id) {
            return;
        }
        // The old output's subscription goes first: its changes are not this one's.
        self.subscription = None;
        self.output = device.volume().ok().map(|volume| (id, volume));
        self.subscription = self.output.as_ref().zip(self.changed.clone()).and_then(|((_, volume), changed)| volume.changes(changed).ok());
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
    fn the_consent_store_is_read_slowly_only_when_watched_and_idle() {
        assert_eq!(next_privacy_look(false, true), PRIVACY_IDLE_POLL);
        assert_eq!(next_privacy_look(true, true), PRIVACY_POLL);
        assert_eq!(next_privacy_look(false, false), PRIVACY_POLL);
    }

    #[test]
    #[ignore = "requires a live default Windows multimedia output"]
    fn a_change_of_the_volume_sets_the_signal() {
        let _apartment = ComApartment::multithreaded().unwrap();
        let changed = Arc::new(Signal::new().unwrap());
        let mut watch = VolumeWatch { changed: Some(changed.clone()), ..VolumeWatch::default() };
        assert_eq!(watch.poll(), None);
        assert!(watch.subscription.is_some());
        let set = |watch: &VolumeWatch, level: f32| watch.output.as_ref().unwrap().1.set_level(level).unwrap();
        let level = watch.last.unwrap().level;
        set(&watch, if level > 0.5 { level - 0.04 } else { level + 0.04 });
        assert_eq!(wait_any(&[&changed], Duration::from_secs(5)), Some(0));
        assert!(watch.poll().is_some());
        set(&watch, level);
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
