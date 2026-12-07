//! Pointer input from the whole desktop, wherever the cursor is and whoever has the focus (raw
//! input with RIDEV_INPUTSINK), for loops that would otherwise poll the cursor to see it move.
//! Mice, and the digitizers that move the cursor with no mouse input at all: a precision
//! touchpad, a touch screen and a pen.

use std::{mem::size_of, thread, time::Duration};

use windows::{
    core::{Error, Result},
    Win32::{
        Foundation::{HWND, LPARAM, LRESULT, WPARAM},
        UI::{
            Input::{RegisterRawInputDevices, RAWINPUTDEVICE, RIDEV_INPUTSINK},
            WindowsAndMessaging::{DispatchMessageW, GetMessageW, PeekMessageW, MSG, PM_REMOVE, WM_INPUT},
        },
    },
};

use super::message_window::{self, WindowMessages};

const CLASS_NAME: &str = "FlyIslandMousePulse";
/// HID usage page "generic desktop" and its usage "mouse".
const USAGE_PAGE_GENERIC: u16 = 0x01;
const USAGE_MOUSE: u16 = 0x02;
/// HID usage page "digitizer" and its usages for a pen, a touch screen and a touchpad.
const USAGE_PAGE_DIGITIZER: u16 = 0x0D;
const DIGITIZER_USAGES: [u16; 3] = [0x02, 0x04, 0x05];

struct PulseWindow;

impl WindowMessages for PulseWindow {
    /// Nothing is read from the input; DefWindowProcW releases it.
    fn handle(_window: HWND, _message: u32, _wparam: WPARAM, _lparam: LPARAM) -> Option<LRESULT> {
        None
    }
}

/// Runs on the calling thread. Calls `on_ready` once Windows delivers mouse input here, then
/// `on_burst` for every burst of pointer input (moves, buttons, the wheel, a finger on the
/// touchpad), resting `rest` after each so a fast mouse costs no more than a slow one. Returns
/// only when listening failed or ended.
///
/// A process has one target window for mouse input: this takes it from the windowing library,
/// which used it only for device events nothing here reads.
pub(crate) fn listen(rest: Duration, on_ready: impl FnOnce(), mut on_burst: impl FnMut()) -> Result<()> {
    let instance = message_window::module_instance()?;
    message_window::register_class::<PulseWindow>(instance, CLASS_NAME)?;
    let window = message_window::create_message_only_window(instance, CLASS_NAME, "Fly Island Mouse Pulse")?;
    let register = |page: u16, usage: u16| {
        let device = RAWINPUTDEVICE { usUsagePage: page, usUsage: usage, dwFlags: RIDEV_INPUTSINK, hwndTarget: window };
        // SAFETY: one initialized device record whose size is passed; `window` is a live window
        // of this thread.
        unsafe { RegisterRawInputDevices(&[device], size_of::<RAWINPUTDEVICE>() as u32) }
    };
    if let Err(error) = register(USAGE_PAGE_GENERIC, USAGE_MOUSE) {
        let _ = message_window::destroy_window(window);
        return Err(error);
    }
    // Without these the mouse is still heard; a digitizer's moves are then caught by the callers.
    for usage in DIGITIZER_USAGES {
        let _ = register(USAGE_PAGE_DIGITIZER, usage);
    }
    on_ready();
    let mut message = MSG::default();
    loop {
        // SAFETY: `message` is a valid local that GetMessageW fills.
        if unsafe { GetMessageW(&mut message, None, 0, 0) }.0 <= 0 {
            return Err(Error::from_win32());
        }
        let mut input = false;
        loop {
            input |= message.message == WM_INPUT;
            // SAFETY: `message` was filled by GetMessageW or PeekMessageW just before.
            unsafe { DispatchMessageW(&message) };
            // SAFETY: as for GetMessageW above.
            if !unsafe { PeekMessageW(&mut message, None, 0, 0, PM_REMOVE) }.as_bool() {
                break;
            }
        }
        if input {
            on_burst();
            thread::sleep(rest);
        }
    }
}
