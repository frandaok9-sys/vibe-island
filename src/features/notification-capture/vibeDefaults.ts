import { isTauri } from "@tauri-apps/api/core";
import { readString, writeString } from "../../lib/storage.ts";
import { getCaptureConfig, listAppEntries, setCaptureConfig, type AppRule } from "./api.ts";
import { isCapturedApp, PHONE_LINK_ID, WHATSAPP_DESKTOP_ID } from "./noticeApps.ts";

/** v1 (2026-12-05) caught only shop notices; v2 catches every notice of the apps people use. */
export const VIBE_CAPTURE_KEY = "fly-island-vibe-capture-v2";

/** QQ's and WeChat's receive switches (qq-notifications/storage.ts, wechat/storage.ts). */
const CHINA_SOURCE_KEYS = ["fly-island-qq-notifications-enabled", "fly-island-wechat-reminders-enabled"];

/**
 * Vibe Island fork, once, from the main window: QQ and WeChat off (they are for China), and
 * notification capture on for the browsers, mail, chat apps and Phone Link this computer has seen
 * notify, plus Phone Link and WhatsApp for when they are set up. The island then shows WhatsApp,
 * Gmail, Mercado Libre, Tienda Nube and the phone's notices. Rules the user made are kept; the
 * shop-only filter v1 put on Chrome and Phone Link is lifted. Windows still asks for access.
 */
export async function captureNoticesOnce(): Promise<void> {
  if (readString(VIBE_CAPTURE_KEY) === "1") return;
  for (const key of CHINA_SOURCE_KEYS) writeString(key, "false");
  if (!isTauri()) {
    writeString(VIBE_CAPTURE_KEY, "1");
    return;
  }
  try {
    const [config, entries] = await Promise.all([getCaptureConfig(), listAppEntries()]);
    const wanted = [...new Set(["Chrome", PHONE_LINK_ID, WHATSAPP_DESKTOP_ID, ...entries.map(({ appId }) => appId).filter(isCapturedApp)])];
    const apps = config.apps.map((rule) => (rule.only?.length ? { ...rule, only: [] } : rule));
    const known = (appId: string) => apps.some((rule) => rule.appId.toLowerCase() === appId.toLowerCase());
    const added = wanted.filter((appId) => !known(appId)).map((appId): AppRule => ({ appId, capture: true, keywords: [] }));
    await setCaptureConfig({ ...config, enabled: true, apps: [...apps, ...added] });
    // Marked only once it took: a failed start (the engine not ready yet) tries again next launch.
    writeString(VIBE_CAPTURE_KEY, "1");
  } catch (error) {
    console.error("Failed to turn on notification capture", error);
  }
}
