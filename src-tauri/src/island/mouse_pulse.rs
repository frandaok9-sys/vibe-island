//! Vibe Island fork: lets the loops that follow the cursor (passthrough.rs, window_pocket.rs)
//! sleep while the mouse rests. They used to look at the cursor 83 and 33 times a second all
//! day; now a thread hears the mouse, the touchpad, the touch screen and the pen themselves
//! (win32::raw_mouse) and they wait on its pulse.
//!
//! The pulse is trusted only while it proves itself. Windows does not deliver raw input while a
//! window run as administrator has the focus, and a program can move the cursor without any
//! input at all: a wait that ends with the cursor somewhere else and no pulse says so, and for a
//! while every wait returns at once, which is the old polling.

use std::{
    sync::{Condvar, Mutex, MutexGuard, PoisonError},
    thread,
    time::{Duration, Instant},
};

use crate::win32;

/// How long the listening thread rests after a burst: at most 25 pulses a second.
const BURST_REST: Duration = Duration::from_millis(40);
/// For this long after a pulse the mouse counts as moving and no loop waits: each looks at its
/// own pace, as it did before, rather than at the pulse's. Longer than a rest, so a mouse that
/// keeps moving never has the loops wait for the next pulse.
const MOVING: Duration = Duration::from_millis(60);
/// How long the loops poll as before after the cursor moved without a pulse.
const DISTRUST: Duration = Duration::from_secs(60);
/// How long a pulse may still come for a move seen at the end of a wait: the cursor and the
/// input that moved it do not reach this process in a fixed order.
const LATE_PULSE: Duration = Duration::from_millis(30);

static MOUSE: Pulse = Pulse::new();

/// Starts listening to the mouse. Until it does, and if it cannot, the loops poll as before.
pub(crate) fn start() {
    let _ = thread::Builder::new().name("island-mouse-pulse".into()).spawn(|| {
        let ended = win32::raw_mouse::listen(BURST_REST, || MOUSE.set_live(true), || MOUSE.input());
        MOUSE.set_live(false);
        let reason = ended.err().map(|error| error.message()).unwrap_or_default();
        crate::app_log::event(crate::app_log::Category::Island, "mouse_pulse", &[("reason", "ended"), ("error", &reason)]);
    });
}

/// Wakes the waiting loops for something that is not the mouse: the island changed shape.
pub(super) fn nudge() {
    MOUSE.nudge();
}

struct State {
    /// Bursts of mouse input, and nudges, so far.
    count: u64,
    /// When the mouse last did something.
    input_at: Option<Instant>,
    /// The listening thread is receiving input.
    live: bool,
    distrusted_until: Option<Instant>,
}

impl State {
    fn trusted(&self, now: Instant) -> bool {
        self.live && self.distrusted_until.is_none_or(|until| now >= until)
    }
}

struct Pulse {
    state: Mutex<State>,
    news: Condvar,
}

impl Pulse {
    const fn new() -> Self {
        Self { state: Mutex::new(State { count: 0, input_at: None, live: false, distrusted_until: None }), news: Condvar::new() }
    }

    fn state(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn input(&self) {
        {
            let mut state = self.state();
            state.count += 1;
            state.input_at = Some(Instant::now());
        }
        self.news.notify_all();
    }

    fn nudge(&self) {
        self.state().count += 1;
        self.news.notify_all();
    }

    fn set_live(&self, live: bool) {
        self.state().live = live;
        self.news.notify_all();
    }
}

/// One loop's place in the pulse.
#[derive(Default)]
pub(super) struct Rest {
    seen: u64,
}

impl Rest {
    /// Sleeps until the mouse does something, the island changes, or `longest` has passed; not
    /// at all while the mouse is moving or the pulse is not trusted.
    pub(super) fn until_news(&mut self, longest: Duration) {
        let cursor = || win32::window::cursor_position().map(|cursor| (cursor.x, cursor.y));
        self.wait(&MOUSE, cursor, longest);
    }

    fn wait(&mut self, pulse: &Pulse, cursor: impl Fn() -> Option<(i32, i32)>, longest: Duration) {
        let before = cursor();
        let mut state = pulse.state();
        let now = Instant::now();
        let moving = state.input_at.is_some_and(|at| now.duration_since(at) < MOVING);
        if !state.trusted(now) || state.count != self.seen || moving {
            self.seen = state.count;
            return;
        }
        let news = |state: &mut State| state.count == self.seen && state.trusted(Instant::now());
        let (woken, wait) = pulse.news.wait_timeout_while(state, longest, news).unwrap_or_else(PoisonError::into_inner);
        state = woken;
        // The whole wait passed without a pulse, and the cursor is somewhere else: unless the
        // pulse is only late, the mouse is not what this process hears.
        if wait.timed_out() && before.zip(cursor()).is_some_and(|(before, after)| before != after) {
            let (woken, late) = pulse.news.wait_timeout_while(state, LATE_PULSE, news).unwrap_or_else(PoisonError::into_inner);
            state = woken;
            if late.timed_out() && state.trusted(Instant::now()) {
                state.distrusted_until = Some(Instant::now() + DISTRUST);
                pulse.news.notify_all();
                crate::app_log::event(crate::app_log::Category::Island, "mouse_pulse", &[("reason", "cursor_moved_without_input")]);
            }
        }
        self.seen = state.count;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{cell::Cell, sync::Arc};

    const LONG: Duration = Duration::from_secs(5);
    const SHORT: Duration = Duration::from_millis(30);

    fn live() -> Arc<Pulse> {
        let pulse = Arc::new(Pulse::new());
        pulse.set_live(true);
        pulse
    }

    fn still() -> Option<(i32, i32)> {
        Some((1, 1))
    }

    /// A cursor that is one px further along every time it is looked at.
    fn drifting() -> impl Fn() -> Option<(i32, i32)> {
        let at = Cell::new(0);
        move || {
            at.set(at.get() + 1);
            Some((at.get(), 0))
        }
    }

    #[test]
    fn without_a_listener_a_wait_returns_at_once() {
        let pulse = Pulse::new();
        let started = Instant::now();
        Rest::default().wait(&pulse, still, LONG);
        assert!(started.elapsed() < Duration::from_secs(1));
    }

    #[test]
    fn a_pulse_or_a_nudge_ends_the_wait_and_one_already_sent_is_not_waited_for() {
        let pulse = live();
        let mut rest = Rest::default();
        let sender = pulse.clone();
        let thread = thread::spawn(move || {
            thread::sleep(SHORT);
            sender.input();
        });
        let started = Instant::now();
        rest.wait(&pulse, still, LONG);
        assert!(started.elapsed() < Duration::from_secs(4));
        thread.join().unwrap();

        thread::sleep(MOVING);
        pulse.nudge();
        let started = Instant::now();
        rest.wait(&pulse, still, LONG);
        assert!(started.elapsed() < Duration::from_secs(1));
    }

    #[test]
    fn while_the_mouse_moves_no_wait_is_made_and_then_it_is() {
        let pulse = live();
        let mut rest = Rest::default();
        pulse.input();
        rest.wait(&pulse, still, SHORT);
        // The pulse was seen, and the mouse still counts as moving.
        let started = Instant::now();
        rest.wait(&pulse, still, LONG);
        assert!(started.elapsed() < Duration::from_secs(1));

        thread::sleep(MOVING);
        let started = Instant::now();
        rest.wait(&pulse, still, SHORT);
        assert!(started.elapsed() >= SHORT - Duration::from_millis(5));
    }

    #[test]
    fn a_still_cursor_waits_the_whole_time_and_stays_trusted() {
        let pulse = live();
        let mut rest = Rest::default();
        for _ in 0..2 {
            let started = Instant::now();
            rest.wait(&pulse, still, SHORT);
            assert!(started.elapsed() >= SHORT - Duration::from_millis(5));
        }
        assert!(pulse.state().distrusted_until.is_none());
    }

    #[test]
    fn a_cursor_that_moved_through_a_wait_without_a_pulse_turns_the_waits_into_polling() {
        let pulse = live();
        Rest::default().wait(&pulse, drifting(), SHORT);
        assert!(pulse.state().distrusted_until.is_some());
        // Every loop's wait returns at once now.
        let started = Instant::now();
        Rest::default().wait(&pulse, still, LONG);
        assert!(started.elapsed() < Duration::from_secs(1));
    }

    #[test]
    fn a_pulse_that_comes_a_little_after_the_move_keeps_the_trust() {
        let pulse = live();
        let sender = pulse.clone();
        let thread = thread::spawn(move || {
            thread::sleep(SHORT + LATE_PULSE / 3);
            sender.input();
        });
        Rest::default().wait(&pulse, drifting(), SHORT);
        thread.join().unwrap();
        assert!(pulse.state().distrusted_until.is_none());
    }

    #[test]
    fn a_cursor_that_cannot_be_read_is_not_held_against_the_pulse() {
        let pulse = live();
        let reads = Cell::new(0);
        let cursor = || {
            reads.set(reads.get() + 1);
            (reads.get() > 1).then_some((5, 5))
        };
        Rest::default().wait(&pulse, cursor, SHORT);
        assert!(pulse.state().distrusted_until.is_none());
    }
}
