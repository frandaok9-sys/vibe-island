//! Windows put away in the island (island/window_pocket.rs): the window the user is dragging by
//! its frame, hiding one, and bringing it back where it was before the drag.

use serde::{Deserialize, Serialize};
use windows::Win32::{
    Foundation::{HWND, POINT, RECT},
    UI::WindowsAndMessaging::{
        GetAncestor, GetGUIThreadInfo, GetWindowPlacement, GetWindowThreadProcessId, IsWindow, IsWindowVisible,
        SetWindowPlacement, ShowWindow, WindowFromPoint, GA_ROOT, GUITHREADINFO, GUI_INMOVESIZE, SW_HIDE, SW_SHOWMAXIMIZED,
        SW_SHOWNOACTIVATE, WINDOWPLACEMENT, WINDOWPLACEMENT_FLAGS,
    },
};

/// The window being moved or resized by its frame right now: a move-size loop, which runs from
/// the first move after the press on the title bar to the release. Asked of the thread of the
/// window `pressed` (the loop runs there, in front or not yet), then of the foreground thread.
pub(crate) fn moving_window(pressed: Option<HWND>) -> Option<HWND> {
    // SAFETY: GetWindowThreadProcessId takes the HWND by value and returns 0 for an invalid one.
    let thread = pressed.map_or(0, |window| unsafe { GetWindowThreadProcessId(window, None) });
    in_move_size(thread).or_else(|| if thread == 0 { None } else { in_move_size(0) })
}

fn in_move_size(thread: u32) -> Option<HWND> {
    let mut info = GUITHREADINFO { cbSize: size_of::<GUITHREADINFO>() as u32, ..Default::default() };
    // SAFETY: `info` is a writable GUITHREADINFO whose cbSize is set, as the call requires; thread
    // id 0 asks about the foreground thread.
    unsafe { GetGUIThreadInfo(thread, &mut info) }.ok()?;
    (info.flags.contains(GUI_INMOVESIZE) && !info.hwndMoveSize.is_invalid()).then_some(info.hwndMoveSize)
}

/// The top-level window under `point`, the one a press there lands on.
pub(crate) fn root_window_at(point: POINT) -> Option<HWND> {
    // SAFETY: WindowFromPoint takes the point by value; GetAncestor takes the HWND by value and
    // returns null for an invalid one.
    let root = unsafe {
        let window = WindowFromPoint(point);
        if window.is_invalid() {
            return None;
        }
        GetAncestor(window, GA_ROOT)
    };
    (!root.is_invalid()).then_some(root)
}

/// Where a window sits and how it is shown (normal or maximized), kept across a restart of the
/// island so a window put away can always be given back.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) struct SavedPlacement {
    flags: u32,
    show: u32,
    min: (i32, i32),
    max: (i32, i32),
    normal: (i32, i32, i32, i32),
}

pub(crate) fn placement(window: HWND) -> Option<SavedPlacement> {
    let mut placement = WINDOWPLACEMENT { length: size_of::<WINDOWPLACEMENT>() as u32, ..Default::default() };
    // SAFETY: `placement` is a writable WINDOWPLACEMENT with its length set; an invalid HWND fails.
    unsafe { GetWindowPlacement(window, &mut placement) }.ok()?;
    let RECT { left, top, right, bottom } = placement.rcNormalPosition;
    Some(SavedPlacement {
        flags: placement.flags.0,
        show: placement.showCmd,
        min: (placement.ptMinPosition.x, placement.ptMinPosition.y),
        max: (placement.ptMaxPosition.x, placement.ptMaxPosition.y),
        normal: (left, top, right, bottom),
    })
}

/// Hides `window` (it leaves the taskbar and Alt+Tab); false when it is still on screen, as an
/// app running as administrator stays.
pub(crate) fn hide(window: HWND) -> bool {
    // SAFETY: both calls take the HWND by value and fail or return false for an invalid window.
    unsafe {
        let _ = ShowWindow(window, SW_HIDE);
        !IsWindowVisible(window).as_bool()
    }
}

/// Shows a hidden `window` again where `saved` says: maximized, or at its normal place without
/// taking the focus (the caller brings it to the front when the user asked for it).
pub(crate) fn show_at(window: HWND, saved: SavedPlacement) {
    let (left, top, right, bottom) = saved.normal;
    let maximized = saved.show == SW_SHOWMAXIMIZED.0 as u32;
    let placement = WINDOWPLACEMENT {
        length: size_of::<WINDOWPLACEMENT>() as u32,
        flags: WINDOWPLACEMENT_FLAGS(saved.flags),
        showCmd: if maximized { saved.show } else { SW_SHOWNOACTIVATE.0 as u32 },
        ptMinPosition: POINT { x: saved.min.0, y: saved.min.1 },
        ptMaxPosition: POINT { x: saved.max.0, y: saved.max.1 },
        rcNormalPosition: RECT { left, top, right, bottom },
    };
    // SAFETY: `placement` is a complete WINDOWPLACEMENT with its length set and outlives the call;
    // ShowWindow takes the HWND by value. Both fail harmlessly for a window that has gone.
    unsafe {
        if SetWindowPlacement(window, &placement).is_err() || !IsWindowVisible(window).as_bool() {
            let _ = ShowWindow(window, SW_SHOWNOACTIVATE);
        }
    }
}

/// Whether `window` still exists.
pub(crate) fn exists(window: HWND) -> bool {
    // SAFETY: IsWindow accepts any HWND value and only reports whether it names a window.
    unsafe { IsWindow(Some(window)).as_bool() }
}
