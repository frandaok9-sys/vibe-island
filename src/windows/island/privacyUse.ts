import type { PrivacyInUse } from "./api";

export type CaptureDevice = "camera" | "screen" | "microphone";

export const NO_PRIVACY_USE: PrivacyInUse = { microphone: [], camera: [], screen: [] };

/**
 * The app that started capturing between two readings. Camera and screen first: a call starts the
 * microphone with them, and they are the bigger news.
 */
export function newlyCapturing(before: PrivacyInUse, now: PrivacyInUse): { device: CaptureDevice; app: string } | null {
  for (const device of ["camera", "screen", "microphone"] as const) {
    const app = (now[device] ?? []).find((name) => !(before[device] ?? []).includes(name));
    if (app) return { device, app };
  }
  return null;
}
