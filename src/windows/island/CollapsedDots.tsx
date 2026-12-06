import { openDotsAsk } from "../../features/focus/api";
import { dotsActivity } from "../../features/focus/dotsActivity";
import { dotColour, dotsRoster } from "../../features/focus/team";
import { usePlugins } from "../../features/plugins";
import type { CSSProperties } from "react";
import { useTranslation } from "../../i18n";
import { CollapsedFocus } from "./CollapsedFocus";
import { CollapsedPresence } from "./CollapsedPresence";
import "./CollapsedFocus.css";

/**
 * Vibe Island fork: a Dot at work in the collapsed bar (dotsActivity.ts). Three beads move while
 * it writes and one stands lit when it waits for a review; a click opens the ask window on that
 * conversation, to read the answer or follow it. The beads take that Dot's colour (team.ts).
 */
export function CollapsedDots({ animate, hidden }: { animate: boolean; hidden: boolean }) {
  const t = useTranslation();
  const snapshot = usePlugins();
  const activity = hidden ? null : dotsActivity(snapshot, Date.now());
  return (
    <CollapsedPresence className="island__status-slot" animate={animate}>
      {activity && (
        <button className={`island-dot${activity.waiting ? " island-dot--waiting" : ""}`} type="button" title={activity.title}
          aria-label={t.island.dotWorking(activity.title, activity.waiting)}
          style={{ "--dot-colour": dotColour(dotsRoster(snapshot), activity.title) ?? undefined } as CSSProperties}
          onClick={(event) => {
            event.stopPropagation();
            void openDotsAsk({ hilo: activity.threadId }).catch(() => undefined);
          }}>
          <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
        </button>
      )}
    </CollapsedPresence>
  );
}

/** What Dots puts in the collapsed bar: the focus round, then the Dot at work. */
export function CollapsedDotsSlots({ animate, active, hidden }: { animate: boolean; active: boolean; hidden: boolean }) {
  return (
    <>
      <CollapsedFocus animate={animate} active={active} hidden={hidden} />
      <CollapsedDots animate={animate} hidden={hidden} />
    </>
  );
}
