import { useSyncExternalStore } from "react";

/**
 * The output level while the fast meter runs (useAudioLevel), kept out of the media state: two
 * new values a second there re-rendered the whole island, and only the wave button draws them.
 * Null while the meter is off; the media state's own peak (the slow poll) stands then.
 */
let livePeak: number | null = null;
const listeners = new Set<() => void>();

export function getLiveAudioPeak(): number | null {
  return livePeak;
}

export function setLiveAudioPeak(peak: number | null) {
  if (peak === livePeak) return;
  livePeak = peak;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The live level, or null while the fast meter is off. Only its readers re-render. */
export function useLiveAudioPeak(): number | null {
  return useSyncExternalStore(subscribe, getLiveAudioPeak, getLiveAudioPeak);
}
