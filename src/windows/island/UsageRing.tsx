import { createContext, useContext, type ReactNode } from "react";
import type { AgentUsage } from "../../features/agent-status/api";
import { isStale, percentLeft, usageLevel, windowLabel } from "../../features/agent-status/usage";
import { useTranslation } from "../../i18n";
import "./UsageRing.css";

/**
 * Vibe Island fork: Claude's usage, for the ring around the collapsed island's status light.
 * IslandApp provides it, so the shell between the two does not carry it; null draws no ring.
 */
export const UsageRingContext = createContext<AgentUsage | null>(null);

const RADIUS = 7.4;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** The window the ring follows: the 5-hour one while it is current, else the weekly one. */
export function ringWindow(usage: AgentUsage | null) {
  return usage?.fiveHour ?? usage?.sevenDay ?? null;
}

/** A thin ring around the status light, filled clockwise from the top as the window is used up. */
export function UsageRing({ children }: { children: ReactNode }) {
  const text = useTranslation().agent.usage;
  const usage = useContext(UsageRingContext);
  const current = ringWindow(usage);
  if (!usage || !current) return <>{children}</>;
  const used = Math.min(100, Math.max(0, current.used));
  // The number on hover ("Claude · 5h 82% restante (18% usado)"); dim when the sample is old.
  const title = `Claude · ${text.left(windowLabel(usage, current, text), percentLeft(current), Math.round(used))}`;
  const stale = isStale(usage, Date.now());
  return (
    <span className={`usage-ring usage-ring--${usageLevel(used)}${stale ? " usage-ring--stale" : ""}`} data-used={Math.round(used)} title={title}>
      <svg viewBox="0 0 18 18" aria-hidden="true" focusable="false">
        <circle className="usage-ring__track" cx="9" cy="9" r={RADIUS} />
        {used >= 1 && (
          <circle className="usage-ring__fill" cx="9" cy="9" r={RADIUS}
            strokeDasharray={CIRCUMFERENCE} strokeDashoffset={CIRCUMFERENCE * (1 - used / 100)} />
        )}
      </svg>
      {children}
    </span>
  );
}
