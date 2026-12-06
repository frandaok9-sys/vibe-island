//! The few Web API calls the island makes: the account's name, what plays and whether it is in
//! Liked Songs, the heart itself, and the Spotify Connect devices playback can move to.

use reqwest::header::CONTENT_LENGTH;
use reqwest::{Method, StatusCode, Url};
use serde::Serialize;
use serde_json::{json, Value};

use super::{auth, client, error};

const API: &str = "https://api.spotify.com/v1";

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpotifyTrack {
    pub uri: String,
    pub name: String,
    pub artists: String,
    pub liked: bool,
    pub is_playing: bool,
    /// The device it plays on, as Spotify names it.
    pub device: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpotifyDevice {
    pub id: String,
    pub name: String,
    /// Spotify's own word for it: Computer, Smartphone, Speaker, TV…
    pub kind: String,
    pub active: bool,
    /// Spotify will not take commands for it (some TVs and cars).
    pub restricted: bool,
}

fn endpoint(path: &str, query: &[(&str, &str)]) -> Result<Url, String> {
    Url::parse_with_params(&format!("{API}{path}"), query).map_err(|_| error::NETWORK.to_string())
}

/// One call, renewing the access token once if Spotify says it is no longer good.
async fn call(method: Method, url: Url, body: Option<Value>) -> Result<Option<Value>, String> {
    let mut renew = false;
    loop {
        let token = auth::access_token(renew).await?;
        let mut request = client()?.request(method.clone(), url.clone()).bearer_auth(&token);
        request = match &body {
            Some(body) => request.json(body),
            // Spotify answers 411 to a PUT or DELETE that does not say it carries nothing.
            None if method != Method::GET => request.header(CONTENT_LENGTH, "0").body(Vec::new()),
            None => request,
        };
        let response = request.send().await.map_err(|_| error::NETWORK.to_string())?;
        let status = response.status();
        if status == StatusCode::UNAUTHORIZED && !renew {
            renew = true;
            continue;
        }
        if status.is_success() {
            let text = response.text().await.map_err(|_| error::NETWORK.to_string())?;
            return Ok(serde_json::from_str(&text).ok());
        }
        return Err(match status {
            StatusCode::UNAUTHORIZED => error::REAUTHORIZE,
            // Premium is missing, or the account is not on the developer app's user list.
            StatusCode::FORBIDDEN => error::FORBIDDEN,
            StatusCode::NOT_FOUND => error::NO_DEVICE,
            StatusCode::TOO_MANY_REQUESTS => error::RATE_LIMITED,
            _ => error::NETWORK,
        }
        .to_string());
    }
}

/// The account's display name (or its id, when it has none).
pub(super) async fn account_name() -> Result<Option<String>, String> {
    let me = call(Method::GET, endpoint("/me", &[])?, None).await?;
    Ok(me.and_then(|me| {
        let name = me.get("display_name").and_then(Value::as_str).filter(|name| !name.trim().is_empty());
        name.or_else(|| me.get("id").and_then(Value::as_str)).map(str::to_string)
    }))
}

/// The track or episode in `/me/player`'s answer; `None` for an ad or nothing at all.
pub(super) fn parse_playing(state: &Value) -> Option<SpotifyTrack> {
    let item = state.get("item")?;
    let uri = item.get("uri")?.as_str()?.to_string();
    if !is_saveable(&uri) {
        return None;
    }
    let names = |list: Option<&Value>| -> Vec<String> {
        list.and_then(Value::as_array).into_iter().flatten()
            .filter_map(|entry| entry.get("name").and_then(Value::as_str).map(str::to_string))
            .collect()
    };
    let mut artists = names(item.get("artists"));
    if artists.is_empty() {
        artists.extend(item.get("show").and_then(|show| show.get("name")).and_then(Value::as_str).map(str::to_string));
    }
    Some(SpotifyTrack {
        uri,
        name: item.get("name").and_then(Value::as_str).unwrap_or_default().to_string(),
        artists: artists.join(", "),
        liked: false,
        is_playing: state.get("is_playing").and_then(Value::as_bool).unwrap_or(false),
        device: state.get("device").and_then(|device| device.get("name")).and_then(Value::as_str).map(str::to_string),
    })
}

/// Only songs and podcast episodes go in the library from the island.
pub(super) fn is_saveable(uri: &str) -> bool {
    let mut parts = uri.split(':');
    matches!((parts.next(), parts.next(), parts.next(), parts.next()),
        (Some("spotify"), Some("track" | "episode"), Some(id), None) if !id.is_empty() && id.bytes().all(|b| b.is_ascii_alphanumeric()))
}

/// What Spotify plays now, with its heart; `None` when nothing plays on any device.
pub(super) async fn now_playing() -> Result<Option<SpotifyTrack>, String> {
    let state = call(Method::GET, endpoint("/me/player", &[("additional_types", "episode")])?, None).await?;
    let Some(mut track) = state.as_ref().and_then(parse_playing) else { return Ok(None) };
    let contains = call(Method::GET, endpoint("/me/library/contains", &[("uris", &track.uri)])?, None).await?;
    track.liked = contains.as_ref().and_then(Value::as_array).and_then(|list| list.first()).and_then(Value::as_bool).unwrap_or(false);
    Ok(Some(track))
}

/// Puts the song in Liked Songs, or takes it out.
pub(super) async fn set_liked(uri: &str, liked: bool) -> Result<(), String> {
    if !is_saveable(uri) {
        return Err(error::NETWORK.to_string());
    }
    let method = if liked { Method::PUT } else { Method::DELETE };
    call(method, endpoint("/me/library", &[("uris", uri)])?, None).await.map(|_| ())
}

pub(super) fn parse_devices(answer: &Value) -> Vec<SpotifyDevice> {
    answer.get("devices").and_then(Value::as_array).into_iter().flatten()
        .filter_map(|device| Some(SpotifyDevice {
            id: device.get("id")?.as_str()?.to_string(),
            name: device.get("name").and_then(Value::as_str).unwrap_or_default().to_string(),
            kind: device.get("type").and_then(Value::as_str).unwrap_or_default().to_string(),
            active: device.get("is_active").and_then(Value::as_bool).unwrap_or(false),
            restricted: device.get("is_restricted").and_then(Value::as_bool).unwrap_or(false),
        }))
        .collect()
}

pub(super) async fn devices() -> Result<Vec<SpotifyDevice>, String> {
    let answer = call(Method::GET, endpoint("/me/player/devices", &[])?, None).await?;
    Ok(answer.as_ref().map(parse_devices).unwrap_or_default())
}

/// Moves playback to another device, keeping it playing or paused as it was.
pub(super) async fn transfer(device_id: &str) -> Result<(), String> {
    if device_id.is_empty() || device_id.len() > 128 {
        return Err(error::NO_DEVICE.to_string());
    }
    call(Method::PUT, endpoint("/me/player", &[])?, Some(json!({ "device_ids": [device_id] }))).await.map(|_| ())
}
