import { useEffect, useLayoutEffect, useState, type CSSProperties } from "react";
import { useTranslation } from "../../i18n";
import { MessageSourceIcon } from "../../features/messages/MessageSourceIcon";
import { noticeText, type MessagePreview } from "../../features/messages/messagePreview";
import { NoticeTile } from "../../features/notification-capture/NoticeTile";
import { noticeAppNamed } from "../../features/notification-capture/noticeApps";
import "./SideNotice.css";

/** How long the card takes to slide back behind the island before it is gone. */
const LEAVE_MS = 320;

/**
 * Vibe Island fork, an experiment: a message preview as a light card that slides out of the
 * collapsed island's right side, like a phone's banner, instead of growing the black island.
 * It only shows: the stage window lets clicks through beside the island (passthrough.rs).
 */
export function SideNotice({ preview }: { preview: MessagePreview | null }) {
  const t = useTranslation();
  const [shown, setShown] = useState<MessagePreview | null>(preview);
  const [leaving, setLeaving] = useState(false);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);

  // Keep the last preview on screen while it slides back.
  useEffect(() => {
    if (preview) {
      setShown(preview);
      setLeaving(false);
      return;
    }
    setLeaving(true);
    const timer = window.setTimeout(() => setShown(null), LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [preview]);

  // Beside the island's right edge, wherever its width has settled.
  useLayoutEffect(() => {
    if (!shown) return;
    const island = document.querySelector<HTMLElement>(".island");
    const stage = island?.closest<HTMLElement>(".stage");
    if (!island || !stage) return;
    const measure = () => {
      const box = island.getBoundingClientRect();
      const origin = stage.getBoundingClientRect();
      setPlace({ left: box.right - origin.left, top: box.top - origin.top });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(island);
    return () => observer.disconnect();
  }, [shown]);

  if (!shown || !place) return null;
  const { sender, body } = noticeText(shown, t.messages);
  const app = noticeAppNamed(sender);
  return (
    <aside
      className={`side-notice${leaving ? " side-notice--leaving" : ""}`}
      style={{ "--side-notice-left": `${place.left}px`, "--side-notice-top": `${place.top}px` } as CSSProperties}
      role="status"
      aria-live="polite"
      key={shown.receivedAt}
    >
      {app || shown.captureId ? <NoticeTile app={app} /> : (
        <span className="side-notice__icon" aria-hidden="true"><MessageSourceIcon source={shown.source} size={22} /></span>
      )}
      <span className="side-notice__text">
        <span className="side-notice__head">
          <strong className="side-notice__sender">{sender}</strong>
          <span className="side-notice__time">{t.messages.now}</span>
        </span>
        <span className="side-notice__body">{body}</span>
      </span>
    </aside>
  );
}
