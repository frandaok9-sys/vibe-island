import assert from "node:assert/strict";
import test from "node:test";
import { focusSession, isFocusSession } from "../../src/features/focus/focusSession.ts";

const snapshot = (sessions, { enabled = true, status = "running" } = {}) => ({
  registry: { developerMode: true, indexUrl: "", installed: { "island-webhook": { enabled } } },
  live: { "island-webhook": { status, quota: [], sessions, notifications: [] } },
});
const round = (cwd, status = "running") => ({ id: "dots-foco", title: "Escribir la ficha", cwd, status, updatedAt: 1000, action: "open:task:dots-foco" });

test("a running Dots round is counted down to its end", () => {
  assert.deepEqual(focusSession(snapshot([round("fin=90000;total=60000;tipo=foco")]), 30000),
    { title: "Escribir la ficha", endsAt: 90000, totalMs: 60000, kind: "focus", action: "open:task:dots-foco", pausedMs: null });
  assert.equal(focusSession(snapshot([round("fin=90000;total=60000;tipo=descanso")]), 30000)?.kind, "break");
  // Without a total the time left stands in for it.
  assert.equal(focusSession(snapshot([round("fin=90000")]), 30000)?.totalMs, 60000);
});

test("a paused round stays, with what is left of it", () => {
  const paused = focusSession(snapshot([round("fin=90000;total=60000;tipo=foco;pausa=45000", "waiting")]), 200000);
  assert.deepEqual(paused, { title: "Escribir la ficha", endsAt: 245000, totalMs: 60000, kind: "focus", action: "open:task:dots-foco", pausedMs: 45000 });
  // Waiting without the time left is not a pause the bar can show.
  assert.equal(focusSession(snapshot([round("fin=90000;total=60000", "waiting")]), 30000), null);
  assert.equal(focusSession(snapshot([round("fin=90000;pausa=0", "waiting")]), 30000), null);
});

test("over, malformed or without the webhook there is no countdown", () => {
  assert.equal(focusSession(snapshot([round("fin=90000;total=60000", "completed")]), 30000), null);
  assert.equal(focusSession(snapshot([round("fin=90000;total=60000")]), 90000), null);
  assert.equal(focusSession(snapshot([round(null)]), 30000), null);
  assert.equal(focusSession(snapshot([round("C:\dev\proyecto")]), 30000), null);
  assert.equal(focusSession(snapshot([round("fin=90000")], { enabled: false }), 30000), null);
  assert.equal(focusSession(snapshot([round("fin=90000")], { status: "stopped" }), 30000), null);
  assert.equal(focusSession({ registry: { developerMode: false, indexUrl: "", installed: {} }, live: {} }, 30000), null);
});

test("only the webhook's reserved task is the focus round", () => {
  assert.ok(isFocusSession("island-webhook", "dots-foco"));
  assert.ok(!isFocusSession("island-webhook", "dots"));
  assert.ok(!isFocusSession("other", "dots-foco"));
  assert.equal(focusSession(snapshot([{ ...round("fin=90000"), id: "otra" }]), 30000), null);
});
