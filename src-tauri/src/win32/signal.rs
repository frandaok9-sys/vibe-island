//! Auto-reset events: what a thread sleeps on until another thread, a COM callback or Windows
//! itself has news for it.

use std::{thread, time::Duration};

use windows::{
    core::{Result, PCWSTR},
    Win32::{
        Foundation::{CloseHandle, HANDLE, WAIT_FAILED, WAIT_OBJECT_0},
        System::Threading::{CreateEventW, SetEvent, WaitForMultipleObjects},
    },
};

pub(crate) struct Signal(HANDLE);

// SAFETY: an event handle is a kernel object handle; it may be set, waited on and closed from
// any thread, and Signal is its only owner.
unsafe impl Send for Signal {}
// SAFETY: SetEvent and the wait functions take the handle by value and are thread-safe.
unsafe impl Sync for Signal {}

impl Signal {
    pub(crate) fn new() -> Result<Self> {
        // SAFETY: no security attributes and no name: a private event, auto-reset and not set.
        unsafe { CreateEventW(None, false, false, PCWSTR::null()) }.map(Self)
    }

    pub(crate) fn set(&self) {
        // SAFETY: `self.0` is a live event handle.
        let _ = unsafe { SetEvent(self.0) };
    }

    pub(super) fn handle(&self) -> HANDLE {
        self.0
    }
}

impl Drop for Signal {
    fn drop(&mut self) {
        // SAFETY: `self.0` came from CreateEventW and is closed only here.
        let _ = unsafe { CloseHandle(self.0) };
    }
}

/// Sleeps until one of `signals` is set or `longest` has passed. The index of the one that was
/// set, which is taken; `None` once the time is up. A wait that fails sleeps the time out, so a
/// caller's loop cannot spin.
pub(crate) fn wait_any(signals: &[&Signal], longest: Duration) -> Option<usize> {
    let handles: Vec<HANDLE> = signals.iter().map(|signal| signal.0).collect();
    let millis = u32::try_from(longest.as_millis()).unwrap_or(u32::MAX - 1).min(u32::MAX - 1);
    // SAFETY: every handle is a live event owned by a Signal borrowed for the call.
    let result = unsafe { WaitForMultipleObjects(&handles, false, millis) };
    if result == WAIT_FAILED {
        thread::sleep(longest);
        return None;
    }
    let index = result.0.wrapping_sub(WAIT_OBJECT_0.0) as usize;
    (index < handles.len()).then_some(index)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{sync::Arc, time::Instant};

    #[test]
    fn a_set_signal_ends_the_wait_and_is_taken() {
        let first = Signal::new().unwrap();
        let second = Arc::new(Signal::new().unwrap());
        assert_eq!(wait_any(&[&first, &second], Duration::from_millis(10)), None);

        let setter = second.clone();
        let thread = thread::spawn(move || {
            thread::sleep(Duration::from_millis(30));
            setter.set();
        });
        let started = Instant::now();
        assert_eq!(wait_any(&[&first, &second], Duration::from_secs(5)), Some(1));
        assert!(started.elapsed() < Duration::from_secs(4));
        thread.join().unwrap();
        assert_eq!(wait_any(&[&first, &second], Duration::from_millis(10)), None);
    }

    #[test]
    fn a_wait_on_nothing_sleeps_the_time_out() {
        let started = Instant::now();
        assert_eq!(wait_any(&[], Duration::from_millis(40)), None);
        assert!(started.elapsed() >= Duration::from_millis(35));
    }
}
