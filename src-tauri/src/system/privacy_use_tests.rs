use super::*;

const BOOT: u64 = 1_000_000_000;
const SECOND: u64 = 10_000_000;

fn desktop(path: &str, start: u64, stop: u64) -> ConsentEntry {
    ConsentEntry { key: path.replace('\\', "#"), packaged: false, start, stop }
}

fn packaged(family: &str, start: u64, stop: u64) -> ConsentEntry {
    ConsentEntry { key: family.to_string(), packaged: true, start, stop }
}

#[test]
fn a_capture_counts_while_its_holder_runs() {
    let chrome = desktop(r"C:\Program Files\Google\Chrome\Application\chrome.exe", BOOT + 60 * SECOND, 0);
    assert_eq!(in_use(&[chrome], BOOT, |_| vec![BOOT + 5 * SECOND]), ["Chrome"]);
}

#[test]
fn stale_and_finished_entries_do_not_count() {
    let entries = [
        // From before this boot: the PC went down mid-call.
        desktop(r"C:\Riot Games\VALORANT\live\VALORANT-Win64-Shipping.exe", BOOT - SECOND, 0),
        // Stopped.
        desktop(r"C:\Apps\Zoom\bin\Zoom.exe", BOOT + SECOND, BOOT + 9 * SECOND),
    ];
    assert!(in_use(&entries, BOOT, |_| vec![BOOT]).is_empty());
}

#[test]
fn a_capture_whose_app_is_gone_or_restarted_does_not_count() {
    let discord = desktop(r"C:\Users\me\AppData\Local\Discord\app-1.0\Discord.exe", BOOT + 60 * SECOND, 0);
    // Not running.
    assert!(in_use(std::slice::from_ref(&discord), BOOT, |_| Vec::new()).is_empty());
    // Running, but started after the capture: it crashed and was opened again.
    assert!(in_use(std::slice::from_ref(&discord), BOOT, |_| vec![BOOT + 90 * SECOND]).is_empty());
    // Started a moment "after" by clock rounding: still the holder.
    assert_eq!(in_use(&[discord], BOOT, |_| vec![BOOT + 61 * SECOND]), ["Discord"]);
}

#[test]
fn jarvis_and_the_island_are_not_news() {
    let entries = [
        desktop(r"C:\dev\vibe-island\tools\jarvis\bin\jarvis.exe", BOOT + SECOND, 0),
        desktop(r"C:\dev\vibe-island\src-tauri\target\release\fly-island.exe", BOOT + SECOND, 0),
    ];
    assert!(in_use(&entries, BOOT, |_| vec![BOOT]).is_empty());
}

#[test]
fn each_app_is_named_once_in_order() {
    let entries = [
        desktop(r"C:\Program Files\Google\Chrome\Application\chrome.exe", BOOT + SECOND, 0),
        packaged("MSTeams_8wekyb3d8bbwe", BOOT + SECOND, 0),
        desktop(r"D:\Portable\Chrome\chrome.exe", BOOT + SECOND, 0),
    ];
    assert_eq!(in_use(&entries, BOOT, |_| vec![BOOT]), ["Chrome", "Teams"]);
}

#[test]
fn packaged_apps_are_held_by_processes_in_their_package_folder() {
    let camera = packaged("Microsoft.WindowsCamera_8wekyb3d8bbwe", BOOT + 60 * SECOND, 0);
    let processes = [
        (r"C:\Program Files\WindowsApps\Microsoft.WindowsCamera_2025.2.1.0_x64__8wekyb3d8bbwe\WindowsCamera.exe".to_string(), BOOT + 2 * SECOND),
        (r"C:\Program Files\WindowsApps\Microsoft.WindowsCameraExtra_1.0.0.0_x64__8wekyb3d8bbwe\Other.exe".to_string(), BOOT + 3 * SECOND),
        (r"C:\Program Files\WindowsApps\Microsoft.WindowsCamera_2025.2.1.0_x64__otherpublisher\Fake.exe".to_string(), BOOT + 4 * SECOND),
    ];
    assert_eq!(packaged_holders(&camera, &processes), [BOOT + 2 * SECOND]);
    assert!(packaged_holders(&camera, &processes[1..]).is_empty());
}

#[test]
fn names_are_short_and_readable() {
    let name = |entry: ConsentEntry| display_name(&entry);
    assert_eq!(name(desktop(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", 0, 0)), "Edge");
    assert_eq!(name(desktop(r"C:\Games\VALORANT-Win64-Shipping.exe", 0, 0)), "VALORANT");
    assert_eq!(name(desktop(r"C:\Tools\recorder.exe", 0, 0)), "Recorder");
    assert_eq!(name(packaged("Microsoft.WindowsCamera_8wekyb3d8bbwe", 0, 0)), "Camera");
    assert_eq!(name(packaged("5319275A.WhatsAppDesktop_cv1g1gvanyjgm", 0, 0)), "WhatsApp");
    assert_eq!(name(packaged("Microsoft.ScreenSketch_8wekyb3d8bbwe", 0, 0)), "Snipping Tool");
    assert_eq!(name(packaged("Contoso.PodcastStudio_abc123", 0, 0)), "Podcast Studio");
}
