import { useMemo } from "react";
import { getAgentPhaseLabel, getAgentStatusLabel, getAgentVisualState, withoutHiddenProviders, type AgentVisualState } from "../../features/agent-status/status";
import { isSessionWaiting } from "../../features/agent-status/sessionList";
import { sessionKey } from "../../features/agent-status/unseen";
import type { AgentSessionSummary, AgentStatusSnapshot } from "../../features/agent-status/api";
import type { IslandSettings } from "../../features/appearance/types";
import type { useTranslation } from "../../i18n";

const NONE: ReadonlySet<string> = new Set();

/**
 * The collapsed island's agent light: its colour state and what it reads out. Vibe Island fork:
 * a finished turn the user has not looked at yet (`unseen`, as the Agent page marks it) keeps the
 * light "replied" until they bring its window forward or open it there.
 */
export function useAgentIndicator(
  agentStatus: AgentStatusSnapshot,
  settings: IslandSettings,
  activeAgentSessionCount: number,
  agentSessions: AgentSessionSummary[],
  t: ReturnType<typeof useTranslation>,
  unseen: ReadonlySet<string> = NONE,
) {
  // Agents switched off in Settings → AI Agent neither light the island nor name it.
  const shownAgentStatus = useMemo(
    () => withoutHiddenProviders(agentStatus, { claudeCode: settings.agentShowClaudeCode, codex: settings.agentShowCodex }),
    [agentStatus, settings.agentShowClaudeCode, settings.agentShowCodex],
  );
  const hasWaitingSession = agentSessions.some(isSessionWaiting);
  const state = settings.agentStatusEnabled ? getAgentVisualState(shownAgentStatus, activeAgentSessionCount, hasWaitingSession) : "idle";
  const replied = state === "idle" && unseen.size > 0
    && agentSessions.some((session) => session.phase === "completed" && unseen.has(sessionKey(session)));
  const agentVisualState: AgentVisualState = replied ? "replied" : state;
  const agentStatusLabel = agentVisualState === "waiting" || replied
    ? getAgentPhaseLabel(replied ? "completed" : "waiting", t)
    : getAgentStatusLabel(shownAgentStatus, t, activeAgentSessionCount);
  return { agentVisualState, agentStatusLabel };
}
