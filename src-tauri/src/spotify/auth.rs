//! Signing in to Spotify with the user's own developer app, by the PKCE flow: the browser opens
//! Spotify's consent page, which sends the user back to a one-shot listener on 127.0.0.1, and
//! the code it carries is traded for tokens. No client secret is involved. The refresh token is
//! kept in the Windows Credential Manager; the access token only in memory.

use std::io::{ErrorKind, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use keyring::{Entry, Error as KeyringError};
use reqwest::Url;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};

use super::{client, error};

/// Spotify only accepts a redirect it was told about, letter for letter, so the port is fixed.
pub(super) const PORT: u16 = 47325;
pub(super) const REDIRECT_URI: &str = "http://127.0.0.1:47325/callback";
const AUTHORIZE_URL: &str = "https://accounts.spotify.com/authorize";
const TOKEN_URL: &str = "https://accounts.spotify.com/api/token";
const SCOPES: &str = "user-read-playback-state user-modify-playback-state user-read-currently-playing user-library-read user-library-modify";
const KEYRING_SERVICE: &str = "com.flyisland.app.spotify";
const KEYRING_ACCOUNT: &str = "connection";
/// How long the browser has to come back after the consent page opened.
const WAIT_LIMIT: Duration = Duration::from_secs(180);
/// An access token is renewed this long before Spotify says it runs out.
const EARLY_RENEWAL: Duration = Duration::from_secs(60);

/// What is kept between launches: the developer app, and the account it was allowed by.
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Stored {
    pub client_id: String,
    #[serde(default)]
    pub refresh_token: Option<String>,
    #[serde(default)]
    pub account: Option<String>,
}

struct Access {
    token: String,
    expires: Instant,
}

static STORED: OnceLock<Mutex<Option<Stored>>> = OnceLock::new();
static ACCESS: Mutex<Option<Access>> = Mutex::new(None);
/// One sign-in at a time: a second one would race the first for the port.
pub(super) static CONNECTING: AtomicBool = AtomicBool::new(false);
static CANCEL: AtomicBool = AtomicBool::new(false);
/// Renewals wait for each other: Spotify may hand out a new refresh token and void the old one.
static RENEWAL: OnceLock<tokio::sync::Mutex<()>> = OnceLock::new();

fn stored_cell() -> &'static Mutex<Option<Stored>> {
    STORED.get_or_init(|| Mutex::new(read_keyring()))
}

fn read_keyring() -> Option<Stored> {
    let secret = Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT).ok()?.get_password().ok()?;
    serde_json::from_str::<Stored>(&secret).ok().filter(|stored| !stored.client_id.trim().is_empty())
}

/// The saved developer app and account, read from the Credential Manager the first time.
pub(super) fn stored() -> Option<Stored> {
    stored_cell().lock().ok().and_then(|stored| stored.clone())
}

fn save(stored: Option<Stored>) -> Result<(), String> {
    let entry = Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT).map_err(|_| error::CREDENTIALS.to_string())?;
    match &stored {
        Some(value) => {
            let secret = serde_json::to_string(value).map_err(|_| error::CREDENTIALS.to_string())?;
            entry.set_password(&secret).map_err(|_| error::CREDENTIALS.to_string())?;
        }
        None => match entry.delete_credential() {
            Ok(()) | Err(KeyringError::NoEntry) => {}
            Err(_) => return Err(error::CREDENTIALS.to_string()),
        },
    }
    if let Ok(mut cell) = stored_cell().lock() {
        *cell = stored;
    }
    Ok(())
}

fn forget_access() {
    if let Ok(mut access) = ACCESS.lock() {
        *access = None;
    }
}

/// A Client ID as Spotify writes them: 32 hex digits. Anything else would only fail at Spotify.
pub(super) fn valid_client_id(client_id: &str) -> bool {
    client_id.len() == 32 && client_id.bytes().all(|byte| byte.is_ascii_hexdigit())
}

/// The S256 challenge for a verifier (RFC 7636 §4.2).
pub(super) fn challenge_for(verifier: &str) -> String {
    URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
}

fn random_text(bytes: usize) -> Result<String, String> {
    let mut random = vec![0u8; bytes];
    getrandom::fill(&mut random).map_err(|_| error::NETWORK.to_string())?;
    Ok(URL_SAFE_NO_PAD.encode(random))
}

pub(super) fn authorize_url(client_id: &str, state: &str, challenge: &str) -> Result<Url, String> {
    Url::parse_with_params(AUTHORIZE_URL, [
        ("client_id", client_id),
        ("response_type", "code"),
        ("redirect_uri", REDIRECT_URI),
        ("state", state),
        ("scope", SCOPES),
        ("code_challenge_method", "S256"),
        ("code_challenge", challenge),
    ])
    .map_err(|_| error::NETWORK.to_string())
}

/// What one request to the listener turned out to be.
#[derive(Debug, PartialEq)]
pub(super) enum Callback {
    /// Not the redirect (a favicon, a stray request): answered and ignored.
    Other,
    /// The redirect, but for another sign-in than this one.
    WrongState,
    Denied(String),
    Code(String),
}

/// Reads the request line `GET /callback?code=…&state=… HTTP/1.1`.
pub(super) fn parse_callback(request_line: &str, expected_state: &str) -> Callback {
    let mut parts = request_line.split_whitespace();
    let (Some("GET"), Some(target)) = (parts.next(), parts.next()) else { return Callback::Other };
    let Ok(url) = Url::parse(&format!("http://127.0.0.1{target}")) else { return Callback::Other };
    if url.path() != "/callback" {
        return Callback::Other;
    }
    let find = |key: &str| url.query_pairs().find(|(name, _)| name == key).map(|(_, value)| value.into_owned());
    if find("state").as_deref() != Some(expected_state) {
        return Callback::WrongState;
    }
    if let Some(reason) = find("error") {
        return Callback::Denied(reason);
    }
    find("code").filter(|code| !code.is_empty()).map_or(Callback::WrongState, Callback::Code)
}

fn answer(mut stream: TcpStream, status: &str, message: &str) {
    let body = format!("<!doctype html><meta charset=\"utf-8\"><title>Vibe Island</title><body style=\"font:16px system-ui;background:#000;color:#eee;display:grid;place-items:center;height:90vh\"><p>{message}</p></body>");
    let reply = format!("HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len());
    let _ = stream.write_all(reply.as_bytes());
}

/// The first line of a request, read with a short limit: browsers open idle spare connections.
fn request_line(stream: &mut TcpStream) -> Option<String> {
    stream.set_nonblocking(false).ok()?;
    stream.set_read_timeout(Some(Duration::from_secs(2))).ok()?;
    let mut head = Vec::new();
    let mut chunk = [0u8; 1024];
    while !head.windows(2).any(|pair| pair == b"\r\n") && head.len() < 8192 {
        let read = stream.read(&mut chunk).ok()?;
        if read == 0 {
            break;
        }
        head.extend_from_slice(&chunk[..read]);
    }
    let text = String::from_utf8_lossy(&head);
    text.lines().next().map(str::to_string)
}

/// Waits for the browser to come back with a code for this sign-in.
pub(super) fn wait_for_code(listener: &TcpListener, state: &str, limit: Duration) -> Result<String, String> {
    listener.set_nonblocking(true).map_err(|_| error::PORT_BUSY.to_string())?;
    let deadline = Instant::now() + limit;
    while Instant::now() < deadline {
        if CANCEL.load(Ordering::SeqCst) {
            return Err(error::CANCELLED.to_string());
        }
        let mut stream = match listener.accept() {
            Ok((stream, _)) => stream,
            Err(failure) if failure.kind() == ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(100));
                continue;
            }
            Err(_) => continue,
        };
        let Some(line) = request_line(&mut stream) else { continue };
        match parse_callback(&line, state) {
            Callback::Other => answer(stream, "404 Not Found", ""),
            Callback::WrongState => answer(stream, "400 Bad Request", "This sign-in link is out of date. Start again from Vibe Island."),
            Callback::Denied(_) => {
                answer(stream, "200 OK", "Spotify was not connected. You can close this tab.");
                return Err(error::DENIED.to_string());
            }
            Callback::Code(code) => {
                answer(stream, "200 OK", "Spotify is connected to Vibe Island. You can close this tab.");
                return Ok(code);
            }
        }
    }
    Err(error::TIMEOUT.to_string())
}

#[derive(Deserialize)]
struct TokenReply {
    access_token: String,
    #[serde(default)]
    refresh_token: Option<String>,
    #[serde(default)]
    expires_in: Option<u64>,
}

fn form_body(pairs: &[(&str, &str)]) -> Result<String, String> {
    // reqwest is built without its form feature; Url encodes the pairs the way a form would.
    Ok(Url::parse_with_params("http://localhost/", pairs)
        .map_err(|_| error::NETWORK.to_string())?
        .query()
        .unwrap_or_default()
        .to_string())
}

async fn token_request(pairs: &[(&str, &str)]) -> Result<TokenReply, String> {
    let response = client()?
        .post(TOKEN_URL)
        .header(reqwest::header::CONTENT_TYPE, "application/x-www-form-urlencoded")
        .body(form_body(pairs)?)
        .send()
        .await
        .map_err(|_| error::NETWORK.to_string())?;
    let status = response.status();
    let body: Value = response.json().await.unwrap_or(Value::Null);
    if status.is_success() {
        return serde_json::from_value(body).map_err(|_| error::NETWORK.to_string());
    }
    // An expired, revoked or unknown grant needs the user to allow the app again.
    Err(match body.get("error").and_then(Value::as_str) {
        Some("invalid_grant") => error::REAUTHORIZE,
        Some("invalid_client") => error::INVALID_CLIENT,
        _ => error::NETWORK,
    }
    .to_string())
}

fn keep_access(reply: &TokenReply) {
    let lifetime = Duration::from_secs(reply.expires_in.unwrap_or(3600)).saturating_sub(EARLY_RENEWAL);
    if let Ok(mut access) = ACCESS.lock() {
        *access = Some(Access { token: reply.access_token.clone(), expires: Instant::now() + lifetime });
    }
}

/// Clears the flag when the sign-in ends, however it ends.
struct Connecting;
impl Drop for Connecting {
    fn drop(&mut self) {
        CONNECTING.store(false, Ordering::SeqCst);
    }
}

/// Opens Spotify's consent page and waits for the user to allow the app. Returns the code
/// exchange's result already saved.
pub(super) async fn connect(client_id: String) -> Result<(), String> {
    let client_id = client_id.trim().to_string();
    if !valid_client_id(&client_id) {
        return Err(error::INVALID_CLIENT.to_string());
    }
    if CONNECTING.swap(true, Ordering::SeqCst) {
        return Err(error::BUSY.to_string());
    }
    let _connecting = Connecting;
    CANCEL.store(false, Ordering::SeqCst);
    // Bound before the browser opens, so the redirect never finds the port closed.
    let listener = TcpListener::bind(("127.0.0.1", PORT)).map_err(|_| error::PORT_BUSY.to_string())?;
    let verifier = random_text(64)?;
    let state = random_text(16)?;
    let url = authorize_url(&client_id, &state, &challenge_for(&verifier))?;
    tauri_plugin_opener::open_url(url.as_str(), None::<&str>).map_err(|_| error::BROWSER.to_string())?;
    let code = tauri::async_runtime::spawn_blocking(move || wait_for_code(&listener, &state, WAIT_LIMIT))
        .await
        .map_err(|_| error::NETWORK.to_string())??;
    let reply = token_request(&[
        ("client_id", &client_id),
        ("grant_type", "authorization_code"),
        ("code", &code),
        ("redirect_uri", REDIRECT_URI),
        ("code_verifier", &verifier),
    ])
    .await?;
    keep_access(&reply);
    let refresh_token = reply.refresh_token.clone().ok_or_else(|| error::NETWORK.to_string())?;
    save(Some(Stored { client_id, refresh_token: Some(refresh_token), account: None }))
}

/// Stops a sign-in still waiting for the browser.
pub(super) fn cancel() {
    CANCEL.store(true, Ordering::SeqCst);
}

/// Forgets the account; the Client ID stays, so connecting again is one click.
pub(super) fn disconnect() -> Result<(), String> {
    cancel();
    forget_access();
    let kept = stored().map(|stored| Stored { client_id: stored.client_id, refresh_token: None, account: None });
    save(kept)
}

/// Notes the account's display name once the API has told it.
pub(super) fn remember_account(name: String) {
    if let Some(mut current) = stored().filter(|stored| stored.account.as_deref() != Some(name.as_str())) {
        current.account = Some(name);
        let _ = save(Some(current));
    }
}

/// A token for the Web API, renewed when it is about to run out or when `renew` asks for it
/// (Spotify answered 401). A refused renewal forgets the account: the user has to allow it again.
pub(super) async fn access_token(renew: bool) -> Result<String, String> {
    let current = || ACCESS.lock().ok().and_then(|access| {
        access.as_ref().filter(|access| access.expires > Instant::now()).map(|access| access.token.clone())
    });
    if !renew {
        if let Some(token) = current() {
            return Ok(token);
        }
    }
    let previous = current();
    let _renewing = RENEWAL.get_or_init(|| tokio::sync::Mutex::new(())).lock().await;
    // Another call may have renewed it while this one waited.
    if let Some(token) = current().filter(|token| Some(token) != previous.as_ref() || !renew) {
        return Ok(token);
    }
    let saved = stored().ok_or_else(|| error::NOT_CONNECTED.to_string())?;
    let refresh_token = saved.refresh_token.clone().ok_or_else(|| error::NOT_CONNECTED.to_string())?;
    let reply = match token_request(&[
        ("grant_type", "refresh_token"),
        ("refresh_token", &refresh_token),
        ("client_id", &saved.client_id),
    ])
    .await
    {
        Ok(reply) => reply,
        Err(failure) => {
            if failure == error::REAUTHORIZE {
                let _ = disconnect();
            }
            return Err(failure);
        }
    };
    keep_access(&reply);
    if let Some(rotated) = reply.refresh_token.filter(|token| *token != refresh_token) {
        save(Some(Stored { refresh_token: Some(rotated), ..saved }))?;
    }
    Ok(reply.access_token)
}
