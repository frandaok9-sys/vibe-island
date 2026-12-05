import type { PrivacyInUse } from "./api";

export const NO_PRIVACY_USE: PrivacyInUse = { microphone: [], camera: [] };

/** The app that started capturing between two readings, camera first (a call starts both). */
export function newlyCapturing(before: PrivacyInUse, now: PrivacyInUse): { device: "camera" | "microphone"; app: string } | null {
  const camera = now.camera.find((app) => !before.camera.includes(app));
  if (camera) return { device: "camera", app: camera };
  const microphone = now.microphone.find((app) => !before.microphone.includes(app));
  return microphone ? { device: "microphone", app: microphone } : null;
}
