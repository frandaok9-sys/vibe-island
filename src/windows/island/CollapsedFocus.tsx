import { useEffect, useState } from "react";
import { openDotsAsk } from "../../features/focus/api";
import { focusSession } from "../../features/focus/focusSession";
import { runPluginAction, usePlugins } from "../../features/plugins";
import { VOICE_PLUGIN } from "../../features/voice/voicePhase";
import { useTranslation } from "../../i18n";
import { useCountdown } from "../../lib/useCountdown";
import { formatCountdown } from "../../utils/countdown";
import { CollapsedPresence } from "./CollapsedPresence";
import "./CollapsedFocus.css";

function Remaining({ endsAt, active }: { endsAt: number; active: boolean }) {
  return <>{formatCountdown(useCountdown(endsAt, active), true)}</>;
}

/**
 * Vibe Island fork: the Dots focus round counted down in the collapsed bar (focusSession.ts). It
 * is its own status slot, so the automatic width measures it like the others. A paused round stays,
 * with its time standing still; a click opens the ask window, where the round is paused or finished.
 */
export function CollapsedFocus({ animate, active, hidden }: { animate: boolean; active: boolean; hidden: boolean }) {
  const t = useTranslation();
  const snapshot = usePlugins();
  const [, setEnded] = useState(0);
  const focus = hidden ? null : focusSession(snapshot, Date.now());
  const endsAt = focus?.endsAt ?? null;
  const paused = focus?.pausedMs != null;
  // Look again when the round ends, in case Dots is not there to say so.
  useEffect(() => {
    if (endsAt === null || paused) return;
    const timer = window.setTimeout(() => setEnded((count) => count + 1), Math.max(0, endsAt - Date.now()) + 50);
    return () => window.clearTimeout(timer);
  }, [endsAt, paused]);
  return (
    <CollapsedPresence className="island__status-slot" animate={animate}>
      {focus && (
        <button className={`island-focus island-focus--${focus.kind}${focus.pausedMs === null ? "" : " island-focus--paused"}`} type="button" title={focus.title}
          aria-label={focus.pausedMs === null ? t.island.focusTimer(focus.title, focus.kind === "break") : t.island.focusPaused(focus.title)}
          onClick={(event) => {
            event.stopPropagation();
            // An island started before Dots has no ask window: fall back to the browser.
            void openDotsAsk().catch(() => (focus.action ? runPluginAction(VOICE_PLUGIN, focus.action) : undefined)).catch(() => undefined);
          }}>
          <span className="island-focus__mark" aria-hidden="true" />
          {focus.pausedMs === null ? <Remaining endsAt={focus.endsAt} active={active} /> : formatCountdown(Math.ceil(focus.pausedMs / 1000), true)}
        </button>
      )}
    </CollapsedPresence>
  );
}
