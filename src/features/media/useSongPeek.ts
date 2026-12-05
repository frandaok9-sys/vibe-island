import { useEffect, useState } from "react";

/** How long a new song shows on the collapsed island before making way. */
export const SONG_PEEK_MS = 6000;

/**
 * Vibe Island fork: true for `ms` after `song` (a key of the playing track, null when none plays)
 * changes, so the collapsed island can show the song for a moment instead of the whole time.
 * Pausing and resuming the same song does not show it again.
 */
export function useSongPeek(song: string | null, ms = SONG_PEEK_MS): boolean {
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    if (song === null) return;
    const timer = window.setTimeout(() => setShown(song), ms);
    return () => window.clearTimeout(timer);
  }, [song, ms]);
  return song !== null && shown !== song;
}
