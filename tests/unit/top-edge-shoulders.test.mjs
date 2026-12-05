import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_SETTINGS, normalizeSettings, withAppearanceFrom } from "../../src/features/appearance/settings.ts";
import { COLLAPSED_TEXT_DEFAULT_MIGRATION_KEY, COLOR_REFRESH_KEY, STORAGE_KEY, VIBE_LOOK_MIGRATION_KEY, loadSettings, migrateVibeLook } from "../../src/features/appearance/storage.ts";

test("top edge curves are on by default in the fork, finite and bounded", () => {
  assert.equal(DEFAULT_SETTINGS.topEdgeShoulders, true);
  assert.equal(DEFAULT_SETTINGS.topEdgeShoulderSize, 10);
  for (const value of [undefined, null, "false", 0]) {
    assert.equal(normalizeSettings({ topEdgeShoulders: value }).topEdgeShoulders, true);
  }
  assert.equal(normalizeSettings({ topEdgeShoulders: false }).topEdgeShoulders, false);
  for (const value of [undefined, null, "20", NaN, Infinity]) {
    assert.equal(normalizeSettings({ topEdgeShoulderSize: value }).topEdgeShoulderSize, 10);
  }
  for (const [value, expected] of [[-1, 4], [4, 4], [12.6, 13], [21, 20]]) {
    assert.equal(normalizeSettings({ topEdgeShoulderSize: value }).topEdgeShoulderSize, expected);
  }
  const reset = withAppearanceFrom({ ...DEFAULT_SETTINGS, topEdgeShoulders: false, topEdgeShoulderSize: 20 }, DEFAULT_SETTINGS);
  assert.equal(reset.topEdgeShoulders, true);
  assert.equal(reset.topEdgeShoulderSize, 10);
});

function withStorage(entries, run) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  const values = new Map(entries);
  const localStorage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); } };
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage } });
  try { run(values); }
  finally {
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else delete globalThis.window;
  }
}

test("a profile saved before the fork turns black with edge curves, once, keeping corners the user set", () => {
  const firstLaunch = { islandBackgroundColor: "#2F2F37", topEdgeShoulders: false, islandCornerRadius: 17, collapsedCornerRadius: 11, opacity: 90 };
  // A real profile from before the fork: its other one-off migrations have long been done.
  const done = [[COLOR_REFRESH_KEY, "1"], [COLLAPSED_TEXT_DEFAULT_MIGRATION_KEY, "1"]];
  withStorage([[STORAGE_KEY, JSON.stringify(firstLaunch)], ...done], (values) => {
    migrateVibeLook();
    const loaded = loadSettings();
    assert.equal(loaded.topEdgeShoulders, true);
    assert.equal(loaded.islandCornerRadius, 42);
    assert.equal(loaded.collapsedCornerRadius, 16.8);
    assert.equal(loaded.opacity, 90);
    // The saved grey is left as it was; theme.ts draws it black (theme.test.mjs).
    assert.equal(JSON.parse(values.get(STORAGE_KEY)).islandBackgroundColor, "#2F2F37");
    assert.equal(values.get(VIBE_LOOK_MIGRATION_KEY), "1");
    // A later choice survives every later start.
    values.set(STORAGE_KEY, JSON.stringify({ ...JSON.parse(values.get(STORAGE_KEY)), topEdgeShoulders: false }));
    migrateVibeLook();
    assert.equal(loadSettings().topEdgeShoulders, false);
  });
  withStorage([[STORAGE_KEY, JSON.stringify({ islandCornerRadius: 30, collapsedCornerRadius: 11 })]], () => {
    migrateVibeLook();
    const loaded = loadSettings();
    assert.equal(loaded.islandCornerRadius, 30);
    assert.equal(loaded.collapsedCornerRadius, 11);
  });
  withStorage([], (values) => {
    migrateVibeLook();
    assert.equal(values.has(STORAGE_KEY), false);
    assert.equal(values.get(VIBE_LOOK_MIGRATION_KEY), "1");
    assert.equal(loadSettings().islandBackgroundColor, "#000000");
  });
});
