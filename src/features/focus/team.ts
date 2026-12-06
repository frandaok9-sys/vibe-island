import type { AgentProvider, AgentSessionSummary } from "../agent-status/api";
import type { PluginsSnapshot } from "../plugins";
import { VOICE_PLUGIN } from "../voice/voicePhase.ts";

/**
 * Vibe Island fork: the team strip on the Agent page (TeamStrip.tsx). Every connected AI tool and
 * every Dot gets a face in its own colour that says what it is doing: working, waiting for the
 * owner, just done, or free; a click goes to that one alone. Dots (OpenDots, tools/dots) reports
 * who the Dots are through the webhook plugin as the reserved task "dots-equipo" (names in `cwd`,
 * `|` between them, in workspace order); the strip shows once that list has arrived.
 */
export const TEAM_SESSION = "dots-equipo";

export type TeamState = "idle" | "working" | "waiting" | "done";
export type TeamMember = {
  key: string;
  kind: "ai" | "dot";
  name: string;
  colour: string;
  state: TeamState;
  /** What a click opens: an AI's session key or a Dot's conversation; null asks the Dot something new. */
  target: string | null;
};

/** One colour per Dot by position; OpenDots' ask window uses the same list (its ask/commands.ts). */
export const TEAM_COLOURS = ["#7cb8ff", "#7fe3c4", "#ffb072", "#b9a2ff", "#ff8fb1", "#ffd66b", "#8fe388", "#6fd6ff"];
/** Each AI tool's own colour (Anthropic's clay first); grey for one not listed. */
const AI_COLOURS: Partial<Record<AgentProvider, string>> = {
  claudeCode: "#D97757", codex: "#3fc6b0", cursor: "#c9c7c0", antigravity: "#6dc487", hermes: "#b9a6ff",
  kimiCode: "#9aa0a6", zcode: "#7c8592", codebuddy: "#6c4dff", dsh: "#4d6bfe", workbuddy: "#4f8cff", relay: "#82b7b4",
};
const DOT_TASK = "dot-";
/** A review asked for longer ago than this is no longer news. */
const WAITING_SHOWN_MS = 30 * 60_000;
/** How long a Dot keeps its "done" face after it finishes. */
const DONE_SHOWN_MS = 10 * 60_000;

export function isTeamSession(pluginId: string, sessionId: string) {
  return pluginId === VOICE_PLUGIN && sessionId === TEAM_SESSION;
}

function webhookSessions(snapshot: PluginsSnapshot) {
  const live = snapshot.live[VOICE_PLUGIN];
  return live && live.status === "running" && snapshot.registry.installed[VOICE_PLUGIN]?.enabled ? live.sessions : [];
}

/** The Dots' names in workspace order; empty until Dots has reported them. */
export function dotsRoster(snapshot: PluginsSnapshot): string[] {
  const detail = webhookSessions(snapshot).find((session) => session.id === TEAM_SESSION)?.cwd ?? "";
  return detail.split("|").map((name) => name.trim()).filter(Boolean);
}

/** The colour of the Dot a task's title ("<Dot>: <request>") belongs to; null when it is not on the list. */
export function dotColour(roster: readonly string[], title: string): string | null {
  const at = roster.findIndex((name) => title.startsWith(`${name}:`));
  return at < 0 ? null : TEAM_COLOURS[at % TEAM_COLOURS.length];
}

/** Same key as agent-status/unseen.ts sessionKey. */
const keyOf = (session: AgentSessionSummary) => `${session.provider}:${session.sessionId}`;

function aiState(sessions: AgentSessionSummary[], unseen: ReadonlySet<string>): Pick<TeamMember, "state" | "target"> {
  const newest = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt);
  const waiting = newest.find((session) => session.phase === "waiting" || (session.phase === "failed" && unseen.has(keyOf(session))));
  if (waiting) return { state: "waiting", target: keyOf(waiting) };
  const running = newest.find((session) => session.phase === "running");
  if (running) return { state: "working", target: keyOf(running) };
  const done = newest.find((session) => session.phase === "completed" && unseen.has(keyOf(session)));
  if (done) return { state: "done", target: keyOf(done) };
  return { state: "idle", target: newest[0] ? keyOf(newest[0]) : null };
}

/**
 * The team: Claude Code and any other AI tool with a listed session, then the Dots. `sessions` are
 * the Agent page's (plugin rows are left out: a Dot's turn belongs to its Dot), `unseen` the keys
 * of finished sessions not looked at yet. Empty until Dots has reported its list.
 */
export function teamMembers(
  snapshot: PluginsSnapshot,
  sessions: readonly AgentSessionSummary[],
  unseen: ReadonlySet<string>,
  now: number,
  aiName: (provider: AgentProvider) => string,
): TeamMember[] {
  const roster = dotsRoster(snapshot);
  if (roster.length === 0) return [];
  const providers = (["claudeCode", ...sessions.map((session) => session.provider)] as AgentProvider[])
    .filter((provider, index, all) => provider !== "plugin" && all.indexOf(provider) === index);
  const ais = providers.map((provider): TeamMember => ({
    key: `ai:${provider}`, kind: "ai", name: aiName(provider), colour: AI_COLOURS[provider] ?? "#9aa0a6",
    ...aiState(sessions.filter((session) => session.provider === provider), unseen),
  }));
  const turns = webhookSessions(snapshot).filter((session) => session.id.startsWith(DOT_TASK)).sort((a, b) => b.updatedAt - a.updatedAt);
  const dots = roster.map((name, index): TeamMember => {
    const turn = turns.find((session) => session.title.startsWith(`${name}:`));
    const age = turn ? now - turn.updatedAt : Infinity;
    const state: TeamState = !turn ? "idle"
      : turn.status === "running" ? "working"
      : turn.status === "waiting" && age <= WAITING_SHOWN_MS ? "waiting"
      : turn.status === "completed" && age <= DONE_SHOWN_MS ? "done" : "idle";
    return {
      key: `dot:${name}`, kind: "dot", name, colour: TEAM_COLOURS[index % TEAM_COLOURS.length], state,
      target: turn && state !== "idle" ? turn.id.slice(DOT_TASK.length) : null,
    };
  });
  return [...ais, ...dots];
}
