//! Vibe Island fork: "Preguntar a Dots". A system-wide shortcut opens a small window, on top of
//! everything and just under the island, with the ask page of the owner's local Dots (OpenDots,
//! tools/dots); the same shortcut, Esc or clicking elsewhere puts it away. It exists only once the
//! Dots launcher has written `%LOCALAPPDATA%\VibeIsland\dots\isla.json` (`{"atajo": "Ctrl+Shift+Space",
//! "url": "http://127.0.0.1:4310/ask.html"}`), so an island without Dots holds no shortcut. The island
//! opens it too (`dots_ask_open`): on the conversation of a working Dot, on a notice to answer, or
//! as it is for the focus round's controls.

use serde::Deserialize;
use std::{
    collections::HashMap,
    env, fs,
    path::PathBuf,
    sync::{Mutex, MutexGuard, OnceLock, PoisonError},
    thread,
};
use tauri::{webview::NewWindowResponse, AppHandle, Manager, PhysicalPosition, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use windows::Win32::{
    Foundation::{HWND, LPARAM, LRESULT, WPARAM},
    UI::WindowsAndMessaging::{WM_APP, WM_HOTKEY},
};

use crate::{
    clipboard_history::parse_shortcut_binding,
    win32::{
        self,
        message_window::{self, WindowMessages},
    },
};

const WINDOW_LABEL: &str = "dots-ask";
const CLASS_NAME: &str = "Fly IslandDotsAsk";
const DEFAULT_SHORTCUT: &str = "Ctrl+Shift+Space";
const TOGGLE_ID: i32 = 0x5340;
/// Esc, held only while the window shows: the page cannot reach the host to put itself away.
const ESCAPE_ID: i32 = 0x5341;
const ESCAPE_KEY: u32 = 0x1B;
/// Posted when the window was hidden from outside this thread, to give Esc back.
const HIDDEN_MESSAGE: u32 = WM_APP + 0x64;
/// Posted by `dots_ask_open`: show the window on the page left in `State::pending`.
const OPEN_MESSAGE: u32 = WM_APP + 0x65;
/// What the island may put in the ask page's address: a conversation by its id, the notice whose
/// conversation to follow, a Dot by name, a request to start from.
const OPEN_KEYS: [&str; 4] = ["hilo", "seguir", "dot", "p"];
const OPEN_VALUE_CHARS: usize = 400;
const WIDTH: f64 = 620.0;
const HEIGHT: f64 = 440.0;
/// Logical pixels from the top of the screen: under the island, not over it.
const TOP: f64 = 64.0;

#[derive(Deserialize)]
struct Config {
    atajo: Option<String>,
    url: String,
}

struct State {
    app: AppHandle,
    url: Url,
    shortcut: String,
    window: Option<isize>,
    /// The page `dots_ask_open` asked for, until the window's thread shows it.
    pending: Option<Url>,
}

fn state() -> MutexGuard<'static, Option<State>> {
    static STATE: OnceLock<Mutex<Option<State>>> = OnceLock::new();
    STATE.get_or_init(Mutex::default).lock().unwrap_or_else(PoisonError::into_inner)
}

/// What the launcher wrote, or None when Dots is not set up. Only a page on this computer is
/// accepted: the window is never pointed at a remote site.
fn config() -> Option<(String, Url)> {
    let file = PathBuf::from(env::var_os("LOCALAPPDATA")?).join("VibeIsland").join("dots").join("isla.json");
    let text = fs::read_to_string(file).ok()?;
    let config: Config = serde_json::from_str(text.trim_start_matches('\u{feff}')).ok()?;
    let url = Url::parse(&config.url).ok()?;
    let local = url.scheme() == "http" && matches!(url.host_str(), Some("127.0.0.1" | "localhost"));
    local.then(|| (config.atajo.unwrap_or_else(|| DEFAULT_SHORTCUT.into()), url))
}

pub fn init(app: &AppHandle) {
    let Some((shortcut, url)) = config() else { return };
    *state() = Some(State { app: app.clone(), url, shortcut, window: None, pending: None });
    let _ = thread::Builder::new().name("dots-ask".into()).spawn(run_window);
}

/// The hidden window's thread, which owns the shortcut for as long as the island runs.
fn run_window() {
    let Ok(instance) = message_window::module_instance() else { return };
    if message_window::register_class::<AskHotkeyWindow>(instance, CLASS_NAME).is_err() {
        return;
    }
    let Ok(window) = message_window::create_message_only_window(instance, CLASS_NAME, "Fly Island Dots Ask") else {
        return;
    };
    let shortcut = {
        let mut state = state();
        let Some(state) = state.as_mut() else { return };
        state.window = Some(window.0 as isize);
        state.shortcut.clone()
    };
    let Some(binding) = parse_shortcut_binding(&shortcut) else { return };
    if let Err(error) = win32::hotkey::register(window, TOGGLE_ID, binding.modifiers, binding.key_code) {
        eprintln!("failed to register the Dots shortcut {}: {error}", binding.label);
        return;
    }
    message_window::run_message_loop();
}

fn hide(hotkeys: HWND, window: &WebviewWindow) {
    let _ = win32::hotkey::unregister(hotkeys, ESCAPE_ID);
    let _ = window.hide();
    rest(window, true);
}

/// The page put away stops drawing and gives memory back; shown again it picks up where it was.
/// Hidden only, its mascot kept breathing at sixty frames a second: about a seventh of a CPU core
/// in the GPU process for as long as the island ran (measured 2026-12-06).
fn rest(window: &WebviewWindow, resting: bool) {
    let _ = win32::webview_visible::set_visible(window, !resting);
    let _ = win32::webview_memory::set_low(window, resting);
}

fn show(hotkeys: HWND, window: &WebviewWindow) {
    // Top centre of the screen the window is on, in that screen's own pixels.
    if let Ok(Some(monitor)) = window.current_monitor().or_else(|_| window.primary_monitor()) {
        let scale = monitor.scale_factor();
        let x = monitor.position().x + ((f64::from(monitor.size().width) - WIDTH * scale) / 2.0) as i32;
        let _ = window.set_position(PhysicalPosition::new(x, monitor.position().y + (TOP * scale) as i32));
    }
    rest(window, false);
    let _ = window.show();
    let _ = window.set_focus();
    let _ = win32::hotkey::register(hotkeys, ESCAPE_ID, 0, ESCAPE_KEY);
}

/// The ask page with the island's request in its address. Unknown keys are dropped and values are
/// cut short: the page only ever gets what it knows how to read.
fn page_for(base: &Url, params: &HashMap<String, String>) -> Url {
    let mut url = base.clone();
    url.set_query(None);
    let wanted: Vec<(&str, String)> = OPEN_KEYS
        .iter()
        .filter_map(|key| params.get(*key).map(|value| (*key, value.chars().take(OPEN_VALUE_CHARS).collect())))
        .collect();
    if !wanted.is_empty() {
        url.query_pairs_mut().extend_pairs(wanted);
    }
    url
}

/// Opens the ask window from the island, on a conversation, a notice's Dot or a request.
#[tauri::command]
pub fn dots_ask_open(params: HashMap<String, String>) -> Result<(), String> {
    let hotkeys = {
        let mut state = state();
        let state = state.as_mut().ok_or("dots:not-configured")?;
        let hotkeys = state.window.ok_or("dots:not-ready")?;
        state.pending = Some(page_for(&state.url, &params));
        hotkeys
    };
    // The window lives on the shortcut's thread, which also holds Esc while it shows.
    message_window::post_message(HWND(hotkeys as *mut _), OPEN_MESSAGE).map_err(|error| error.to_string())
}

/// The shortcut: shows the window, or puts it away when it is showing.
fn toggle(hotkeys: HWND) {
    present(hotkeys, None);
}

/// Shows the window on `page`, or toggles it on the page it has when there is none.
fn present(hotkeys: HWND, page: Option<Url>) {
    let Some((app, home)) = state().as_ref().map(|state| (state.app.clone(), state.url.clone())) else { return };
    if let Some(window) = app.get_webview_window(WINDOW_LABEL) {
        match page {
            Some(page) => {
                let _ = window.navigate(page);
                show(hotkeys, &window);
            }
            None if window.is_visible().unwrap_or(false) => hide(hotkeys, &window),
            None => show(hotkeys, &window),
        }
        return;
    }
    let url = page.unwrap_or(home);
    let origin = url.origin();
    let built = WebviewWindowBuilder::new(&app, WINDOW_LABEL, WebviewUrl::External(url))
        .title("Dots")
        .inner_size(WIDTH, HEIGHT)
        .decorations(false)
        .shadow(true)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .visible(false)
        .devtools(false)
        // The window stays on Dots; a link in an answer opens in the owner's browser.
        .on_navigation(move |next| next.origin() == origin)
        .on_new_window(|url, _| {
            if matches!(url.scheme(), "http" | "https") {
                let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
            }
            NewWindowResponse::Deny
        })
        .build();
    let window = match built {
        Ok(window) => window,
        Err(error) => {
            eprintln!("failed to open the Dots ask window: {error}");
            return;
        }
    };
    let own = window.clone();
    let hotkeys_window = hotkeys.0 as isize;
    window.on_window_event(move |event| {
        // Clicking elsewhere puts it away, like the island's own panel.
        if matches!(event, WindowEvent::Focused(false)) && own.is_visible().unwrap_or(false) {
            let _ = own.hide();
            rest(&own, true);
            let _ = message_window::post_message(HWND(hotkeys_window as *mut _), HIDDEN_MESSAGE);
        }
    });
    show(hotkeys, &window);
}

struct AskHotkeyWindow;

impl WindowMessages for AskHotkeyWindow {
    fn handle(window: HWND, message: u32, wparam: WPARAM, _: LPARAM) -> Option<LRESULT> {
        match message {
            WM_HOTKEY if wparam.0 == TOGGLE_ID as usize => toggle(window),
            WM_HOTKEY if wparam.0 == ESCAPE_ID as usize => {
                let app = state().as_ref().map(|state| state.app.clone());
                if let Some(ask) = app.and_then(|app| app.get_webview_window(WINDOW_LABEL)) {
                    hide(window, &ask);
                }
            }
            HIDDEN_MESSAGE => {
                let _ = win32::hotkey::unregister(window, ESCAPE_ID);
            }
            OPEN_MESSAGE => {
                let page = state().as_mut().and_then(|state| state.pending.take());
                if page.is_some() {
                    present(window, page);
                }
            }
            _ => return None,
        }
        Some(LRESULT(0))
    }
}

macro_rules! tauri_commands {
    ($next:ident [$($done:tt)*] $($rest:tt)*) => {
        $next!([$($done)*
            crate::dots_ask::dots_ask_open,
        ] $($rest)*)
    };
}
pub(crate) use tauri_commands;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_page_keeps_only_known_keys_and_short_values() {
        let base = Url::parse("http://127.0.0.1:4310/ask.html?viejo=1").unwrap_or_else(|error| panic!("{error}"));
        let params = HashMap::from([
            ("hilo".to_string(), "abc 1".to_string()),
            ("otra".to_string(), "x".to_string()),
            ("p".to_string(), "a".repeat(OPEN_VALUE_CHARS + 50)),
        ]);
        let page = page_for(&base, &params);
        let query: HashMap<String, String> = page.query_pairs().into_owned().collect();
        assert_eq!(query.get("hilo").map(String::as_str), Some("abc 1"));
        assert_eq!(query.get("p").map(String::len), Some(OPEN_VALUE_CHARS));
        assert_eq!(query.len(), 2);
        assert_eq!(page.path(), "/ask.html");
    }

    #[test]
    fn no_request_leaves_the_page_as_it_is() {
        let base = Url::parse("http://127.0.0.1:4310/ask.html").unwrap_or_else(|error| panic!("{error}"));
        assert_eq!(page_for(&base, &HashMap::new()).as_str(), base.as_str());
    }
}
