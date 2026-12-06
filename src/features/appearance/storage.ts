import { DEFAULT_SETTINGS, normalizeSettings } from "./settings.ts";
import { FIRST_LAUNCH_SETTINGS, VIBE_FILL_SETTINGS, VIBE_FOCUS_SETTINGS, VIBE_GLASS_SETTINGS, VIBE_LEAN_SETTINGS, VIBE_SIMPLE_SETTINGS, VIBE_TOOLS_SETTINGS } from "./settingsDefaults.ts";
import { COLLAPSED_CORNER_RADIUS, DEFAULT_ISLAND_CORNER_RADIUS } from "./settingsLimits.ts";
import type { IslandSettings } from "./types";
import { readJson, readString, writeJson, writeString } from "../../lib/storage.ts";
import { getColorSetting } from "../../utils/color.ts";
import { colorsFrom, normalizeColorPalette, type ColorPalette } from "./colorPalette.ts";
import { refreshColors } from "./colorRefresh.ts";
import { normalizeColorPresets, type ColorPreset } from "./colorPresets.ts";

export const STORAGE_KEY = "fly-island-settings";
export const MUSIC_PAGE_STYLE_MIGRATION_KEY = "fly-island-music-page-style-v1";
export const COLLAPSED_TEXT_DEFAULT_MIGRATION_KEY =
  "fly-island-collapsed-text-default-v1";
export const COLOR_REFRESH_KEY = "fly-island-color-refresh-v1";
export const COLOR_BACKUP_KEY = "fly-island-color-backup";
export const COLOR_PRESETS_KEY = "fly-island-color-presets";
export const VIBE_LOOK_MIGRATION_KEY = "fly-island-vibe-look-v1";
export const VIBE_SIMPLE_MIGRATION_KEY = "fly-island-vibe-simple-v1";
export const VIBE_FOCUS_MIGRATION_KEY = "fly-island-vibe-focus-v2";
export const VIBE_FILL_MIGRATION_KEY = "fly-island-vibe-fill-v1";
export const VIBE_GLASS_MIGRATION_KEY = "fly-island-vibe-glass-v1";
export const VIBE_TOOLS_MIGRATION_KEY = "fly-island-vibe-tools-v1";
export const VIBE_LEAN_MIGRATION_KEY = "fly-island-vibe-lean-v1";

/** Called inside the shared startup lock, before any window reads its settings. */
export function migrateMusicPageStyle(): void {
  if (readString(MUSIC_PAGE_STYLE_MIGRATION_KEY) === "1") return;
  const archived = readJson(STORAGE_KEY);
  // Preserve other saved fields for their own normalizers and migrations.
  if (archived && typeof archived === "object" && !Array.isArray(archived)
    && (!("musicPageStyle" in archived) || archived.musicPageStyle !== FIRST_LAUNCH_SETTINGS.musicPageStyle)
    && !writeJson(STORAGE_KEY, { ...archived, musicPageStyle: FIRST_LAUNCH_SETTINGS.musicPageStyle })) return;
  writeString(MUSIC_PAGE_STYLE_MIGRATION_KEY, "1");
}

/**
 * Vibe Island fork (2026-12-05), once, inside the same startup lock: a profile saved before the fork
 * takes the edge curves, and the 17 / 11 corners every first launch used to save move to the
 * defaults (42 / 16.8). Corners the user set themselves stay. The grey background needs no write:
 * theme.ts reads it as "never changed", so it is drawn black.
 */
export function migrateVibeLook(): void {
  if (readString(VIBE_LOOK_MIGRATION_KEY) === "1") return;
  const archived = readJson(STORAGE_KEY);
  if (archived && typeof archived === "object" && !Array.isArray(archived)) {
    const saved = archived as Record<string, unknown>;
    const firstLaunchCorners = saved.islandCornerRadius === 17 && saved.collapsedCornerRadius === 11;
    const next = {
      ...saved,
      topEdgeShoulders: true,
      ...(firstLaunchCorners && { islandCornerRadius: DEFAULT_ISLAND_CORNER_RADIUS, collapsedCornerRadius: COLLAPSED_CORNER_RADIUS.default }),
    };
    if (!writeJson(STORAGE_KEY, next)) return;
  }
  writeString(VIBE_LOOK_MIGRATION_KEY, "1");
}

/**
 * Vibe Island fork (2026-12-05), once, inside the startup lock: a saved profile takes the simpler
 * island (VIBE_SIMPLE_SETTINGS). Returns true only on the run that did it, so the caller can drop
 * the AI plugins nobody chose in the same pass.
 */
export function migrateVibeSimple(): boolean {
  return migrateOnce(VIBE_SIMPLE_MIGRATION_KEY, VIBE_SIMPLE_SETTINGS);
}

/** Vibe Island fork, second pass, once: a saved profile takes VIBE_FOCUS_SETTINGS (smaller open island, song peek, side notices, mail off). */
export function migrateVibeFocus(): boolean {
  return migrateOnce(VIBE_FOCUS_MIGRATION_KEY, VIBE_FOCUS_SETTINGS);
}

/**
 * Vibe Island fork, third pass, once: to-dos back on, and the resting light in Claude's orange
 * unless the user picked a colour of their own. True only on the run that did it.
 */
export function migrateVibeFill(): boolean {
  const archived = readJson(STORAGE_KEY);
  const pulse = archived && typeof archived === "object" && !Array.isArray(archived) ? (archived as Record<string, unknown>).pulseColor : undefined;
  const ownColour = typeof pulse === "string" && pulse.toUpperCase() !== DEFAULT_SETTINGS.pulseColor.toUpperCase();
  return migrateOnce(VIBE_FILL_MIGRATION_KEY, ownColour ? { todoEnabled: true } : VIBE_FILL_SETTINGS);
}

/** Vibe Island fork, fourth pass, once: a saved profile takes the frosted "glass sidebar" look (VIBE_GLASS_SETTINGS). */
export function migrateVibeGlass(): boolean {
  return migrateOnce(VIBE_GLASS_MIGRATION_KEY, VIBE_GLASS_SETTINGS);
}

/** Vibe Island fork, fifth pass, once: a saved profile gets the file shelf and translation back (VIBE_TOOLS_SETTINGS). */
export function migrateVibeTools(): boolean {
  return migrateOnce(VIBE_TOOLS_MIGRATION_KEY, VIBE_TOOLS_SETTINGS);
}

/** Vibe Island fork, sixth pass, once: a saved profile goes back to the flat black island (VIBE_LEAN_SETTINGS). */
export function migrateVibeLean(): boolean {
  return migrateOnce(VIBE_LEAN_MIGRATION_KEY, VIBE_LEAN_SETTINGS);
}

/** Writes `patch` over a saved, readable settings object once; true only on the run that did it. */
function migrateOnce(key: string, patch: Partial<IslandSettings>): boolean {
  if (readString(key) === "1") return false;
  const archived = readJson(STORAGE_KEY);
  if (archived && typeof archived === "object" && !Array.isArray(archived)
    && !writeJson(STORAGE_KEY, { ...archived, ...patch })) return false;
  return writeString(key, "1");
}

export function loadSettings(): IslandSettings {
  // Read the marker before the snapshot: a concurrent refresh cannot make an old snapshot
  // look already migrated and then write those old colors back from the second window.
  const completed = readString(COLOR_REFRESH_KEY) === "1";
  const parsed = readJson(STORAGE_KEY);
  const hasArchive = !!parsed && typeof parsed === "object" && !Array.isArray(parsed);
  const saved = hasArchive ? parsed as Partial<IslandSettings> & { margin?: number } : null;
  let settings = saved ? normalizeSettings(saved) : DEFAULT_SETTINGS;
  if (!saved && readString(MUSIC_PAGE_STYLE_MIGRATION_KEY) === "1") {
    settings = { ...settings, musicPageStyle: FIRST_LAUNCH_SETTINGS.musicPageStyle };
  }
  const migrateCollapsedText = readString(COLLAPSED_TEXT_DEFAULT_MIGRATION_KEY) !== "1";
  if (migrateCollapsedText) {
    settings = { ...settings, showCollapsedText: true };
  }
  // Missing or invalid background fields used the old black default before this refresh.
  const previous = saved ? colorsFrom({
    ...settings,
    islandBackgroundColor: getColorSetting(saved.islandBackgroundColor, "#000000"),
  }) : null;
  const next = refreshColors(settings, previous, {
    completed,
    backup: loadColorBackup(),
    saveBackup: saveColorBackup,
    saveSettings,
    markComplete: () => writeString(COLOR_REFRESH_KEY, "1"),
  });
  // Do not persist the other migration until the old colors have been backed up.
  if (migrateCollapsedText && (!saved || saveSettings(next))) {
    writeString(COLLAPSED_TEXT_DEFAULT_MIGRATION_KEY, "1");
  }
  // The one-off moves of the tucked look to "line" and of the session sort to "recent" are gone
  // (2026-11-19): whenever their marker did not survive, they overwrote a choice the user had made
  // again after updating (owner: 露边 reset to 细线 twice in one day).
  return next;
}

export function saveSettings(settings: IslandSettings): boolean {
  return writeJson(STORAGE_KEY, settings);
}

export function loadColorBackup(): ColorPalette | null {
  return normalizeColorPalette(readJson(COLOR_BACKUP_KEY));
}

export function saveColorBackup(colors: ColorPalette): boolean {
  return writeJson(COLOR_BACKUP_KEY, colorsFrom(colors));
}

/** Bulk changes are applied only after their previous colors have been saved. */
export function withColorBackup(current: IslandSettings, next: IslandSettings): IslandSettings {
  return saveColorBackup(current) ? next : current;
}

export function swapColorBackup(current: IslandSettings): IslandSettings {
  const backup = loadColorBackup();
  return backup ? withColorBackup(current, { ...current, ...backup }) : current;
}

export function loadColorPresets(): ColorPreset[] {
  return normalizeColorPresets(readJson(COLOR_PRESETS_KEY));
}

export function saveColorPresets(presets: ColorPreset[]): boolean {
  return writeJson(COLOR_PRESETS_KEY, normalizeColorPresets(presets));
}
