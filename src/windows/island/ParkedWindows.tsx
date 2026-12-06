import { useState } from "react";
import { useTranslation } from "../../i18n";
import { NoticeTile } from "../../features/notification-capture/NoticeTile";
import { NOTICE_APPS } from "../../features/notification-capture/noticeApps";
import { getParkedWindows, listenParkedWindows, restoreParkedWindow, type ParkedWindow } from "./api";
import { CollapsedPresence } from "./CollapsedPresence";
import { useEventListen } from "./useEventListen";
import "./ParkedWindows.css";

function logError(error: unknown) {
  console.error("[parked-windows]", error);
}

/** A window without an icon (a Store app's frame): its app's letter tile, or its first letter. */
function LetterTile({ item }: { item: ParkedWindow }) {
  const name = item.app.toLowerCase();
  const known = NOTICE_APPS.find((app) => app.name.toLowerCase() === name || app.words.some((word) => name.includes(word)));
  if (known) return <NoticeTile app={known} size={18} />;
  return <span className="parked-windows__letter" aria-hidden="true">{[...item.app.trim()][0]?.toUpperCase() ?? "·"}</span>;
}

/**
 * Vibe Island fork: the windows put away in the island (WindowPocket.tsx), as their apps' icons in
 * the collapsed bar; each rises into it from the pocket. A click brings one back where it was.
 */
export function ParkedWindows({ animate }: { animate: boolean }) {
  const t = useTranslation();
  const [windows, setWindows] = useState<ParkedWindow[]>([]);
  useEventListen(() => {
    // Anything but a list (an older backend, a page with mocked commands) means none put away.
    const show = (list: ParkedWindow[] | null | undefined) => setWindows(Array.isArray(list) ? list : []);
    void getParkedWindows().then(show).catch(logError);
    return listenParkedWindows(show);
  }, "parked-windows");

  return (
    <CollapsedPresence className="island__status-slot" animate={animate}>
      {windows.length > 0 && (
        <span className="parked-windows">
          {windows.map((item) => (
            <button
              key={item.id}
              className="parked-windows__app"
              type="button"
              title={item.title}
              aria-label={t.island.bringBackWindow(item.title)}
              onClick={(event) => {
                event.stopPropagation();
                void restoreParkedWindow(item.id).catch(logError);
              }}
            >
              {item.icon ? <img src={item.icon} alt="" draggable={false} /> : <LetterTile item={item} />}
            </button>
          ))}
        </span>
      )}
    </CollapsedPresence>
  );
}
