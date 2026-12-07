//! Vibe Island fork: which apps use the microphone, the camera or the screen right now, for the island's
//! privacy light (IslandLights.tsx). Read from the consent store Windows keeps for its own
//! indicator: every app that asked has a key with `LastUsedTimeStart`/`LastUsedTimeStop`
//! (FILETIMEs), and the stop is 0 while it captures.
//!
//! A stop of 0 also stays behind when an app dies mid-capture or the PC loses power, and the
//! light must never claim a capture that is over. So an entry counts only when it started after
//! boot and a process that can hold it is still running, one that started before the capture did
//! (a later instance is a restart, not the one that held it).

use std::path::Path;

use windows::Win32::System::Registry::HKEY_CURRENT_USER;

use crate::win32;

const CONSENT_STORE: &str = r"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore";
const NON_PACKAGED: &str = "NonPackaged";

/// Not news: Jarvis (tools/jarvis) listens all the time by design, and the island itself.
const IGNORED_EXECUTABLES: [&str; 2] = ["jarvis.exe", "fly-island.exe"];

/// How much later than the capture's start the holder may seem to have started (FILETIME ticks
/// of 100 ns). Windows stamps the start when the stream opens, after the process exists, so this
/// only covers rounding between the two clocks.
const START_SLACK: u64 = 2 * 10_000_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Device {
    Microphone,
    Camera,
    /// Capturing the screen without the yellow border Windows draws otherwise: sharing it in a
    /// browser call, the Snipping Tool recorder. Captures with the border need no light here.
    Screen,
}

impl Device {
    fn store_key(self) -> &'static str {
        match self {
            Self::Microphone => "microphone",
            Self::Camera => "webcam",
            Self::Screen => "graphicsCaptureWithoutBorder",
        }
    }
}

/// One app's entry in the consent store.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct ConsentEntry {
    /// A desktop app's executable path, with `#` for `\` as the store writes it; a packaged
    /// app's package family name (`Microsoft.WindowsCamera_8wekyb3d8bbwe`).
    pub key: String,
    pub packaged: bool,
    pub start: u64,
    pub stop: u64,
}

impl ConsentEntry {
    fn executable_path(&self) -> String {
        self.key.replace('#', "\\")
    }

    fn is_ignored(&self) -> bool {
        !self.packaged
            && Path::new(&self.executable_path())
                .file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| IGNORED_EXECUTABLES.iter().any(|ignored| ignored.eq_ignore_ascii_case(name)))
    }
}

/// The names of the apps capturing now, sorted, each once. `holders` gives the start times of
/// the running processes that could hold an entry.
pub(super) fn in_use(entries: &[ConsentEntry], boot: u64, mut holders: impl FnMut(&ConsentEntry) -> Vec<u64>) -> Vec<String> {
    let mut names: Vec<String> = entries
        .iter()
        .filter(|entry| entry.stop == 0 && entry.start > boot && !entry.is_ignored())
        .filter(|entry| holders(entry).iter().any(|&started| started <= entry.start.saturating_add(START_SLACK)))
        .map(display_name)
        .collect();
    names.sort_unstable();
    names.dedup();
    names
}

/// A short name for the island: "Chrome", "Teams", "Windows Camera".
pub(super) fn display_name(entry: &ConsentEntry) -> String {
    let raw = if entry.packaged {
        // Family name: <Publisher.Name>_<PublisherId>; the name's last dotted part is the app.
        let name = entry.key.rsplit_once('_').map_or(entry.key.as_str(), |(name, _)| name);
        name.rsplit('.').next().unwrap_or(name).to_string()
    } else {
        Path::new(&entry.executable_path())
            .file_stem()
            .and_then(|stem| stem.to_str())
            .unwrap_or(&entry.key)
            .to_string()
    };
    let known = match raw.to_ascii_lowercase().as_str() {
        "chrome" => Some("Chrome"),
        "msedge" | "msedgewebview2" => Some("Edge"),
        "firefox" => Some("Firefox"),
        "brave" => Some("Brave"),
        "opera" | "opera_gx" => Some("Opera"),
        "discord" => Some("Discord"),
        "ms-teams" | "teams" | "msteams" => Some("Teams"),
        "zoom" => Some("Zoom"),
        "obs64" | "obs32" => Some("OBS"),
        "whatsapp" | "whatsappdesktop" | "whatsapp.root" => Some("WhatsApp"),
        "telegram" | "telegramdesktop" => Some("Telegram"),
        "slack" => Some("Slack"),
        "windowscamera" => Some("Camera"),
        "windowssoundrecorder" => Some("Sound Recorder"),
        "screensketch" => Some("Snipping Tool"),
        _ => None,
    };
    known.map_or_else(|| split_words(&raw), str::to_string)
}

/// "WindowsCamera" -> "Windows Camera"; "VALORANT-Win64-Shipping" -> "VALORANT".
fn split_words(raw: &str) -> String {
    let base = raw.split(['-', '_']).next().filter(|part| !part.is_empty()).unwrap_or(raw);
    let mut out = String::with_capacity(base.len() + 4);
    let mut previous: Option<char> = None;
    for character in base.chars() {
        if previous.is_some_and(|before| before.is_lowercase()) && character.is_uppercase() {
            out.push(' ');
        }
        out.push(character);
        previous = Some(character);
    }
    let mut chars = out.chars();
    chars.next().map_or_else(String::new, |first| first.to_uppercase().chain(chars).collect())
}

/// Apps capturing from `device` now, as display names.
/// The key under HKEY_CURRENT_USER where Windows writes every use of `device`.
pub(super) fn store_path(device: Device) -> String {
    format!(r"{CONSENT_STORE}\{}", device.store_key())
}

pub(super) fn read(device: Device) -> Vec<String> {
    let entries = consent_entries(device);
    if entries.iter().all(|entry| entry.stop != 0) {
        return Vec::new();
    }
    let mut packaged_paths: Option<Vec<(String, u64)>> = None;
    in_use(&entries, win32::process_times::boot_time(), |entry| {
        if entry.packaged {
            let paths = packaged_paths.get_or_insert_with(packaged_processes);
            packaged_holders(entry, paths)
        } else {
            desktop_holders(entry)
        }
    })
}

fn consent_entries(device: Device) -> Vec<ConsentEntry> {
    let root = format!(r"{CONSENT_STORE}\{}", device.store_key());
    let non_packaged = format!(r"{root}\{NON_PACKAGED}");
    let packaged = win32::registry::subkeys(HKEY_CURRENT_USER, &root)
        .into_iter()
        .filter(|key| key != NON_PACKAGED)
        .map(|key| (format!(r"{root}\{key}"), key, true));
    let desktop = win32::registry::subkeys(HKEY_CURRENT_USER, &non_packaged)
        .into_iter()
        .map(|key| (format!(r"{non_packaged}\{key}"), key, false));
    packaged
        .chain(desktop)
        .filter_map(|(path, key, packaged)| {
            let stop = win32::registry::read_qword(HKEY_CURRENT_USER, &path, "LastUsedTimeStop")?;
            // The start only matters for an entry still capturing.
            let start = if stop == 0 {
                win32::registry::read_qword(HKEY_CURRENT_USER, &path, "LastUsedTimeStart")?
            } else {
                0
            };
            Some(ConsentEntry { key, packaged, start, stop })
        })
        .collect()
}

fn desktop_holders(entry: &ConsentEntry) -> Vec<u64> {
    let path = entry.executable_path();
    let Some(file_name) = Path::new(&path).file_name().and_then(|name| name.to_str()) else {
        return Vec::new();
    };
    win32::process_tree::process_ids_named(file_name)
        .into_iter()
        .filter(|&id| win32::process::image_path(id).is_some_and(|image| win32::process::same_path(Path::new(&image), Path::new(&path))))
        .filter_map(win32::process_times::start_time)
        .collect()
}

/// Every running process installed from a package (under `WindowsApps`), as its image path and
/// start time. Only read when a packaged entry claims a capture, which is rare.
fn packaged_processes() -> Vec<(String, u64)> {
    win32::process_tree::parent_process_ids()
        .into_keys()
        .filter_map(|id| {
            let image = win32::process::image_path(id)?;
            if !image.to_ascii_lowercase().contains(r"\windowsapps\") {
                return None;
            }
            Some((image, win32::process_times::start_time(id)?))
        })
        .collect()
}

/// A package installs to `WindowsApps\<Name>_<Version>_<Arch>_<Resource>_<PublisherId>`, so its
/// processes are those whose folder there starts with the family's name and ends with its id.
pub(super) fn packaged_holders(entry: &ConsentEntry, processes: &[(String, u64)]) -> Vec<u64> {
    let Some((name, publisher)) = entry.key.rsplit_once('_') else {
        return Vec::new();
    };
    let (prefix, suffix) = (format!("{name}_").to_ascii_lowercase(), format!("_{publisher}").to_ascii_lowercase());
    processes
        .iter()
        .filter(|(image, _)| {
            let image = image.to_ascii_lowercase();
            image
                .split_once(r"\windowsapps\")
                .and_then(|(_, rest)| rest.split('\\').next())
                .is_some_and(|folder| folder.starts_with(&prefix) && folder.ends_with(&suffix))
        })
        .map(|&(_, started)| started)
        .collect()
}

#[cfg(test)]
#[path = "privacy_use_tests.rs"]
mod tests;
