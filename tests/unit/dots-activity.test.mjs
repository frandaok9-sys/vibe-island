import assert from "node:assert/strict";
import test from "node:test";
import { dotsActivity, dotThread } from "../../src/features/focus/dotsActivity.ts";
import { isDotsNotice, noticeRows } from "../../src/features/notification-capture/pluginNotices.ts";

const snapshot = (sessions, { enabled = true, status = "running" } = {}) => ({
  registry: { developerMode: true, indexUrl: "", installed: { "island-webhook": { enabled } } },
  live: { "island-webhook": { status, quota: [], sessions, notifications: [] } },
});
const task = (id, status, updatedAt, title = "Redactor: escribir la ficha") => ({ id, title, cwd: null, status, updatedAt, action: null });
const MINUTE = 60_000;

test("the bar shows the latest Dot working, before one that waits", () => {
  const sessions = [task("dot-a", "running", 1000), task("dot-b", "running", 3000, "Coach: plan"), task("dot-c", "waiting", 5000), task("build", "running", 9000)];
  assert.deepEqual(dotsActivity(snapshot(sessions), 6000), { threadId: "b", title: "Coach: plan", waiting: false });
});

test("a Dot waiting for a review shows for half an hour", () => {
  const waiting = [task("dot-c", "waiting", 5000, "Redactor espera tu revisión"), task("dot-a", "completed", 9000)];
  assert.deepEqual(dotsActivity(snapshot(waiting), 5000 + 29 * MINUTE), { threadId: "c", title: "Redactor espera tu revisión", waiting: true });
  assert.equal(dotsActivity(snapshot(waiting), 5000 + 31 * MINUTE), null);
});

test("no Dot, the focus round, other tasks or a webhook that is off show nothing", () => {
  assert.equal(dotsActivity(snapshot([task("dots-foco", "running", 1000), task("build", "running", 1000), task("dot-", "running", 1000)]), 2000), null);
  assert.equal(dotsActivity(snapshot([task("dot-a", "completed", 1000)]), 2000), null);
  assert.equal(dotsActivity(snapshot([task("dot-a", "running", 1000)], { enabled: false }), 2000), null);
  assert.equal(dotsActivity(snapshot([task("dot-a", "running", 1000)], { status: "stopped" }), 2000), null);
});

test("a Dot's task names its conversation, with or without the plugin in the id", () => {
  assert.equal(dotThread("island-webhook", "dot-9e65"), "9e65");
  assert.equal(dotThread("island-webhook", "island-webhook/dot-9e65"), "9e65");
  assert.equal(dotThread("island-webhook", "dots-foco"), null);
  assert.equal(dotThread("other", "dot-9e65"), null);
  assert.equal(dotThread(null, "dot-9e65"), null);
});

test("only a Dots notice can be answered", () => {
  const notice = (appName, title) => ({ pluginId: "island-webhook", id: title, appName, title, body: "Listo.", receivedAt: 1000 });
  assert.ok(isDotsNotice({ appName: " dots " }));
  assert.ok(!isDotsNotice({ appName: "Jarvis" }));
  const rows = noticeRows([], [notice("Dots", "Redactor terminó"), notice("Mercado Libre", "Nueva venta")], new Set());
  assert.deepEqual(rows.map((row) => row.reply), ["Redactor terminó", undefined]);
});
