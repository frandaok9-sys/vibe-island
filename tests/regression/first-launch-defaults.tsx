import { initializeFirstLaunchDefaults } from "../../src/windows/island/initializeDefaults";
import { FIRST_LAUNCH_SETTINGS } from "../../src/features/appearance";
import { loadSettings, MUSIC_PAGE_STYLE_MIGRATION_KEY, STORAGE_KEY, VIBE_FILL_MIGRATION_KEY, VIBE_FOCUS_MIGRATION_KEY, VIBE_GLASS_MIGRATION_KEY, VIBE_TOOLS_MIGRATION_KEY, VIBE_LEAN_MIGRATION_KEY, VIBE_LOOK_MIGRATION_KEY, VIBE_SIMPLE_MIGRATION_KEY } from "../../src/features/appearance/storage";
import { VIBE_FILL_SETTINGS, VIBE_FOCUS_SETTINGS, VIBE_GLASS_SETTINGS, VIBE_LEAN_SETTINGS, VIBE_SIMPLE_SETTINGS, VIBE_TOOLS_SETTINGS } from "../../src/features/appearance/settingsDefaults";
import { VIBE_CAPTURE_KEY } from "../../src/features/notification-capture/vibeDefaults";
import { isFirstLaunch } from "../../src/features/onboarding/firstLaunch";
import { FIRST_LAUNCH_DEFAULTS_KEY } from "../../src/features/onboarding/storage";
import "../../src/styles/tokens.css";

// Keep the browser's real storage intact; both startup calls share this test-only profile.
let values = new Map<string, string>();
const descriptor = Object.getOwnPropertyDescriptor(window, "localStorage");
const memoryStorage: Storage = {
  get length() { return values.size; },
  key: index => [...values.keys()][index] ?? null,
  getItem: key => values.get(key) ?? null,
  setItem: (key, value) => { values.set(key, String(value)); },
  removeItem: key => { values.delete(key); },
  clear: () => { values.clear(); },
};
Object.defineProperty(window, "localStorage", { configurable: true, value: memoryStorage });
const sorted = (map: Map<string, string>) => JSON.stringify([...map].sort(([a], [b]) => a.localeCompare(b)));
const parseObject = (text: string | undefined): Record<string, unknown> | null => {
  try {
    const value: unknown = JSON.parse(text ?? "");
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch {
    return null;
  }
};
const results: string[] = [];
const check = (condition: boolean, label: string) => {
  results.push(`${condition ? "PASS" : "FAIL"} ${label}`);
  if (!condition) throw new Error(label);
};

try {
  check(Boolean(navigator.locks), "shared browser lock is available");
  await Promise.all([initializeFirstLaunchDefaults(false), initializeFirstLaunchDefaults(true)]);
  check(values.get(FIRST_LAUNCH_DEFAULTS_KEY) === "complete", "translation-first startup finishes once");
  check(isFirstLaunch(), "main retains welcome content after another window seeds preferences");
  check(JSON.stringify(loadSettings()) === JSON.stringify(FIRST_LAUNCH_SETTINGS), "fresh settings survive normalization and migrations");
  check(values.get("fly-island-wechat-message-preview-enabled") === "false", "WeChat content stays disabled");
  check(JSON.parse(values.get("fly-island-translation-settings") ?? "null").shortcut === "Alt+V", "translation uses captured shortcut");
  check(JSON.parse(values.get("fly-island-translation-settings") ?? "null").provider === "mymemory", "translation starts on keyless MyMemory");
  // Vibe Island fork: only Claude Code's ring, and no AI plugin until the user picks one.
  check(loadSettings().agentQuotaSources.join() === "claudeCode", "only Claude Code's quota ring starts on");
  check(!JSON.parse(values.get("fly-island-native-plugins") ?? "[]").includes("antigravity"), "no AI plugin comes installed");

  values.set("fly-island-settings", '{"todoTimerEnabled":false}');
  values.set("fly-island-wechat-message-preview-enabled", "true");
  const changed = JSON.stringify([...values]);
  await initializeFirstLaunchDefaults(true);
  check(JSON.stringify([...values]) === changed, "later user choices survive restart");

  for (const entries of [
    [["fly-island-settings", '{"todoTimerEnabled":false}']],
    [["fly-island-settings", "{broken"]],
    [["fly-island-todos", "[]"]],
    [["fly-island-locale", "en"]],
    [["fly-island-wechat-message-preview-enabled", "true"]],
  ]) {
    values = new Map(entries.map(([key, value]) => [key, value]));
    // No new-user seeding. The one-time migrations still run for existing profiles by design
    // (unit-tested in music-page-style, top-edge-shoulders and first-launch-defaults): each sets its
    // marker and, in a readable settings object, its own fields, keeping every other field.
    const expected = new Map(values);
    const saved = parseObject(values.get(STORAGE_KEY));
    if (saved) {
      // In the order the migrations write: music style, curves, then the simpler island.
      const migrated: Record<string, unknown> = { ...saved, musicPageStyle: FIRST_LAUNCH_SETTINGS.musicPageStyle, topEdgeShoulders: true };
      expected.set(STORAGE_KEY, JSON.stringify(Object.assign(migrated, VIBE_SIMPLE_SETTINGS, VIBE_FOCUS_SETTINGS, VIBE_FILL_SETTINGS, VIBE_GLASS_SETTINGS, VIBE_TOOLS_SETTINGS, VIBE_LEAN_SETTINGS)));
    }
    for (const key of [MUSIC_PAGE_STYLE_MIGRATION_KEY, VIBE_LOOK_MIGRATION_KEY, VIBE_SIMPLE_MIGRATION_KEY,
      "fly-island-vibe-tools-clipboard-v1", VIBE_CAPTURE_KEY, VIBE_FOCUS_MIGRATION_KEY, VIBE_FILL_MIGRATION_KEY, VIBE_GLASS_MIGRATION_KEY, VIBE_TOOLS_MIGRATION_KEY, VIBE_LEAN_MIGRATION_KEY]) {
      expected.set(key, "1");
    }
    // Vibe Island fork: QQ and WeChat are switched off once (notification-capture/vibeDefaults.ts).
    for (const key of ["fly-island-qq-notifications-enabled", "fly-island-wechat-reminders-enabled"]) expected.set(key, "false");
    // A fuller island (third pass): the clock and weather plugin comes installed; more tools
    // (fifth pass): the laptop battery and screenshot plugins too.
    expected.set("fly-island-native-plugins", '["clockWeather","battery","screenshot"]');
    await initializeFirstLaunchDefaults(true);
    check(sorted(values) === sorted(expected), `existing profile only gets the one-time migrations: ${entries[0][0]}`);
  }
  check(loadSettings().todoTimerEnabled === false, "old missing timer field retains compatibility default");
  document.documentElement.dataset.testResult = "passed";
} catch (error) {
  results.push(`FAIL ${String(error)}`);
  document.documentElement.dataset.testResult = "failed";
} finally {
  if (descriptor) Object.defineProperty(window, "localStorage", descriptor);
  const output = document.getElementById("results");
  if (output) output.textContent = results.join("\n");
}
