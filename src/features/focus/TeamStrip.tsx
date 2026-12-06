import { useMemo, type CSSProperties } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "../../i18n";
import type { AgentSessionSummary } from "../agent-status/api";
import { AGENT_PROVIDER_LABELS } from "../agent-status/status";
import { usePlugins } from "../plugins";
import { teamMembers, type TeamMember } from "./team";
import "./TeamStrip.css";

/** The team for the Agent page, kept current from the plugins' snapshot and the listed sessions. */
export function useTeam(sessions: readonly AgentSessionSummary[], unseen: ReadonlySet<string>): TeamMember[] {
  const snapshot = usePlugins();
  return useMemo(() => teamMembers(snapshot, sessions, unseen, Date.now(), (provider) => AGENT_PROVIDER_LABELS[provider]), [snapshot, sessions, unseen]);
}

/**
 * Vibe Island fork: one face per AI tool and per Dot above the session list (team.ts). A free one
 * is just its face; one that works, waits for the owner or has just finished shows its name too,
 * and so does the one under the cursor. A click goes to that one alone.
 */
export function TeamStrip({ members, onOpen }: { members: readonly TeamMember[]; onOpen: (member: TeamMember) => void }) {
  const t = useTranslation();
  return (
    <div className="team-strip" role="group" aria-label={t.agent.sessions.team}>
      {members.map((member, index) => {
        const label = t.agent.sessions.teamMember(member.name, member.state);
        return (
          <button key={member.key} type="button" className={`team-chip team-chip--${member.state}`} data-kind={member.kind}
            style={{ "--chip": member.colour, "--chip-delay": `${(index % 5) * -1.3}s` } as CSSProperties}
            title={label} aria-label={label} onClick={() => onOpen(member)}>
            <span className="team-chip__face" aria-hidden="true"><i /><i /></span>
            <span className="team-chip__name">{member.name.split(" ")[0]}</span>
            {member.state === "waiting" && <span className="team-chip__badge" aria-hidden="true">!</span>}
            {member.state === "done" && <span className="team-chip__badge team-chip__badge--done" aria-hidden="true"><Check size={7} strokeWidth={4} /></span>}
          </button>
        );
      })}
    </div>
  );
}
