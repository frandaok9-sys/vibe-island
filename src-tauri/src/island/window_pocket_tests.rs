use std::time::{Duration, Instant};

use windows::Win32::Foundation::{POINT, RECT};

use super::*;

#[test]
fn the_pocket_hangs_centred_a_neck_below_the_island() {
    let pocket = pocket_rect(34.0);
    assert_eq!(pocket.top, 34.0 + NECK);
    assert_eq!(pocket.left + pocket.width / 2.0, STAGE_WINDOW_WIDTH / 2.0);
    assert_eq!((pocket.width, pocket.height), (POCKET_WIDTH, POCKET_HEIGHT));
}

#[test]
fn the_cursor_is_on_the_pocket_near_it_or_away() {
    let pocket = pocket_rect(34.0);
    let centre = (STAGE_WINDOW_WIDTH / 2.0, pocket.top + pocket.height / 2.0);
    assert_eq!(zone(pocket, centre), Zone::On);
    // A little past its edge still counts, the island above it is only near.
    assert_eq!(zone(pocket, (pocket.left - 10.0, pocket.top - 10.0)), Zone::On);
    assert_eq!(zone(pocket, (centre.0, 4.0)), Zone::Near);
    assert_eq!(zone(pocket, (centre.0 + 300.0, 200.0)), Zone::Near);
    // Far to a side, far below, or on a monitor above the island's.
    assert_eq!(zone(pocket, (centre.0 + 500.0, 60.0)), Zone::Away);
    assert_eq!(zone(pocket, (centre.0, 600.0)), Zone::Away);
    assert_eq!(zone(pocket, (centre.0, -300.0)), Zone::Away);
}

#[test]
fn resting_on_the_pocket_arms_it_and_leaving_starts_over() {
    let start = Instant::now();
    let mut dwell = Dwell::default();
    assert_eq!(dwell.phase(Zone::Near, false, start), PocketPhase::Near);
    assert_eq!(dwell.phase(Zone::On, false, start), PocketPhase::Hover);
    assert_eq!(dwell.phase(Zone::On, false, start + ARM_AFTER / 2), PocketPhase::Hover);
    assert_eq!(dwell.phase(Zone::On, false, start + ARM_AFTER), PocketPhase::Armed);
    // Passing off it and back on needs the whole rest again.
    assert_eq!(dwell.phase(Zone::Near, false, start + ARM_AFTER), PocketPhase::Near);
    let back = start + ARM_AFTER + Duration::from_millis(10);
    assert_eq!(dwell.phase(Zone::On, false, back), PocketPhase::Hover);
    assert_eq!(dwell.phase(Zone::Away, false, back), PocketPhase::Hidden);
}

#[test]
fn a_full_island_shows_the_pocket_but_never_arms_it() {
    let start = Instant::now();
    let mut dwell = Dwell::default();
    assert_eq!(dwell.phase(Zone::Near, true, start), PocketPhase::Full);
    assert_eq!(dwell.phase(Zone::On, true, start), PocketPhase::Full);
    assert_eq!(dwell.phase(Zone::On, true, start + ARM_AFTER * 4), PocketPhase::Full);
    assert_eq!(dwell.phase(Zone::Away, true, start), PocketPhase::Hidden);
}

#[test]
fn a_window_carried_by_its_title_moves_and_one_held_by_its_frame_resizes() {
    let window = RECT { left: 100, top: 100, right: 900, bottom: 700 };
    assert!(grabs_title(window, POINT { x: 400, y: 116 }));
    // The top edge, a side and the lower corner resize it.
    assert!(!grabs_title(window, POINT { x: 400, y: 103 }));
    assert!(!grabs_title(window, POINT { x: 895, y: 400 }));
    assert!(!grabs_title(window, POINT { x: 899, y: 699 }));
}
