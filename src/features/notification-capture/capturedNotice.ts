import type { MessagePreview } from "../messages/messagePreview";
import type { Captured } from "./api";
import { noticeAppFor } from "./noticeApps.ts";

/** A line that is only a web address, as browsers add under a site's notice. */
const ADDRESS_LINE = /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i;

/** Apps whose id says little about them. */
const APP_NAMES: Readonly<Record<string, string>> = {
  "microsoft.yourphone_8wekyb3d8bbwe!app": "Phone Link",
  msedge: "Edge",
};

function appName(appId: string) {
  const known = APP_NAMES[appId.toLowerCase()];
  if (known) return known;
  const parts = appId.split(/[\/!]/).filter(Boolean);
  const base = parts[parts.length - 1] ?? appId;
  return base.replace(/\.exe$/i, "").replace(/_[a-z0-9]{13}$/i, "");
}

/**
 * A captured notification as an island preview: the app or site it comes from as the sender
 * (WhatsApp, Mercado Libre…, noticeApps.ts; else the app's own name), then its title and text,
 * without the address line a browser adds. Shown with the plugin source's look.
 */
export function capturedNotice(item: Captured): MessagePreview {
  const title = noticeAppFor(item.appId, `${item.title}\n${item.body}`)?.name ?? appName(item.appId);
  const lines = item.body.split("\n").map((line) => line.trim()).filter((line) => line && !ADDRESS_LINE.test(line));
  const body = [item.title.trim(), ...lines].filter((line) => line && line !== title).join(" · ");
  return { source: "plugin", title, body, receivedAt: item.createdAt, captureId: item.id };
}
