import { useEffect, useState } from "react";
import { usePlugins } from "../../features/plugins";
import { voicePhase, VOICE_STALE_MS } from "../../features/voice/voicePhase";
import "./IslandVoiceGlow.css";

/** How long the rim takes to go out once Jarvis is done (IslandVoiceGlow.css). */
const FADE_MS = 320;

/**
 * Vibe Island fork: while Jarvis listens, thinks or speaks, `:root[data-voice]` lights the
 * island's rim (IslandVoiceGlow.css); when it is done the rim fades out ("fading") before the
 * attribute goes. A phase that stops being reported goes out on its own after VOICE_STALE_MS.
 */
export function useVoiceGlow() {
  const snapshot = usePlugins();
  const [now, setNow] = useState(() => Date.now());
  const current = voicePhase(snapshot, Date.now());
  const phase = current?.phase ?? null;
  const since = current?.since ?? 0;

  // Look again when a reported phase would go stale without news.
  useEffect(() => {
    if (!since) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, since + VOICE_STALE_MS - Date.now()) + 50);
    return () => window.clearTimeout(timer);
  }, [since, now]);

  useEffect(() => {
    const root = document.documentElement;
    if (phase) {
      root.dataset.voice = phase;
      return;
    }
    if (!root.dataset.voice) return;
    root.dataset.voice = "fading";
    const timer = window.setTimeout(() => { delete root.dataset.voice; }, FADE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => () => { delete document.documentElement.dataset.voice; }, []);
}
