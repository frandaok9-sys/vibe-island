import type { PluginsSnapshot } from "../plugins";
import { VOICE_PLUGIN } from "../voice/voicePhase.ts";

/**
 * Vibe Island fork: a Dot at work. Dots (OpenDots, tools/dots) reports every conversation turn
 * through the webhook plugin as the task "dot-<conversation id>": running while the Dot writes,
 * waiting when it needs the owner's review, completed when it is done. The collapsed bar shows the
 * one to look at (CollapsedDots.tsx) and a click opens the ask window on that conversation.
 */
export type DotActivity = { threadId: string; title: string; waiting: boolean };

const PREFIX = "dot-";
/** A review asked for longer ago than this is no longer news for the bar. */
const WAITING_SHOWN_MS = 30 * 60_000;

/** The conversation behind one of the webhook's tasks, or null when the task is not a Dot's. */
export function dotThread(pluginId: string | null | undefined, sessionId: string): string | null {
  const id = sessionId.startsWith(`${VOICE_PLUGIN}/`) ? sessionId.slice(VOICE_PLUGIN.length + 1) : sessionId;
  return pluginId === VOICE_PLUGIN && id.startsWith(PREFIX) && id.length > PREFIX.length ? id.slice(PREFIX.length) : null;
}

/** The Dot to show: the latest one working, else the latest one waiting for a review. */
export function dotsActivity(snapshot: PluginsSnapshot, now: number): DotActivity | null {
  const live = snapshot.live[VOICE_PLUGIN];
  if (!live || live.status !== "running" || !snapshot.registry.installed[VOICE_PLUGIN]?.enabled) return null;
  const dots = live.sessions.filter((session) => dotThread(VOICE_PLUGIN, session.id) !== null).sort((a, b) => b.updatedAt - a.updatedAt);
  const shown = dots.find((session) => session.status === "running")
    ?? dots.find((session) => session.status === "waiting" && now - session.updatedAt <= WAITING_SHOWN_MS);
  return shown ? { threadId: shown.id.slice(PREFIX.length), title: shown.title, waiting: shown.status === "waiting" } : null;
}
