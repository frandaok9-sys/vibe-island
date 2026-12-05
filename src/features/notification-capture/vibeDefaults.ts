import { isTauri } from "@tauri-apps/api/core";
import { readString, writeString } from "../../lib/storage.ts";
import { getCaptureConfig, setCaptureConfig, type AppRule } from "./api.ts";
import { SITE_WORDS } from "./capturedNotice.ts";

export const VIBE_CAPTURE_KEY = "fly-island-vibe-capture-v1";

/**
 * Where shop notices reach Windows: Chrome's web push from the sites, and Phone Link mirroring the
 * phone's apps. Each keeps only notices that name Mercado Libre or Tienda Nube (`only`).
 */
const SHOP_RULES: readonly AppRule[] = [
  { appId: "Chrome", capture: true, keywords: [], only: [...SITE_WORDS] },
  { appId: "Microsoft.YourPhone_8wekyb3d8bbwe!App", capture: true, keywords: [], only: [...SITE_WORDS] },
];

/**
 * Vibe Island fork, once, from the main window: turns notification capture on with the shop rules,
 * keeping any rule the user already has for those apps. Windows still asks for notification access.
 */
export async function captureShopNoticesOnce(): Promise<void> {
  if (readString(VIBE_CAPTURE_KEY) === "1" || !writeString(VIBE_CAPTURE_KEY, "1")) return;
  if (!isTauri()) return;
  try {
    const config = await getCaptureConfig();
    const known = (appId: string) => config.apps.some((rule) => rule.appId.toLowerCase() === appId.toLowerCase());
    await setCaptureConfig({ ...config, enabled: true, apps: [...config.apps, ...SHOP_RULES.filter((rule) => !known(rule.appId))] });
  } catch (error) {
    console.error("Failed to turn on shop notification capture", error);
  }
}
