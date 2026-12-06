import { useEffect, useState } from "react";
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
 * is its own status slot, so the automatic width measures it like the others; a click opens Dots.
 */
export function CollapsedFocus({ animate, active, hidden }: { animate: boolean; active: boolean; hidden: boolean }) {
  const t = useTranslation();
  const snapshot = usePlugins();
  const [, setEnded] = useState(0);
  const focus = hidden ? null : focusSession(snapshot, Date.now());
  const endsAt = focus?.endsAt ?? null;
  // Look again when the round ends, in case Dots is not there to say so.
  useEffect(() => {
    if (endsAt === null) return;
    const timer = window.setTimeout(() => setEnded((count) => count + 1), Math.max(0, endsAt - Date.now()) + 50);
    return () => window.clearTimeout(timer);
  }, [endsAt]);
  return (
    <CollapsedPresence className="island__status-slot" animate={animate}>
      {focus && (
        <button className={`island-focus island-focus--${focus.kind}`} type="button" title={focus.title}
          aria-label={t.island.focusTimer(focus.title, focus.kind === "break")}
          onClick={(event) => {
            event.stopPropagation();
            if (focus.action) void runPluginAction(VOICE_PLUGIN, focus.action).catch(() => undefined);
          }}>
          <span className="island-focus__mark" aria-hidden="true" />
          <Remaining endsAt={focus.endsAt} active={active} />
        </button>
      )}
    </CollapsedPresence>
  );
}
