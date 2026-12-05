import { isTauri } from "@tauri-apps/api/core";
import { migrateMusicPageStyle, migrateVibeFill, migrateVibeFocus, migrateVibeGlass, migrateVibeLook, migrateVibeSimple } from "../../features/appearance/storage.ts";
import { getClipboardHistory, setClipboardHistorySettings } from "../../features/clipboard/api.ts";
import { setAppLogEnabled } from "../../features/diagnostics/api.ts";
import { captureNoticesOnce } from "../../features/notification-capture/vibeDefaults.ts";
import { captureFirstLaunch } from "../../features/onboarding/firstLaunch.ts";
import { FIRST_LAUNCH_APP_LOG_ENABLED, FIRST_LAUNCH_CLIPBOARD } from "../../features/onboarding/defaults.ts";
import { completeFirstLaunchDefaults, seedFirstLaunchDefaults } from "../../features/onboarding/storage.ts";
import { loadInstalledNativePlugins, saveNativePluginInstalled } from "../../features/plugins/native/storage.ts";
import { readString, writeString } from "../../lib/storage.ts";

/** Vibe Island fork: the one-time switch-off of clipboard history, kept apart because only main can make it. */
const VIBE_SIMPLE_CLIPBOARD_KEY = "fly-island-vibe-simple-clipboard-v1";

async function turnOffClipboardHistoryOnce(firstLaunch: boolean) {
  if (readString(VIBE_SIMPLE_CLIPBOARD_KEY) === "1" || !writeString(VIBE_SIMPLE_CLIPBOARD_KEY, "1")) return;
  // A new profile already gets FIRST_LAUNCH_CLIPBOARD, which starts off.
  if (firstLaunch || !isTauri()) return;
  try {
    const { settings } = await getClipboardHistory();
    if (settings.enabled) await setClipboardHistorySettings({ ...settings, enabled: false });
  } catch (error) {
    console.error("Failed to turn off clipboard history", error);
  }
}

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
    captureFirstLaunch(firstLaunch);
    if (mainWindow) await Promise.all([turnOffClipboardHistoryOnce(firstLaunch), captureNoticesOnce()]);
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
