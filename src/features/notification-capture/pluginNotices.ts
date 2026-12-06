import type { Captured } from "./api";
import { capturedNotice } from "./capturedNotice.ts";
import { noticeAppNamed } from "./noticeApps.ts";

/** A plugin's notice as the plugin host keeps it, with the plugin it came from. */
export type PluginNotice = { pluginId: string; id: string; appName: string; title: string; body: string; receivedAt: number };

/** One row of the island's notices page; a captured notification keeps its id to be removed by it. */
/** `reply` is set on a Dots notice: what it said, for the ask window to find its conversation. */
export type NoticeRow = { key: string; title: string; body: string; receivedAt: number; captureId?: string; reply?: string };

/**
 * Vibe Island fork: a plugin's notice named the way the notices page names a captured one. When its
 * app has a tile (Mercado Libre, Tienda Nube, Jarvis…), the app is the sender and the plugin's own
 * title leads the text, so a sale pushed by the webhook or a Jarvis answer reads like any other
 * notice; any other plugin's notice keeps the title it gave.
 */
export function pluginNoticeText(notice: Pick<PluginNotice, "appName" | "title" | "body">): { title: string; body: string } {
  const app = noticeAppNamed(notice.appName.trim());
  if (!app) return { title: notice.title || notice.appName, body: notice.body };
  const lead = notice.title.trim();
  return { title: app.name, body: [lead === app.name ? "" : lead, notice.body.trim()].filter(Boolean).join(" · ") };
}

/** A notice a Dot sent (tools/dots): it can be answered in the ask window. */
export function isDotsNotice(notice: Pick<PluginNotice, "appName">) {
  return notice.appName.trim().toLowerCase() === "dots";
}

/** Unique per notice even if a restarted plugin counts its ids again. */
export function pluginNoticeKey(notice: Pick<PluginNotice, "pluginId" | "id" | "receivedAt">) {
  return `plugin:${notice.pluginId}/${notice.id}@${notice.receivedAt}`;
}

/** The notices page: captured notifications and the plugins' notices not dismissed, newest first. */
export function noticeRows(captured: readonly Captured[], plugins: readonly PluginNotice[], dismissed: ReadonlySet<string>): NoticeRow[] {
  const rows: NoticeRow[] = captured.map((item) => {
    const { title, body } = capturedNotice(item);
    return { key: item.id, title, body, receivedAt: item.createdAt, captureId: item.id };
  });
  for (const notice of plugins) {
    const key = pluginNoticeKey(notice);
    if (!dismissed.has(key)) rows.push({ key, ...pluginNoticeText(notice), receivedAt: notice.receivedAt, ...(isDotsNotice(notice) ? { reply: notice.title } : {}) });
  }
  return rows.sort((a, b) => b.receivedAt - a.receivedAt);
}

/**
 * The dismissed plugin notices to remember after dismissing `added`: only those a plugin still
 * holds, since plugins drop old notices themselves (the webhook keeps its last 50).
 */
export function keepDismissed(dismissed: ReadonlySet<string>, plugins: readonly PluginNotice[], added: readonly string[]): string[] {
  const held = new Set(plugins.map(pluginNoticeKey));
  return [...new Set([...dismissed, ...added])].filter((key) => held.has(key));
}
