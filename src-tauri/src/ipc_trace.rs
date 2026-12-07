//! Vibe Island fork: what the windows ask of the engine, how often, and how long the measured
//! pieces of work take. Off unless the island starts with FLY_ISLAND_TRACE_IPC set; then a
//! summary goes to the log every half minute. This is how polling that costs more than it looks
//! is found: a command asked for twice a second by a hook nobody remembers.

use std::{
    collections::BTreeMap,
    sync::{LazyLock, Mutex, PoisonError},
    time::{Duration, Instant},
};

const REPORT_EVERY: Duration = Duration::from_secs(30);
/// The commands and pieces of work named in one report, busiest first.
const REPORTED: usize = 14;

static ENABLED: LazyLock<bool> = LazyLock::new(|| std::env::var_os("FLY_ISLAND_TRACE_IPC").is_some());
static TALLY: Mutex<Tally> = Mutex::new(Tally { since: None, calls: BTreeMap::new(), work: BTreeMap::new() });

struct Tally {
    since: Option<Instant>,
    calls: BTreeMap<String, u32>,
    work: BTreeMap<&'static str, (u32, Duration)>,
}

/// The windows' command handler, counting each call on its way in.
pub(crate) fn counted<R: tauri::Runtime>(
    commands: impl Fn(tauri::ipc::Invoke<R>) -> bool + Send + Sync + 'static,
) -> impl Fn(tauri::ipc::Invoke<R>) -> bool + Send + Sync + 'static {
    move |invoke| {
        command(invoke.message.command());
        commands(invoke)
    }
}

/// Counts one call of the Tauri command `name`.
fn command(name: &str) {
    if *ENABLED {
        record(|tally| *tally.calls.entry(name.to_string()).or_default() += 1);
    }
}

/// Runs `work`, adding its time to what `name` has cost.
pub(crate) fn timed<T>(name: &'static str, work: impl FnOnce() -> T) -> T {
    if !*ENABLED {
        return work();
    }
    let started = Instant::now();
    let result = work();
    let took = started.elapsed();
    record(|tally| {
        let (runs, total) = tally.work.entry(name).or_default();
        *runs += 1;
        *total += took;
    });
    result
}

fn record(add: impl FnOnce(&mut Tally)) {
    let report = {
        let mut tally = TALLY.lock().unwrap_or_else(PoisonError::into_inner);
        add(&mut tally);
        let now = Instant::now();
        let since = *tally.since.get_or_insert(now);
        (now.duration_since(since) >= REPORT_EVERY).then(|| {
            tally.since = Some(now);
            summary(now.duration_since(since), std::mem::take(&mut tally.calls), std::mem::take(&mut tally.work))
        })
    };
    if let Some((calls, work)) = report {
        crate::app_log::event(crate::app_log::Category::Startup, "ipc_trace", &[("calls_per_s", &calls), ("work_ms_per_s", &work)]);
    }
}

/// `name=per second` for the busiest commands, and `name=ms per second(runs)` for the costliest work.
fn summary(over: Duration, calls: BTreeMap<String, u32>, work: BTreeMap<&'static str, (u32, Duration)>) -> (String, String) {
    let seconds = over.as_secs_f64().max(0.001);
    let mut calls: Vec<_> = calls.into_iter().collect();
    calls.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    let total: u32 = calls.iter().map(|(_, count)| count).sum();
    let mut text = vec![format!("all={:.1}", f64::from(total) / seconds)];
    text.extend(calls.iter().take(REPORTED).map(|(name, count)| format!("{name}={:.2}", f64::from(*count) / seconds)));
    let mut work: Vec<_> = work.into_iter().collect();
    work.sort_by(|a, b| b.1 .1.cmp(&a.1 .1).then_with(|| a.0.cmp(b.0)));
    let work = work
        .iter()
        .take(REPORTED)
        .map(|(name, (runs, total))| format!("{name}={:.2}({runs})", total.as_secs_f64() * 1000.0 / seconds))
        .collect::<Vec<_>>();
    (text.join(" "), work.join(" "))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_summary_names_the_busiest_first_as_rates() {
        let calls = BTreeMap::from([("get_agent_status".to_string(), 20), ("list_agent_sessions".to_string(), 10)]);
        let work = BTreeMap::from([("list_agent_sessions", (10, Duration::from_millis(250))), ("get_agent_status", (20, Duration::from_millis(20)))]);
        let (calls, work) = summary(Duration::from_secs(10), calls, work);
        assert_eq!(calls, "all=3.0 get_agent_status=2.00 list_agent_sessions=1.00");
        assert_eq!(work, "list_agent_sessions=25.00(10) get_agent_status=2.00(20)");
    }
}
