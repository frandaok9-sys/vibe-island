import { useEffect, useState } from "react";
import { CheckCheck, Reply, X } from "lucide-react";
import { useTranslation } from "../../i18n";
import { readJson, writeString } from "../../lib/storage";
import { openDotsAsk } from "../focus/api";
import { usePluginNotifications } from "../messages/pluginNotifications";
import { getNotificationHistory, clearNotificationHistory, removeCaptured, listenCaptureChanged, type Captured } from "./api";
import { NoticeTile } from "./NoticeTile";
import { noticeAppNamed } from "./noticeApps";
import { keepDismissed, noticeRows, pluginNoticeKey, type NoticeRow } from "./pluginNotices";
import "./NotificationHistoryPanel.css";

/** Plugin notices dismissed here; plugins keep their own, so the page only hides them. */
const DISMISSED_KEY = "vibe-island-dismissed-plugin-notices";
function readDismissed() {
  const stored = readJson(DISMISSED_KEY);
  return new Set(Array.isArray(stored) ? stored.filter((key): key is string => typeof key === "string") : []);
}

/**
 * The island's notices page: every captured notification, persisted, newest first. Vibe Island
 * fork: each row is named after its app or site (WhatsApp, Mercado Libre…) with its tile, as a
 * phone's notification list, and an empty page says where notices come from. The plugins' notices
 * (sales and Jarvis through the webhook) join the list too; they also stay on the messages page.
 */
export function NotificationHistoryPanel() {
  const t = useTranslation();
  const [items, setItems] = useState<Captured[]>([]);
  const plugins = usePluginNotifications();
  const [dismissed, setDismissed] = useState(readDismissed);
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
  const dismiss = (keys: string[]) => {
    const kept = keepDismissed(dismissed, plugins, keys);
    writeString(DISMISSED_KEY, JSON.stringify(kept));
    setDismissed(new Set(kept));
  };
  const remove = (row: NoticeRow) => {
    if (row.captureId) void removeCaptured(row.captureId).then(load).catch(() => {});
    else dismiss([row.key]);
  };
  const clearAll = () => {
    dismiss(plugins.map(pluginNoticeKey));
    if (items.length > 0) void clearNotificationHistory().then(load).catch(() => {});
  };
  const rows = noticeRows(items, plugins, dismissed);
  const text = t.settings.messageSources;
  return (
    <div className="nh-panel">
      <div className="nh-panel__head">
        <span className="nh-panel__title">{t.island.pageNames.history}</span>
        <button className="icon-button" type="button" aria-label={t.messages.clearAll} title={t.messages.clearAll}
          disabled={rows.length === 0} onClick={clearAll}>
          <CheckCheck size={16} strokeWidth={1.5} absoluteStrokeWidth />
        </button>
      </div>
      {rows.length === 0 ? (
        <div className="nh-panel__empty">
          <strong>{text.historyEmpty}</strong>
          <span>{text.historyHint}</span>
        </div>
      ) : (
        <div className="nh-panel__list" role="list">
          {rows.map((row) => (
            <div className="nh-row" key={row.key} role="listitem">
              <NoticeTile app={noticeAppNamed(row.title)} size={28} />
              <div className="nh-row__text">
                <span className="nh-row__head">
                  <span className="nh-row__title">{row.title}</span>
                  <span className="nh-row__meta">{new Date(row.receivedAt).toLocaleTimeString(t.localeTag, { hour: "2-digit", minute: "2-digit" })}</span>
                </span>
                {row.body && <span className="nh-row__body">{row.body}</span>}
              </div>
              {row.reply !== undefined && (
                <button className="icon-button nh-row__remove" type="button" aria-label={t.island.dotReply} title={t.island.dotReply}
                  onClick={() => { void openDotsAsk({ seguir: row.reply }).catch(() => {}); }}>
                  <Reply size={14} strokeWidth={1.5} absoluteStrokeWidth />
                </button>
              )}
              <button className="icon-button nh-row__remove" type="button" aria-label={`${text.captureRemove}: ${row.title}`}
                onClick={() => remove(row)}>
                <X size={14} strokeWidth={1.5} absoluteStrokeWidth />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
