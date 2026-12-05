import { useEffect, useState } from "react";
import { CheckCheck, X } from "lucide-react";
import { useTranslation } from "../../i18n";
import { getNotificationHistory, clearNotificationHistory, removeCaptured, listenCaptureChanged, type Captured } from "./api";
import { capturedNotice } from "./capturedNotice";
import { NoticeTile } from "./NoticeTile";
import { noticeAppNamed } from "./noticeApps";
import "./NotificationHistoryPanel.css";

/**
 * The island's notices page: every captured notification, persisted, newest first. Vibe Island
 * fork: each row is named after its app or site (WhatsApp, Mercado Libre…) with its tile, as a
 * phone's notification list, and an empty page says where notices come from.
 */
export function NotificationHistoryPanel() {
  const t = useTranslation();
  const [items, setItems] = useState<Captured[]>([]);
  const load = () => { void getNotificationHistory().then(setItems).catch(() => {}); };
  useEffect(() => {
    load();
    let off: (() => void) | undefined;
    let cancelled = false;
    void listenCaptureChanged(load).then((unlisten) => {
      if (cancelled) unlisten();
      else off = unlisten;
    }).catch(() => {});
    return () => { cancelled = true; off?.(); };
  }, []);
  const text = t.settings.messageSources;
  return (
    <div className="nh-panel">
      <div className="nh-panel__head">
        <span className="nh-panel__title">{t.island.pageNames.history}</span>
        <button className="icon-button" type="button" aria-label={t.messages.clearAll} title={t.messages.clearAll}
          disabled={items.length === 0} onClick={() => void clearNotificationHistory().then(load).catch(() => {})}>
          <CheckCheck size={16} strokeWidth={1.5} absoluteStrokeWidth />
        </button>
      </div>
      {items.length === 0 ? (
        <div className="nh-panel__empty">
          <strong>{text.historyEmpty}</strong>
          <span>{text.historyHint}</span>
        </div>
      ) : (
        <div className="nh-panel__list" role="list">
          {items.map((item) => {
            const notice = capturedNotice(item);
            return (
              <div className="nh-row" key={item.id} role="listitem">
                <NoticeTile app={noticeAppNamed(notice.title)} size={28} />
                <div className="nh-row__text">
                  <span className="nh-row__head">
                    <span className="nh-row__title">{notice.title}</span>
                    <span className="nh-row__meta">{new Date(item.createdAt).toLocaleTimeString(t.localeTag, { hour: "2-digit", minute: "2-digit" })}</span>
                  </span>
                  {notice.body && <span className="nh-row__body">{notice.body}</span>}
                </div>
                <button className="icon-button nh-row__remove" type="button" aria-label={`${text.captureRemove}: ${notice.title}`}
                  onClick={() => void removeCaptured(item.id).then(load).catch(() => {})}>
                  <X size={14} strokeWidth={1.5} absoluteStrokeWidth />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
