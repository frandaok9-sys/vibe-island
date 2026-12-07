import { useEffect, useRef, useState } from "react";
import type { MessagePreview } from "../messages/messagePreview";
import { getCaptured, listenCaptureChanged, type Captured } from "./api";
import { playCaptureSound } from "./captureSound";
import { capturedNotice } from "./capturedNotice";

/** A notice younger than this, when it arrives, plays its sound and shows on the island. */
const FRESH_MS = 5_000;

/**
 * Captured Windows notifications: each new one plays its sound and, Vibe Island fork, shows on the
 * collapsed island for `seconds` like any message (null otherwise, or while previews are held back).
 * `silent` (game mode) holds the sound back too: a full-screen game is not interrupted.
 */
export function useNotificationCapture(enabled = true, seconds = 8, silent = false): MessagePreview | null {
  const [newest, setNewest] = useState<Captured | null>(null);
  const [expired, setExpired] = useState(0);
  const silentRef = useRef(silent);
  useEffect(() => { silentRef.current = silent; }, [silent]);
  useEffect(() => {
    let cancelled = false;
    let off: (() => void) | undefined;
    let newestAt = Date.now();
    const load = async () => {
      const [item] = await getCaptured(false);
      if (cancelled || !item || item.createdAt <= newestAt) return;
      newestAt = item.createdAt;
      if (Date.now() - item.createdAt >= FRESH_MS) return;
      if (!silentRef.current) void playCaptureSound(item.appId);
      setNewest(item);
    };
    void listenCaptureChanged(() => { void load().catch((error: unknown) => console.error("Failed to read the newest captured notice", error)); }).then((unlisten) => {
      if (cancelled) unlisten();
      else off = unlisten;
    }).catch((error: unknown) => console.error("Failed to listen for captured notices", error));
    return () => { cancelled = true; off?.(); };
  }, []);
  const receivedAt = newest?.createdAt ?? 0;
  useEffect(() => {
    if (receivedAt <= 0) return;
    const timer = window.setTimeout(() => setExpired(receivedAt), Math.max(0, receivedAt + seconds * 1000 - Date.now()));
    return () => window.clearTimeout(timer);
  }, [receivedAt, seconds]);
  if (!enabled || !newest || receivedAt <= expired || receivedAt <= Date.now() - seconds * 1000) return null;
  return capturedNotice(newest);
}
