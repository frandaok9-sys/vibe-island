//! Vibe Island fork: putting a window away in the island. A window dragged by its title bar near
//! the island finds a pocket hanging under it (WindowPocket.tsx); held on the pocket for a moment
//! it is armed, and let go there it hides and waits on the island (parked_windows.rs) until a click
//! brings it back.
//!
//! The drag is read from the foreground thread's move-size loop (win32::window_park), polled only
//! while the left button is down; with the mouse at rest the loop sleeps (mouse_pulse.rs). The pocket hangs below the island, never on the screen's top
//! edge, and asks for a short hold: a window dragged to the top to maximize it, or one passing by
//! on its way somewhere else, is left alone.

use serde::Serialize;
use std::{
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, WebviewWindow};
use windows::Win32::{
    Foundation::{HWND, POINT, RECT},
    UI::WindowsAndMessaging::WS_EX_TOOLWINDOW,
};

use super::{
    geometry::STAGE_WINDOW_WIDTH,
    mouse_pulse::Rest,
    parked_windows::{self, window_handle},
    state::{game_quiet, read_window_state, TuckStyle},
};
use crate::win32::{self, window_park::SavedPlacement};

// Mirrored in src/windows/island/api.ts.
pub(crate) const WINDOW_POCKET_CHANGED_EVENT: &str = "window-pocket-changed";

/// Often enough to see a press before the window it lands on has moved far.
const IDLE_POLL: Duration = Duration::from_millis(30);
const DRAG_POLL: Duration = Duration::from_millis(25);
/// How often the windows put away are checked for having closed or come back by themselves.
const PRUNE_EVERY: Duration = Duration::from_secs(1);
/// The longest the loop sleeps while the mouse rests and no window is put away.
const IDLE_REST: Duration = Duration::from_secs(5);
/// How long the cursor rests on the pocket before letting go puts the window away.
pub(super) const ARM_AFTER: Duration = Duration::from_millis(450);
/// The pocket, in the stage's logical px: centred, `NECK` below the island's lower edge.
pub(super) const POCKET_WIDTH: f64 = 236.0;
pub(super) const POCKET_HEIGHT: f64 = 48.0;
pub(super) const NECK: f64 = 12.0;
/// Around the pocket that still counts as on it.
const POCKET_SLOP: f64 = 18.0;
/// How close a dragged window brings the pocket out: beside it, below it, and above the stage.
const NEAR_SIDE: f64 = 380.0;
const NEAR_BELOW: f64 = 260.0;
const NEAR_ABOVE: f64 = 80.0;
/// A press on a title bar that has not moved this far (physical px) is a click, not a drag.
const DRAG_THRESHOLD: i32 = 12;
/// Physical px from a window's outer frame within which a drag resizes it rather than moves it.
const RESIZE_EDGE_TOP: i32 = 8;
const RESIZE_EDGE_SIDES: i32 = 12;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) enum PocketPhase {
    Hidden,
    /// A window is dragged near: the pocket shows itself.
    Near,
    /// On the pocket, not yet held there long enough.
    Hover,
    /// Held: letting go puts the window away.
    Armed,
    /// Near or on, but the island already holds as many windows as it shows.
    Full,
    /// Let go while armed: the window is put away, and the pocket goes back up into the island.
    Parked,
}

/// A rectangle in the stage's logical px, from its top-left corner.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Rect {
    pub(super) left: f64,
    pub(super) top: f64,
    pub(super) width: f64,
    pub(super) height: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Zone {
    Away,
    Near,
    On,
}

/// The pocket under an island whose lower edge is `island_bottom` px down the stage.
pub(super) fn pocket_rect(island_bottom: f64) -> Rect {
    Rect {
        left: (STAGE_WINDOW_WIDTH - POCKET_WIDTH) / 2.0,
        top: island_bottom + NECK,
        width: POCKET_WIDTH,
        height: POCKET_HEIGHT,
    }
}

/// Where the cursor, in the stage's px, is from the pocket.
pub(super) fn zone(pocket: Rect, (x, y): (f64, f64)) -> Zone {
    let on = x >= pocket.left - POCKET_SLOP
        && x <= pocket.left + pocket.width + POCKET_SLOP
        && y >= pocket.top - POCKET_SLOP
        && y <= pocket.top + pocket.height + POCKET_SLOP;
    if on {
        return Zone::On;
    }
    let centre = pocket.left + pocket.width / 2.0;
    let near = (x - centre).abs() <= NEAR_SIDE && y >= -NEAR_ABOVE && y <= pocket.top + pocket.height + NEAR_BELOW;
    if near { Zone::Near } else { Zone::Away }
}

/// How long the cursor has rested on the pocket.
#[derive(Debug, Default)]
pub(super) struct Dwell(Option<Instant>);

impl Dwell {
    pub(super) fn phase(&mut self, zone: Zone, full: bool, now: Instant) -> PocketPhase {
        if zone != Zone::On {
            self.0 = None;
        }
        match zone {
            Zone::Away => PocketPhase::Hidden,
            Zone::Near | Zone::On if full => PocketPhase::Full,
            Zone::Near => PocketPhase::Near,
            Zone::On => {
                let since = *self.0.get_or_insert(now);
                if now.duration_since(since) >= ARM_AFTER { PocketPhase::Armed } else { PocketPhase::Hover }
            }
        }
    }
}

/// Whether a drag with the cursor at `cursor` holds `window` by its title (it moves) rather than
/// by an edge of its frame (it resizes): a moved window carries the cursor along inside it.
pub(super) fn grabs_title(window: RECT, cursor: POINT) -> bool {
    cursor.x >= window.left + RESIZE_EDGE_SIDES
        && cursor.x <= window.right - RESIZE_EDGE_SIDES
        && cursor.y >= window.top + RESIZE_EDGE_TOP
        && cursor.y <= window.bottom - RESIZE_EDGE_SIDES
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PocketEvent {
    phase: PocketPhase,
    left: f64,
    top: f64,
    width: f64,
    height: f64,
    neck: f64,
    hold_ms: u64,
    capacity: usize,
    icon: Option<String>,
}

fn emit(app: &AppHandle, phase: PocketPhase, pocket: Option<Rect>, icon: Option<String>) {
    let pocket = pocket.unwrap_or(pocket_rect(0.0));
    let _ = app.emit(WINDOW_POCKET_CHANGED_EVENT, PocketEvent {
        phase,
        left: pocket.left,
        top: pocket.top,
        width: pocket.width,
        height: pocket.height,
        neck: NECK,
        hold_ms: ARM_AFTER.as_millis() as u64,
        capacity: parked_windows::MAX_PARKED,
        icon,
    });
}

/// Not the island itself, the taskbar or the desktop, nor a tool palette or a dialog.
fn can_put_away(window: HWND, own_process: u32) -> bool {
    let process = win32::process::window_process_id(window);
    let (_, ex_style) = win32::window::styles(window);
    process != 0
        && process != own_process
        && ex_style & WS_EX_TOOLWINDOW.0 == 0
        && !win32::window::has_owner(window)
        && !matches!(
            win32::window::class_name(window).as_str(),
            "Shell_TrayWnd" | "Shell_SecondaryTrayWnd" | "Progman" | "WorkerW"
        )
}

/// The pocket for the island now and the cursor in the stage's px; `None` while the island is
/// hidden, over a game or only showing a preview.
fn pocket_under(island: HWND, cursor: POINT) -> Option<(Rect, (f64, f64))> {
    let state = read_window_state();
    if !win32::window::is_visible(island) || game_quiet() || state.click_through {
        return None;
    }
    let stage = win32::window::client_screen_rect(island)?;
    let scale = f64::from((stage.right - stage.left).max(1)) / STAGE_WINDOW_WIDTH;
    // The line tuck draws a thin line at the stage's top; the others slide the stage up, leaving
    // the island's lower edge where it always is in the stage.
    let island_bottom = if state.is_tucked && state.tuck_style == TuckStyle::Line {
        TuckStyle::Line.hot_zone_size().map_or(0.0, |(_, height)| height) * state.collapsed_scale
    } else {
        state.active_size().1
    };
    let local = (f64::from(cursor.x - stage.left) / scale, f64::from(cursor.y - stage.top) / scale);
    Some((pocket_rect(island_bottom), local))
}

/// One drag of one window, from the press on its title bar to the release.
struct Drag {
    window: isize,
    start: POINT,
    /// The cursor has gone far enough from the press for a drag.
    moved: bool,
    /// Whether it is moved by its title and may be put away; `None` until that can be told.
    moving: Option<bool>,
    placement: Option<SavedPlacement>,
    dwell: Dwell,
    phase: PocketPhase,
    pocket: Option<Rect>,
    /// The window's icon, looked up once the pocket first shows.
    icon: Option<Option<String>>,
}

/// The window a press landed on, where, and where the window was then. The move-size loop only
/// starts once the cursor has moved, and a window follows a quick cursor a little behind it: by the
/// first look at the drag the window has moved and the cursor may be past its title bar.
struct Press {
    window: isize,
    at: POINT,
    on_title: bool,
    placement: Option<SavedPlacement>,
}

impl Press {
    fn now() -> Self {
        let at = win32::window::cursor_position().unwrap_or_default();
        let window = win32::window_park::root_window_at(at);
        Self {
            window: window.map_or(0, |window| window.0 as isize),
            at,
            on_title: window.and_then(win32::window::window_rect).is_some_and(|rect| grabs_title(rect, at)),
            placement: window.and_then(win32::window_park::placement),
        }
    }
}

impl Drag {
    fn begin(window: HWND, own_process: u32, press: Option<&Press>) -> Self {
        let press = press.filter(|press| press.window == window.0 as isize);
        let placement = can_put_away(window, own_process)
            .then(|| press.map_or_else(|| win32::window_park::placement(window), |press| press.placement))
            .flatten();
        Self {
            window: window.0 as isize,
            start: press.map_or_else(|| win32::window::cursor_position().unwrap_or_default(), |press| press.at),
            moved: false,
            moving: if placement.is_none() { Some(false) } else { press.map(|press| press.on_title) },
            placement,
            dwell: Dwell::default(),
            phase: PocketPhase::Hidden,
            pocket: None,
            icon: None,
        }
    }

    fn step(&mut self, app: &AppHandle, island: HWND) {
        let Some(cursor) = win32::window::cursor_position() else { return };
        if !self.moved {
            if (cursor.x - self.start.x).abs().max((cursor.y - self.start.y).abs()) < DRAG_THRESHOLD {
                return;
            }
            self.moved = true;
        }
        if self.moving.is_none() {
            let window = window_handle(self.window);
            self.moving = Some(win32::window::window_rect(window).is_some_and(|rect| grabs_title(rect, cursor)));
        }
        if self.moving != Some(true) {
            return;
        }
        let (phase, pocket) = match pocket_under(island, cursor) {
            Some((pocket, local)) => {
                (self.dwell.phase(zone(pocket, local), parked_windows::is_full(), Instant::now()), Some(pocket))
            }
            None => (PocketPhase::Hidden, self.pocket),
        };
        if phase == self.phase && pocket == self.pocket {
            return;
        }
        self.phase = phase;
        self.pocket = pocket;
        if phase != PocketPhase::Hidden && self.icon.is_none() {
            self.icon = Some(parked_windows::window_icon(window_handle(self.window)));
        }
        emit(app, phase, pocket, self.icon.clone().flatten());
    }

    fn finish(self, app: &AppHandle) {
        if self.phase == PocketPhase::Hidden {
            return;
        }
        let icon = self.icon.flatten();
        let parked = self.phase == PocketPhase::Armed
            && self.placement.is_some_and(|placement| {
                parked_windows::put_away(app, window_handle(self.window), placement, icon.clone())
            });
        emit(app, if parked { PocketPhase::Parked } else { PocketPhase::Hidden }, self.pocket, icon);
    }
}

/// Gives back what an earlier run left put away, then watches window drags for the pocket.
pub(crate) fn start_window_pocket(app: &AppHandle, island: WebviewWindow) {
    parked_windows::start(app);
    let app = app.clone();
    let _ = thread::Builder::new().name("island-window-pocket".into()).spawn(move || {
        let Ok(island_window) = island.hwnd() else { return };
        let own_process = std::process::id();
        let mut drag: Option<Drag> = None;
        let mut press: Option<Press> = None;
        let mut next_prune = Instant::now();
        let mut rest = Rest::default();
        let mut idle = false;
        loop {
            thread::sleep(if drag.is_some() { DRAG_POLL } else { IDLE_POLL });
            if idle {
                rest.until_news(if parked_windows::any() { PRUNE_EVERY } else { IDLE_REST });
            }
            let down = win32::input::is_left_button_down();
            idle = !down;
            if !down {
                press = None;
            } else if press.is_none() {
                press = Some(Press::now());
            }
            let pressed = press.as_ref().map(|press| window_handle(press.window));
            let moving = down.then(|| win32::window_park::moving_window(pressed)).flatten();
            match (drag.take(), moving) {
                (Some(mut current), Some(window)) if current.window == window.0 as isize => {
                    current.step(&app, island_window);
                    drag = Some(current);
                }
                (ended, moving) => {
                    if let Some(ended) = ended {
                        ended.finish(&app);
                    }
                    drag = moving.map(|window| Drag::begin(window, own_process, press.as_ref()));
                }
            }
            if drag.is_none() && Instant::now() >= next_prune {
                parked_windows::prune(&app);
                next_prune = Instant::now() + PRUNE_EVERY;
            }
        }
    });
}

#[cfg(test)]
#[path = "window_pocket_tests.rs"]
mod tests;
