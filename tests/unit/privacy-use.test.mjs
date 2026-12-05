import assert from "node:assert/strict";
import test from "node:test";
import { newlyCapturing, NO_PRIVACY_USE } from "../../src/windows/island/privacyUse.ts";

test("names the app that just started capturing, camera first", () => {
  const call = { microphone: ["Teams"], camera: ["Teams"] };
  assert.deepEqual(newlyCapturing(NO_PRIVACY_USE, call), { device: "camera", app: "Teams" });
  assert.deepEqual(
    newlyCapturing({ microphone: [], camera: [] }, { microphone: ["Chrome"], camera: [] }),
    { device: "microphone", app: "Chrome" },
  );
});

test("an app that keeps capturing or stops is not news", () => {
  const before = { microphone: ["Chrome", "Discord"], camera: [] };
  assert.equal(newlyCapturing(before, before), null);
  assert.equal(newlyCapturing(before, { microphone: ["Discord"], camera: [] }), null);
});
