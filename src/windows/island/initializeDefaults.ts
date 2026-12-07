import { isTauri } from "@tauri-apps/api/core";
import { migrateMusicPageStyle, migrateVibeFill, migrateVibeFocus, migrateVibeGlass, migrateVibeLean, migrateVibeLook, migrateVibeSimple, migrateVibeTools } from "../../features/appearance/storage.ts";
import { getClipboardHistory, setClipboardHistorySettings } from "../../features/clipboard/api.ts";
import { setAppLogEnabled } from "../../features/diagnostics/api.ts";
import { captureNoticesOnce } from "../../features/notification-capture/vibeDefaults.ts";
import { captureFirstLaunch } from "../../features/onboarding/firstLaunch.ts";
import { FIRST_LAUNCH_APP_LOG_ENABLED, FIRST_LAUNCH_CLIPBOARD } from "../../features/onboarding/defaults.ts";
import { completeFirstLaunchDefaults, seedFirstLaunchDefaults } from "../../features/onboarding/storage.ts";
import { loadInstalledNativePlugins, loadNativePluginStates, saveNativePluginInstalled } from "../../features/plugins/native/storage.ts";
import { readString, writeString } from "../../lib/storage.ts";

/**
 * Vibe Island fork: the one-time switch-on of clipboard history (fifth pass, more tools), kept
 * apart because only main can make it. It replaces the simpler island's one-time switch-off.
 */
const VIBE_TOOLS_CLIPBOARD_KEY = "fly-island-vibe-tools-clipboard-v1";

async function turnOnClipboardHistoryOnce(firstLaunch: boolean) {
  if (readString(VIBE_TOOLS_CLIPBOARD_KEY) === "1") return;
  // A new profile already gets FIRST_LAUNCH_CLIPBOARD, which starts on.
  if (firstLaunch || !isTauri()) {
    writeString(VIBE_TOOLS_CLIPBOARD_KEY, "1");
    return;
  }
  try {
    const { settings } = await getClipboardHistory();
    if (!settings.enabled) await setClipboardHistorySettings({ ...settings, enabled: true });
    // Marked only once it took: a failed start tries again next launch.
    writeString(VIBE_TOOLS_CLIPBOARD_KEY, "1");
  } catch (error) {
    console.error("Failed to turn on clipboard history", error);
  }
}

/** Vibe Island fork, fifth pass: the plugins that come switched on with the extra tools. */
const VIBE_TOOLS_PLUGINS = ["battery", "screenshot"] as const;

/** All windows finish initialization before reading settings; only main changes native preferences. */
export async function initializeFirstLaunchDefaults(mainWindow: boolean): Promise<void> {
  const initialize = async () => {
    const firstLaunch = seedFirstLaunchDefaults();
    migrateMusicPageStyle();
    migrateVibeLook();
    // Antigravity came installed with every new profile; the simpler island lists only chosen tools.
    if (migrateVibeSimple() && loadInstalledNativePlugins().antigravity) saveNativePluginInstalled("antigravity", false);
    migrateVibeFocus();
    // A fuller island: the clock and weather plugin comes installed (weather waits for a city).
    if (migrateVibeFill() && !loadInstalledNativePlugins().clockWeather) saveNativePluginInstalled("clockWeather", true);
    migrateVibeGlass();
    // More tools: the screenshot and laptop battery plugins come installed and on (the island
    // registers the screenshot shortcut when it starts, useIslandScreenshot.ts).
    if (migrateVibeTools()) {
      for (const id of VIBE_TOOLS_PLUGINS) if (!loadNativePluginStates().enabled[id]) saveNativePluginInstalled(id, true);
    }
    // After the glass pass, so a profile that never ran it also ends on the flat island.
    migrateVibeLean();
    captureFirstLaunch(firstLaunch);
    if (mainWindow) await Promise.all([turnOnClipboardHistoryOnce(firstLaunch), captureNoticesOnce()]);
    if (!mainWindow || !firstLaunch) return;
    // Consume before the asynchronous calls: a restart must never overwrite a later user choice.
    if (!completeFirstLaunchDefaults()) return;
    if (!isTauri()) return;
    const results = await Promise.allSettled([
      setClipboardHistorySettings(FIRST_LAUNCH_CLIPBOARD),
      setAppLogEnabled(FIRST_LAUNCH_APP_LOG_ENABLED),
    ]);
    for (const result of results) {
      if (result.status === "rejected") console.error("Failed to initialize new-user preferences", result.reason);
    }
  };
  // Main and the hidden translation window are created together and share localStorage.
  if (navigator.locks) await navigator.locks.request("fly-island-first-launch-defaults", initialize);
  else await initialize();
}
