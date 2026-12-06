use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::time::Duration;

use serde_json::json;

use super::auth::{authorize_url, challenge_for, parse_callback, valid_client_id, wait_for_code, Callback, REDIRECT_URI};
use super::web::{is_saveable, parse_devices, parse_playing};

#[test]
fn challenge_matches_rfc_7636() {
    assert_eq!(challenge_for("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
}

#[test]
fn client_id_is_32_hex_digits() {
    assert!(valid_client_id("0123456789abcdef0123456789ABCDEF"));
    assert!(!valid_client_id("0123456789abcdef"));
    assert!(!valid_client_id("0123456789abcdef0123456789abcdeg"));
    assert!(!valid_client_id(""));
}

#[test]
fn authorize_url_carries_every_parameter_encoded() {
    let url = authorize_url("abc", "s t", "challenge").unwrap();
    let pairs: Vec<(String, String)> = url.query_pairs().map(|(k, v)| (k.into_owned(), v.into_owned())).collect();
    let get = |key: &str| pairs.iter().find(|(name, _)| name == key).map(|(_, value)| value.as_str());
    assert_eq!(url.host_str(), Some("accounts.spotify.com"));
    assert_eq!(get("redirect_uri"), Some(REDIRECT_URI));
    assert_eq!(get("state"), Some("s t"));
    assert_eq!(get("code_challenge_method"), Some("S256"));
    assert_eq!(get("response_type"), Some("code"));
    assert!(get("scope").unwrap().split(' ').any(|scope| scope == "user-library-modify"));
    assert!(!url.as_str().contains("s t"));
}

#[test]
fn callback_lines_are_told_apart() {
    assert_eq!(parse_callback("GET /favicon.ico HTTP/1.1", "x"), Callback::Other);
    assert_eq!(parse_callback("POST /callback?code=a&state=x HTTP/1.1", "x"), Callback::Other);
    assert_eq!(parse_callback("GET /callback?code=a&state=y HTTP/1.1", "x"), Callback::WrongState);
    assert_eq!(parse_callback("GET /callback?code=a HTTP/1.1", "x"), Callback::WrongState);
    assert_eq!(parse_callback("GET /callback?error=access_denied&state=x HTTP/1.1", "x"), Callback::Denied("access_denied".into()));
    assert_eq!(parse_callback("GET /callback?code=AQ%2Db_c&state=x HTTP/1.1", "x"), Callback::Code("AQ-b_c".into()));
}

fn send(port: u16, line: &str) -> String {
    let mut stream = TcpStream::connect(("127.0.0.1", port)).unwrap();
    stream.write_all(format!("{line}\r\nHost: 127.0.0.1\r\n\r\n").as_bytes()).unwrap();
    let mut reply = String::new();
    let _ = stream.read_to_string(&mut reply);
    reply
}

#[test]
fn listener_skips_strays_and_wrong_states_until_the_code_arrives() {
    let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
    let port = listener.local_addr().unwrap().port();
    let browser = std::thread::spawn(move || {
        // A spare connection that never speaks must not hold the listener up.
        let _idle = TcpStream::connect(("127.0.0.1", port)).unwrap();
        let stray = send(port, "GET /favicon.ico HTTP/1.1");
        let stale = send(port, "GET /callback?code=old&state=other HTTP/1.1");
        let good = send(port, "GET /callback?code=fresh&state=mine HTTP/1.1");
        (stray, stale, good)
    });
    let code = wait_for_code(&listener, "mine", Duration::from_secs(20));
    let (stray, stale, good) = browser.join().unwrap();
    assert_eq!(code, Ok("fresh".to_string()));
    assert!(stray.starts_with("HTTP/1.1 404"));
    assert!(stale.starts_with("HTTP/1.1 400"));
    assert!(good.starts_with("HTTP/1.1 200") && good.contains("close this tab"));
}

#[test]
fn listener_reports_a_refusal() {
    let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
    let port = listener.local_addr().unwrap().port();
    let browser = std::thread::spawn(move || send(port, "GET /callback?error=access_denied&state=s HTTP/1.1"));
    assert_eq!(wait_for_code(&listener, "s", Duration::from_secs(20)), Err(super::error::DENIED.to_string()));
    browser.join().unwrap();
}

#[test]
fn listener_gives_up_after_its_limit() {
    let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
    assert_eq!(wait_for_code(&listener, "s", Duration::from_millis(250)), Err(super::error::TIMEOUT.to_string()));
}

#[test]
fn player_state_becomes_a_track() {
    let state = json!({
        "is_playing": true,
        "device": { "name": "PC" },
        "item": { "uri": "spotify:track:4uLU6hMCjMI75M1A2tKUQC", "name": "Song", "artists": [{ "name": "A" }, { "name": "B" }] }
    });
    let track = parse_playing(&state).unwrap();
    assert_eq!((track.name.as_str(), track.artists.as_str(), track.device.as_deref()), ("Song", "A, B", Some("PC")));
    assert!(track.is_playing && !track.liked);
    let episode = json!({ "item": { "uri": "spotify:episode:512ojhOuo1ktJprKbVcKyQ", "name": "Ep", "show": { "name": "Show" } } });
    assert_eq!(parse_playing(&episode).unwrap().artists, "Show");
    assert_eq!(parse_playing(&json!({ "item": { "uri": "spotify:ad:1", "name": "Ad" } })), None);
    assert_eq!(parse_playing(&json!({ "is_playing": false })), None);
}

#[test]
fn only_songs_and_episodes_go_in_the_library() {
    assert!(is_saveable("spotify:track:4uLU6hMCjMI75M1A2tKUQC"));
    assert!(is_saveable("spotify:episode:512ojhOuo1ktJprKbVcKyQ"));
    assert!(!is_saveable("spotify:album:4uLU6hMCjMI75M1A2tKUQC"));
    assert!(!is_saveable("spotify:track:"));
    assert!(!is_saveable("spotify:track:a&uris=b"));
    assert!(!is_saveable("spotify:track:a:b"));
}

#[test]
fn devices_without_an_id_are_left_out() {
    let answer = json!({ "devices": [
        { "id": "d1", "name": "PC", "type": "Computer", "is_active": true, "is_restricted": false },
        { "id": null, "name": "Ghost", "type": "Speaker" },
        { "id": "d2", "name": "TV", "type": "TV", "is_restricted": true }
    ] });
    let devices = parse_devices(&answer);
    assert_eq!(devices.len(), 2);
    assert!(devices[0].active && !devices[0].restricted);
    assert!(!devices[1].active && devices[1].restricted);
}
