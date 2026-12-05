import type { PluginsSnapshot } from "../plugins";

/**
 * Vibe Island fork: what Jarvis (tools/jarvis) is doing, so the island can light its rim. Jarvis
 * reports it through the webhook plugin as a reserved task, "jarvis-voz", running with the phase as
 * its title ("escuchando", "pensando", "hablando") and completed at rest. That task is a signal,
 * not a session: the agent list leaves it out (pluginSessions.ts).
 */
export type VoicePhase = "listening" | "thinking" | "speaking";

export const VOICE_PLUGIN = "island-webhook";
export const VOICE_SESSION = "jarvis-voz";
/** Longer than any phase lasts (Jarvis gives Claude 180 s), so a Jarvis that died does not glow on. */
export const VOICE_STALE_MS = 4 * 60_000;

const PHASES: Readonly<Record<string, VoicePhase>> = { escuchando: "listening", pensando: "thinking", hablando: "speaking" };

export function isVoiceSession(pluginId: string, sessionId: string) {
  return pluginId === VOICE_PLUGIN && sessionId === VOICE_SESSION;
}

/** The phase and when it was reported, or null when Jarvis is at rest, gone quiet or not loaded. */
export function voicePhase(snapshot: PluginsSnapshot, now: number): { phase: VoicePhase; since: number } | null {
  const live = snapshot.live[VOICE_PLUGIN];
  if (!live || live.status !== "running" || !snapshot.registry.installed[VOICE_PLUGIN]?.enabled) return null;
  const session = live.sessions.find((s) => s.id === VOICE_SESSION);
  const phase = session?.status === "running" ? PHASES[session.title.trim().toLowerCase()] : undefined;
  if (!session || !phase || now - session.updatedAt > VOICE_STALE_MS) return null;
  return { phase, since: session.updatedAt };
}
