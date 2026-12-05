import assert from "node:assert/strict";
import test from "node:test";
import { isVoiceSession, voicePhase, VOICE_STALE_MS } from "../../src/features/voice/voicePhase.ts";

const snapshot = (sessions, { enabled = true, status = "running" } = {}) => ({
  registry: { developerMode: true, indexUrl: "", installed: { "island-webhook": { enabled } } },
  live: { "island-webhook": { status, quota: [], sessions, notifications: [] } },
});
const voice = (title, status = "running", updatedAt = 1000) => ({ id: "jarvis-voz", title, cwd: null, status, updatedAt, action: null });

test("Jarvis' reported phase lights the island", () => {
  assert.deepEqual(voicePhase(snapshot([voice("escuchando")]), 2000), { phase: "listening", since: 1000 });
  assert.equal(voicePhase(snapshot([voice("pensando")]), 2000)?.phase, "thinking");
  assert.equal(voicePhase(snapshot([voice("hablando")]), 2000)?.phase, "speaking");
});

test("at rest, gone quiet, unknown or without the webhook there is no light", () => {
  assert.equal(voicePhase(snapshot([voice("en reposo", "completed")]), 2000), null);
  assert.equal(voicePhase(snapshot([voice("escuchando")]), 1000 + VOICE_STALE_MS + 1), null);
  assert.equal(voicePhase(snapshot([voice("cantando")]), 2000), null);
  assert.equal(voicePhase(snapshot([voice("escuchando")], { enabled: false }), 2000), null);
  assert.equal(voicePhase(snapshot([voice("escuchando")], { status: "stopped" }), 2000), null);
  assert.equal(voicePhase({ registry: { developerMode: false, indexUrl: "", installed: {} }, live: {} }, 2000), null);
});

test("only the webhook's reserved task is Jarvis' phase", () => {
  assert.ok(isVoiceSession("island-webhook", "jarvis-voz"));
  assert.ok(!isVoiceSession("island-webhook", "jarvis"));
  assert.ok(!isVoiceSession("other", "jarvis-voz"));
  assert.equal(voicePhase(snapshot([{ ...voice("escuchando"), id: "jarvis" }]), 2000), null);
});
