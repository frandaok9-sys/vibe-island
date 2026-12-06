import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

/** The connection to the user's own Spotify developer app (src-tauri/src/spotify). */
export type SpotifyStatus = {
  clientId: string | null;
  connected: boolean;
  /** A sign-in is waiting for the browser. */
  connecting: boolean;
  account: string | null;
  /** What the developer app must list as its redirect URI, letter for letter. */
  redirectUri: string;
};

export type SpotifyTrack = {
  uri: string;
  name: string;
  artists: string;
  /** In the account's Liked Songs. */
  liked: boolean;
  isPlaying: boolean;
  device: string | null;
};

export type SpotifyDevice = {
  id: string;
  name: string;
  /** Spotify's own word: Computer, Smartphone, Speaker, TV… */
  kind: string;
  active: boolean;
  restricted: boolean;
};

export function getSpotifyStatus() {
  return invoke<SpotifyStatus | null>("spotify_status");
}

/** Opens Spotify's consent page and resolves once the user allowed the app (or gave up). */
export function connectSpotify(clientId: string) {
  return invoke<SpotifyStatus>("spotify_connect", { clientId });
}

export function cancelSpotifyConnect() {
  return invoke<void>("spotify_cancel_connect");
}

export function disconnectSpotify() {
  return invoke<SpotifyStatus>("spotify_disconnect");
}

export function getSpotifyNowPlaying() {
  return invoke<SpotifyTrack | null>("spotify_now_playing");
}

export function setSpotifyLiked(uri: string, liked: boolean) {
  return invoke<void>("spotify_set_liked", { uri, liked });
}

export function getSpotifyDevices() {
  return invoke<SpotifyDevice[] | null>("spotify_devices");
}

export function transferSpotify(deviceId: string) {
  return invoke<void>("spotify_transfer", { deviceId });
}

export function onSpotifyChanged(handler: (status: SpotifyStatus) => void) {
  return listen<SpotifyStatus>("spotify-changed", (event) => handler(event.payload));
}
