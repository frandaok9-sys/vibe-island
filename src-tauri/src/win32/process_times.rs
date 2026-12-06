//! Process start times, used to tell an older instance from a newer one.
//!
//! Also used by the WeChat probe to prefer an older main instance over a login window.

use windows::Win32::{
    Foundation::FILETIME,
    System::{
        SystemInformation::{GetSystemTimeAsFileTime, GetTickCount64},
        Threading::GetProcessTimes,
    },
};

use super::process::{open_for_limited_query, ProcessHandle};

/// Start time of `process_id` in 100 ns ticks since 1601-01-01 (UTC); `None`
/// when the process cannot be opened or its times cannot be read.
pub(crate) fn start_time(process_id: u32) -> Option<u64> {
    let process = open_for_limited_query(process_id)?;
    start_time_of(&process)
}

/// When Windows last started, in the same ticks: now less the time since boot.
pub(crate) fn boot_time() -> u64 {
    // SAFETY: both calls take no pointers and cannot fail.
    let (now, since_boot_ms) = unsafe { (GetSystemTimeAsFileTime(), GetTickCount64()) };
    let now = ((now.dwHighDateTime as u64) << 32) | now.dwLowDateTime as u64;
    now.saturating_sub(since_boot_ms.saturating_mul(10_000))
}

pub(super) fn start_time_of(process: &ProcessHandle) -> Option<u64> {
    let mut started = FILETIME::default();
    let mut exited = FILETIME::default();
    let mut kernel = FILETIME::default();
    let mut user = FILETIME::default();
    // SAFETY: `process.0` is a live handle opened with
    // PROCESS_QUERY_LIMITED_INFORMATION, which GetProcessTimes accepts, and the
    // four FILETIME outputs are valid locals.
    unsafe { GetProcessTimes(process.0, &mut started, &mut exited, &mut kernel, &mut user) }
        .ok()?;
    Some(((started.dwHighDateTime as u64) << 32) | started.dwLowDateTime as u64)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_current_process_has_a_start_time_and_missing_ones_do_not() {
        assert!(start_time(std::process::id()).is_some_and(|ticks| ticks > 0));
        assert_eq!(start_time(u32::MAX), None);
    }
}
