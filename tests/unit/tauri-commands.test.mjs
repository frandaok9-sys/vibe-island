import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = join(import.meta.dirname, "..", "..");

function files(dir, extensions) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path, extensions);
    return extensions.some((extension) => entry.name.endsWith(extension)) ? [path] : [];
  });
}

// A command the front end calls and the engine does not have fails on every call, and with
// a timer behind it fills the log: `list_agent_effort_labels` did, every five seconds.
test("every command the front end invokes exists in the engine", () => {
  const defined = new Set();
  for (const path of files(join(root, "src-tauri", "src"), [".rs"])) {
    const source = readFileSync(path, "utf8");
    for (const match of source.matchAll(/#\[tauri::command[^\]]*\]\s*(?:(?:#\[[^\]]*\]|\/\/[^\n]*)\s*)*(?:pub(?:\([a-z]+\))?\s+)?(?:async\s+)?fn\s+([a-z0-9_]+)/g)) {
      defined.add(match[1]);
    }
  }
  assert.ok(defined.size > 100, `found only ${defined.size} commands: the pattern no longer matches the engine`);

  const missing = [];
  for (const path of files(join(root, "src"), [".ts", ".tsx"])) {
    const source = readFileSync(path, "utf8");
    for (const match of source.matchAll(/\binvoke(?:<[^()]*?>)?\(\s*"([a-z0-9_]+)"/g)) {
      if (!defined.has(match[1])) missing.push(`${match[1]} (${path.slice(root.length + 1)})`);
    }
  }
  assert.deepEqual(missing, []);
});
