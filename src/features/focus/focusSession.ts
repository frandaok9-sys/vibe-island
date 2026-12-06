import type { PluginsSnapshot } from "../plugins";
import { VOICE_PLUGIN } from "../voice/voicePhase.ts";

/**
 * Vibe Island fork: the owner's focus session in Dots (OpenDots, tools/dots). Dots reports it
 * through the webhook plugin as a reserved task, "dots-foco", running with the intention as its
 * title and "fin=<ms>;total=<ms>;tipo=foco|descanso" as its detail, waiting with ";pausa=<ms left>"
 * while it is paused, and completed when the round ends. Like Jarvis' phase it is a signal, not a session: the agent list leaves it out
 * (pluginSessions.ts) and the collapsed bar counts it down (CollapsedFocus.tsx).
 */
/** `pausedMs` is what is left of a paused round; null while it runs. */
export type FocusSession = { title: string; endsAt: number; totalMs: number; kind: "focus" | "break"; action: string | null; pausedMs: number | null };

export const FOCUS_SESSION = "dots-foco";

export function isFocusSession(pluginId: string, sessionId: string) {
  return pluginId === VOICE_PLUGIN && sessionId === FOCUS_SESSION;
}

function detail(cwd: string | null) {
  const fields = new Map((cwd ?? "").split(";").map((part) => {
    const at = part.indexOf("=");
    return [part.slice(0, at).trim(), part.slice(at + 1).trim()] as const;
  }));
  return { endsAt: Number(fields.get("fin")), totalMs: Number(fields.get("total")), pausedMs: Number(fields.get("pausa") ?? NaN), kind: fields.get("tipo") === "descanso" ? "break" as const : "focus" as const };
}

/** The round being counted down, or null when there is none, it is over or the plugin is off. */
export function focusSession(snapshot: PluginsSnapshot, now: number): FocusSession | null {
  const live = snapshot.live[VOICE_PLUGIN];
  if (!live || live.status !== "running" || !snapshot.registry.installed[VOICE_PLUGIN]?.enabled) return null;
  const session = live.sessions.find((s) => s.id === FOCUS_SESSION);
  if (!session || session.status === "completed") return null;
  const { endsAt, totalMs, kind, pausedMs } = detail(session.cwd);
  if (session.status === "waiting") {
    if (!Number.isFinite(pausedMs) || pausedMs <= 0) return null;
    return { title: session.title, endsAt: now + pausedMs, totalMs: Number.isFinite(totalMs) && totalMs > 0 ? totalMs : pausedMs, kind, action: session.action, pausedMs };
  }
  if (!Number.isFinite(endsAt) || endsAt <= now) return null;
  return { title: session.title, endsAt, totalMs: Number.isFinite(totalMs) && totalMs > 0 ? totalMs : endsAt - now, kind, action: session.action, pausedMs: null };
}
