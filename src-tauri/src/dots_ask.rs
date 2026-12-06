//! Vibe Island fork: "Preguntar a Dots". A system-wide shortcut opens a small window, on top of
//! everything and just under the island, with the ask page of the owner's local Dots (OpenDots,
//! tools/dots); the same shortcut, Esc or clicking elsewhere puts it away. It exists only once the
//! Dots launcher has written `%LOCALAPPDATA%\VibeIsland\dots\isla.json` (`{"atajo": "Ctrl+Shift+Space",
//! "url": "http://127.0.0.1:4310/ask.html"}`), so an island without Dots holds no shortcut.

use serde::Deserialize;
use std::{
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
    *state() = Some(State { app: app.clone(), url, shortcut, window: None });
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
}

fn show(hotkeys: HWND, window: &WebviewWindow) {
    // Top centre of the screen the window is on, in that screen's own pixels.
    if let Ok(Some(monitor)) = window.current_monitor().or_else(|_| window.primary_monitor()) {
        let scale = monitor.scale_factor();
        let x = monitor.position().x + ((f64::from(monitor.size().width) - WIDTH * scale) / 2.0) as i32;
        let _ = window.set_position(PhysicalPosition::new(x, monitor.position().y + (TOP * scale) as i32));
    }
    let _ = window.show();
    let _ = window.set_focus();
    let _ = win32::hotkey::register(hotkeys, ESCAPE_ID, 0, ESCAPE_KEY);
}

fn toggle(hotkeys: HWND) {
    let Some((app, url)) = state().as_ref().map(|state| (state.app.clone(), state.url.clone())) else { return };
    if let Some(window) = app.get_webview_window(WINDOW_LABEL) {
        if window.is_visible().unwrap_or(false) { hide(hotkeys, &window) } else { show(hotkeys, &window) }
        return;
    }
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
            _ => return None,
        }
        Some(LRESULT(0))
    }
}
