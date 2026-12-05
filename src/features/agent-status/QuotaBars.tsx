import type { CSSProperties } from "react";
import { IslandHoverCard } from "../../components/IslandHoverCard";
import type { AgentProvider } from "./api";
import { usageLevel } from "./usage";
import "./QuotaBars.css";

export type QuotaBar = {
  /** "5h", "7d": the window's short name. */
  label: string;
  /** Percent used; null when the window is not known (stale or never read). */
  used: number | null;
};

/**
 * Vibe Island fork: an agent's usage as words and two short bars ("Claude  5h ▰▱ 27%  7d ▰▰ 62%"),
 * in place of the logo between two arcs, which read as an icon rather than as numbers. The bars
 * fill as the window is used up. Hovering or focusing it shows each window's reset time.
 */
export function QuotaBars({ provider, name, bars, stale = false, label, hints }: {
  provider: AgentProvider;
  name: string;
  bars: readonly QuotaBar[];
  stale?: boolean;
  label: string;
  hints: readonly string[];
}) {
  return (
    <span
      className={`agent-quota__agent agent-quota__agent--${provider} agent-quota__agent--bars${stale ? " agent-quota__agent--stale" : ""}`}
      role="group"
      aria-label={label}
    >
      <span className="quota-bars__name" aria-hidden="true">{name}</span>
      {bars.map((bar) => <Bar key={bar.label} bar={bar} />)}
      <IslandHoverCard lines={hints.map((text) => ({ text }))} compact delayMs={0}
        alignTo=".agent-quota__agent--bars" anchorClassName="quota-bars__hover">
        <button type="button" className="quota-bars__target" aria-label={hints.join(", ")} />
      </IslandHoverCard>
    </span>
  );
}

function Bar({ bar }: { bar: QuotaBar }) {
  const used = bar.used === null ? null : Math.min(100, Math.max(0, bar.used));
  return (
    <span className={`quota-bars__window${used === null ? " quota-bars__window--unknown" : ` quota-bars__window--${usageLevel(used)}`}`} aria-hidden="true">
      <span className="quota-bars__label">{bar.label}</span>
      <span className="quota-bars__track">
        {used !== null && used > 0 && <span className="quota-bars__fill" style={{ "--quota-used": `${Math.max(used, 6)}%` } as CSSProperties} />}
      </span>
      <b className="quota-bars__value">{used === null ? "–" : `${Math.round(used)}%`}</b>
    </span>
  );
}
