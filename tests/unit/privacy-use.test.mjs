import assert from "node:assert/strict";
import test from "node:test";
import { newlyCapturing, NO_PRIVACY_USE } from "../../src/windows/island/privacyUse.ts";

test("names the app that just started capturing, camera first", () => {
  const call = { microphone: ["Teams"], camera: ["Teams"], screen: [] };
  assert.deepEqual(newlyCapturing(NO_PRIVACY_USE, call), { device: "camera", app: "Teams" });
  assert.deepEqual(
    newlyCapturing(NO_PRIVACY_USE, { microphone: ["Chrome"], camera: [], screen: [] }),
    { device: "microphone", app: "Chrome" },
  );
});

test("an app that keeps capturing or stops is not news", () => {
  const before = { microphone: ["Chrome", "Discord"], camera: [], screen: [] };
  assert.equal(newlyCapturing(before, before), null);
  assert.equal(newlyCapturing(before, { microphone: ["Discord"], camera: [], screen: [] }), null);
});

test("sharing the screen in a call is named before its microphone", () => {
  const sharing = { microphone: ["Chrome"], camera: [], screen: ["Chrome"] };
  assert.deepEqual(newlyCapturing({ microphone: ["Chrome"], camera: [], screen: [] }, sharing), { device: "screen", app: "Chrome" });
  assert.deepEqual(newlyCapturing(NO_PRIVACY_USE, sharing), { device: "screen", app: "Chrome" });
});
