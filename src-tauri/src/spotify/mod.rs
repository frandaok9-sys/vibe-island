//! Vibe Island fork: Spotify's Web API, for what the system media controls cannot do — the heart
//! (Liked Songs) and moving playback to another Spotify Connect device. Play, pause, skip, seek
//! and volume stay with the media controls, which already drive Spotify.
//!
//! The user brings their own developer app (only its Client ID: the PKCE flow needs no secret);
//! see auth.rs. Nothing polls: the island asks again only when the song changes.

mod auth;
mod web;
#[cfg(test)]
mod tests;

use std::sync::atomic::Ordering;
use std::sync::OnceLock;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use web::{SpotifyDevice, SpotifyTrack};

/// The errors the frontend tells apart, each with a sentence of its own.
pub(crate) mod error {
    pub const NOT_CONNECTED: &str = "spotify:notConnected";
    pub const INVALID_CLIENT: &str = "spotify:invalidClient";
    pub const BUSY: &str = "spotify:busy";
    pub const PORT_BUSY: &str = "spotify:portBusy";
    pub const BROWSER: &str = "spotify:browser";
    pub const TIMEOUT: &str = "spotify:timeout";
    pub const CANCELLED: &str = "spotify:cancelled";
    pub const DENIED: &str = "spotify:denied";
    pub const REAUTHORIZE: &str = "spotify:reauthorize";
    pub const FORBIDDEN: &str = "spotify:forbidden";
    pub const NO_DEVICE: &str = "spotify:noDevice";
    pub const RATE_LIMITED: &str = "spotify:rateLimited";
    pub const CREDENTIALS: &str = "spotify:credentials";
    pub const NETWORK: &str = "spotify:network";
}

/// Told to every window when the connection changes, so the island and Settings agree.
const CHANGED_EVENT: &str = "spotify-changed";

static CLIENT: OnceLock<Result<reqwest::Client, String>> = OnceLock::new();

fn client() -> Result<&'static reqwest::Client, String> {
    CLIENT
        .get_or_init(|| reqwest::Client::builder().timeout(Duration::from_secs(15)).build().map_err(|_| error::NETWORK.to_string()))
        .as_ref()
        .map_err(String::clone)
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpotifyStatus {
    client_id: Option<String>,
    connected: bool,
    connecting: bool,
    account: Option<String>,
    /// What the developer app must list as its redirect URI.
    redirect_uri: &'static str,
}

fn status() -> SpotifyStatus {
    let stored = auth::stored();
    SpotifyStatus {
        connected: stored.as_ref().is_some_and(|stored| stored.refresh_token.is_some()),
        client_id: stored.as_ref().map(|stored| stored.client_id.clone()),
        account: stored.and_then(|stored| stored.account),
        connecting: auth::CONNECTING.load(Ordering::SeqCst),
        redirect_uri: auth::REDIRECT_URI,
    }
}

fn announce(app: &AppHandle) {
    let _ = app.emit(CHANGED_EVENT, status());
}

/// Passes a Web API answer on; a connection Spotify no longer accepts is told to every window.
fn watched<T>(app: &AppHandle, result: Result<T, String>) -> Result<T, String> {
    if result.as_ref().err().is_some_and(|failure| failure == error::REAUTHORIZE) {
        announce(app);
    }
    result
}

#[tauri::command]
pub fn spotify_status() -> Result<SpotifyStatus, String> {
    Ok(status())
}

/// Opens Spotify's consent page in the browser and waits (up to three minutes) for the user.
#[tauri::command]
pub async fn spotify_connect(app: AppHandle, client_id: String) -> Result<SpotifyStatus, String> {
    let result = auth::connect(client_id).await;
    if result.is_ok() {
        if let Ok(Some(name)) = web::account_name().await {
            auth::remember_account(name);
        }
    }
    announce(&app);
    result.map(|()| status())
}

/// Stops a sign-in still waiting for the browser; an account already connected stays.
#[tauri::command]
pub fn spotify_cancel_connect() -> Result<(), String> {
    auth::cancel();
    Ok(())
}

#[tauri::command]
pub fn spotify_disconnect(app: AppHandle) -> Result<SpotifyStatus, String> {
    let result = auth::disconnect();
    announce(&app);
    result.map(|()| status())
}

#[tauri::command]
pub async fn spotify_now_playing(app: AppHandle) -> Result<Option<SpotifyTrack>, String> {
    watched(&app, web::now_playing().await)
}

#[tauri::command]
pub async fn spotify_set_liked(app: AppHandle, uri: String, liked: bool) -> Result<(), String> {
    watched(&app, web::set_liked(&uri, liked).await)
}

#[tauri::command]
pub async fn spotify_devices(app: AppHandle) -> Result<Vec<SpotifyDevice>, String> {
    watched(&app, web::devices().await)
}

#[tauri::command]
pub async fn spotify_transfer(app: AppHandle, device_id: String) -> Result<(), String> {
    watched(&app, web::transfer(&device_id).await)
}

macro_rules! tauri_commands {
    ($next:ident [$($done:tt)*] $($rest:tt)*) => {
        $next!([$($done)*
            crate::spotify::spotify_status,
            crate::spotify::spotify_connect,
            crate::spotify::spotify_cancel_connect,
            crate::spotify::spotify_disconnect,
            crate::spotify::spotify_now_playing,
            crate::spotify::spotify_set_liked,
            crate::spotify::spotify_devices,
            crate::spotify::spotify_transfer,
        ] $($rest)*)
    };
}
pub(crate) use tauri_commands;
