import { useCallback, useEffect, useState } from "react";
import type { MediaState } from "../api";
import { getSpotifyNowPlaying, getSpotifyStatus, onSpotifyChanged, setSpotifyLiked, type SpotifyStatus, type SpotifyTrack } from "./api";

/** The Spotify connection, kept in step with the other windows (Settings connects, the island shows). */
export function useSpotifyStatus() {
  const [status, setStatus] = useState<SpotifyStatus | null>(null);
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    getSpotifyStatus()
      .then((next) => { if (!disposed) setStatus(next ?? null); })
      .catch((error: unknown) => console.error("Failed to read the Spotify connection", error));
    onSpotifyChanged((next) => { if (!disposed) setStatus(next); })
      .then((stop) => { if (disposed) stop(); else unlisten = stop; })
      .catch(() => {});
    return () => { disposed = true; unlisten?.(); };
  }, []);
  return [status, setStatus] as const;
}

/** Spotify's media session: its id is Spotify.exe, or the Store app's family name. */
export function isSpotifySource(mediaState: Pick<MediaState, "activeSessionId" | "sourceApp">) {
  return /spotify/i.test(mediaState.activeSessionId ?? mediaState.sourceApp ?? "");
}

const sameTitle = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
/** The media controls can name a new song a moment before the Web API does. */
const CATCH_UP_MS = 1500;

/**
 * The song Spotify plays, with its heart, while the music page is open on a Spotify song and the
 * account is connected. Nothing polls: Spotify is asked again only when the song changes.
 */
export function useSpotifyTrack(mediaState: MediaState, active: boolean) {
  const [status] = useSpotifyStatus();
  const connected = Boolean(status?.connected);
  const title = mediaState.title ?? "";
  const onSpotify = connected && Boolean(title) && isSpotifySource(mediaState);
  const key = onSpotify && active ? `${title}\u001f${mediaState.artist ?? ""}` : null;
  const [found, setFound] = useState<{ key: string; track: SpotifyTrack } | null>(null);
  // An error belongs to the song it happened on, like the heart.
  const [failure, setFailure] = useState<{ key: string; code: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    let retry: number | undefined;
    const ask = (again: boolean) => {
      getSpotifyNowPlaying()
        .then((track) => {
          if (cancelled) return;
          if (track && !sameTitle(track.name, title) && !again) {
            retry = window.setTimeout(() => ask(true), CATCH_UP_MS);
            return;
          }
          setFound(track && sameTitle(track.name, title) ? { key, track } : null);
        })
        .catch((error: unknown) => { if (!cancelled) setFailure({ key, code: String(error) }); });
    };
    ask(false);
    return () => { cancelled = true; window.clearTimeout(retry); };
  }, [key, title]);

  const track = found && found.key === key ? found.track : null;
  const failed = failure && failure.key === key ? failure.code : null;
  const toggleLike = useCallback(() => {
    if (!found || found.key !== key || saving) return;
    const before = found;
    const liked = !before.track.liked;
    // The heart turns at once and turns back if Spotify refuses.
    setFound({ key: before.key, track: { ...before.track, liked } });
    setSaving(true);
    setFailure(null);
    setSpotifyLiked(before.track.uri, liked)
      .catch((error: unknown) => {
        setFound((now) => (now?.key === before.key ? before : now));
        setFailure({ key: before.key, code: String(error) });
      })
      .finally(() => setSaving(false));
  }, [found, key, saving]);

  return { connected, onSpotify, track, saving, failed, toggleLike, dismissFailure: () => setFailure(null) };
}
