//! Vibe Island fork: the windows put away in the island (window_pocket.rs), waiting there as
//! icons until a click brings each one back where it was. The list is kept on disk as well: an
//! island that is closed, updated or ends unexpectedly gives every window back the next time it
//! starts, so a hidden window is never lost.

use base64::{engine::general_purpose, Engine as _};
use image::{ImageFormat, RgbaImage};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::Cursor,
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard, OnceLock, PoisonError},
    thread,
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager};
use windows::Win32::Foundation::HWND;

use crate::win32::{
    self,
    icon::ShellIconSource,
    window_park::{self, SavedPlacement},
};

// Mirrored in src/windows/island/api.ts.
pub(crate) const PARKED_WINDOWS_CHANGED_EVENT: &str = "parked-windows-changed";
/// At most this many windows wait on the island: its bar has room for their icons.
pub(super) const MAX_PARKED: usize = 4;
/// After the release, before hiding: the drag's own end (a snap, a maximize) plays out first.
const SETTLE: Duration = Duration::from_millis(90);
const FILE_NAME: &str = "parked-windows.json";
/// UWP apps run in this host's frames, whose icon says nothing about the app.
const FRAME_HOST: &str = "ApplicationFrameHost";

/// What is kept on disk to give a window back after a restart.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub(super) struct ParkedRecord {
    pub(super) window: isize,
    pub(super) process: u32,
    /// When that process started (win32::process_times), 0 when unknown. After a restart of
    /// Windows the same window and process numbers can belong to another program.
    #[serde(default)]
    pub(super) started: u64,
    pub(super) placement: SavedPlacement,
}

struct Parked {
    record: ParkedRecord,
    title: String,
    app: String,
    icon: Option<String>,
}

/// A window put away, as the island draws it.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ParkedWindowView {
    id: String,
    title: String,
    /// The program's name, for a letter tile when there is no icon.
    app: String,
    icon: Option<String>,
}

static PARKED: Mutex<Vec<Parked>> = Mutex::new(Vec::new());
static FILE: OnceLock<PathBuf> = OnceLock::new();

fn parked() -> MutexGuard<'static, Vec<Parked>> {
    PARKED.lock().unwrap_or_else(PoisonError::into_inner)
}

pub(super) fn window_handle(value: isize) -> HWND {
    HWND(value as *mut core::ffi::c_void)
}

/// Whether the window `record` names is still that process's, and still hidden.
fn still_put_away(record: &ParkedRecord) -> bool {
    let window = window_handle(record.window);
    window_park::exists(window)
        && win32::process::window_process_id(window) == record.process
        && (record.started == 0 || win32::process_times::start_time(record.process) == Some(record.started))
        && !win32::window::is_visible(window)
}

fn save(records: &[ParkedRecord]) {
    let Some(file) = FILE.get() else { return };
    let written = serde_json::to_vec(records).map_err(|error| error.to_string()).and_then(|json| {
        if let Some(dir) = file.parent() {
            let _ = fs::create_dir_all(dir);
        }
        fs::write(file, json).map_err(|error| error.to_string())
    });
    // Without the file a hidden window is only given back while this run lasts.
    if let Err(error) = written {
        eprintln!("failed to save the windows put away: {error}");
    }
}

fn saved_records() -> Vec<ParkedRecord> {
    parked().iter().map(|item| item.record).collect()
}

/// Saves the list and tells the island.
fn changed(app: &AppHandle) {
    let (records, views): (Vec<_>, Vec<_>) = parked().iter().map(|item| (item.record, view(item))).unzip();
    save(&records);
    let _ = app.emit(PARKED_WINDOWS_CHANGED_EVENT, views);
}

fn view(item: &Parked) -> ParkedWindowView {
    ParkedWindowView {
        id: item.record.window.to_string(),
        title: item.title.clone(),
        app: item.app.clone(),
        icon: item.icon.clone(),
    }
}

/// Where the list lives, and back on screen whatever an earlier run left put away.
pub(super) fn start(app: &AppHandle) {
    let Ok(dir) = app.path().app_data_dir() else { return };
    let file = FILE.get_or_init(|| dir.join(FILE_NAME));
    let leftovers: Vec<ParkedRecord> = fs::read(file)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default();
    for record in leftovers.iter().filter(|record| still_put_away(record)) {
        window_park::show_at(window_handle(record.window), record.placement);
    }
    if !leftovers.is_empty() {
        save(&[]);
    }
}

/// Every window put away back on screen, as the island quits.
pub(crate) fn give_all_back() {
    let all = std::mem::take(&mut *parked());
    for item in all.iter().filter(|item| still_put_away(&item.record)) {
        window_park::show_at(window_handle(item.record.window), item.record.placement);
    }
    save(&[]);
}

/// Whether any window is put away now.
pub(super) fn any() -> bool {
    !parked().is_empty()
}

pub(super) fn is_full() -> bool {
    parked().len() >= MAX_PARKED
}

fn program_name(path: Option<&str>, title: &str) -> String {
    let stem = path.and_then(|path| Path::new(path).file_stem()).and_then(|stem| stem.to_str()).unwrap_or("");
    if stem.is_empty() || stem.eq_ignore_ascii_case(FRAME_HOST) { title.to_string() } else { stem.to_string() }
}

/// The icon of the program `window` belongs to, as a PNG data URL; `None` for a UWP app's frame.
pub(super) fn window_icon(window: HWND) -> Option<String> {
    let path = win32::process::image_path(win32::process::window_process_id(window))?;
    if Path::new(&path).file_stem().is_some_and(|stem| stem.eq_ignore_ascii_case(FRAME_HOST)) {
        return None;
    }
    let icon = win32::icon::shell_icon(&path, ShellIconSource::Item).or_else(|| win32::icon::exe_icon(&path))?;
    let image = RgbaImage::from_raw(icon.width, icon.height, icon.rgba)?;
    let mut png = Cursor::new(Vec::new());
    image.write_to(&mut png, ImageFormat::Png).ok()?;
    Some(format!("data:image/png;base64,{}", general_purpose::STANDARD.encode(png.into_inner())))
}

/// Hides `window`, let go on the pocket, and keeps it on the island; false when it stayed on
/// screen (an app running as administrator) or the island is full.
pub(super) fn put_away(app: &AppHandle, window: HWND, placement: SavedPlacement, icon: Option<String>) -> bool {
    thread::sleep(SETTLE);
    if is_full() {
        return false;
    }
    let process = win32::process::window_process_id(window);
    let started = win32::process_times::start_time(process).unwrap_or(0);
    let record = ParkedRecord { window: window.0 as isize, process, started, placement };
    // On disk before it leaves the screen: an island that ends in the next moments still
    // gives the window back when it starts again.
    let mut pending = saved_records();
    pending.push(record);
    save(&pending);
    let hidden = window_park::hide(window) && {
        // A snap or a maximize that lands after the hide shows the window again.
        thread::sleep(SETTLE * 2);
        !win32::window::is_visible(window) || window_park::hide(window)
    };
    if !hidden {
        save(&saved_records());
        return false;
    }
    let title = win32::window::window_text(window, 256);
    let path = win32::process::image_path(process);
    let app_name = program_name(path.as_deref(), &title);
    parked().push(Parked {
        record,
        title,
        app: app_name,
        icon,
    });
    changed(app);
    true
}

/// Drops the windows that closed, or that their app showed again by itself.
pub(super) fn prune(app: &AppHandle) {
    let gone = {
        let mut list = parked();
        let before = list.len();
        list.retain(|item| still_put_away(&item.record));
        list.len() != before
    };
    if gone {
        changed(app);
    }
}

#[tauri::command]
pub fn get_parked_windows() -> Vec<ParkedWindowView> {
    parked().iter().map(view).collect()
}

/// Brings a window put away back where it was, in front.
#[tauri::command]
pub async fn restore_parked_window(app: AppHandle, id: String) -> Result<(), String> {
    // Off the main thread: placing another app's window waits on that app.
    tauri::async_runtime::spawn_blocking(move || {
        let item = {
            let mut list = parked();
            let index = list
                .iter()
                .position(|item| item.record.window.to_string() == id)
                .ok_or_else(|| "that window is no longer on the island".to_string())?;
            list.remove(index)
        };
        let window = window_handle(item.record.window);
        if still_put_away(&item.record) {
            window_park::show_at(window, item.record.placement);
            let _ = win32::window::force_foreground(window);
        }
        changed(&app);
        Ok::<(), String>(())
    })
    .await
    .map_err(|error| error.to_string())?
}
