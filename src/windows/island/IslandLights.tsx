import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Mic, Video, Volume, Volume1, Volume2, VolumeX } from "lucide-react";
import { useTranslation } from "../../i18n";
import { getPrivacyInUse, listenPrivacyInUse, listenSystemVolume, type PrivacyInUse, type SystemVolume } from "./api";
import { newlyCapturing, NO_PRIVACY_USE } from "./privacyUse";
import type { IslandMode } from "./types";
import "./IslandLights.css";

/** How long the volume stays on the island after the last change. */
const VOLUME_HUD_MS = 1400;
/** How long the island names an app that just started using the microphone or the camera. */
const PRIVACY_HUD_MS = 2600;

type Hud =
  | { kind: "volume"; volume: SystemVolume }
  | { kind: "privacy"; device: "camera" | "microphone"; app: string };

type Props = { mode: IslandMode; isTucked: boolean; quiet: boolean };

function logError(error: unknown) {
  console.error("[island-lights]", error);
}

/** Listens to a Tauri event for the component's life; a plain browser (Vite) just logs. */
function useListen(subscribe: () => Promise<() => void>) {
  useEffect(() => {
    let didCancel = false;
    let unlisten: (() => void) | null = null;
    void subscribe()
      .then((next) => { if (didCancel) next(); else unlisten = next; })
      .catch(logError);
    return () => { didCancel = true; unlisten?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- subscribes once
  }, []);
}

/**
 * Vibe Island fork: light for what happens outside the island. Turning the volume fills a bar of
 * light on the closed island (a glow that brightens as it goes up) or on the tucked bar; an app
 * that starts using the microphone or the camera is named for a moment, and a small light stays
 * on the island's lip while it captures. Drawn inside the island's surface, above its contents,
 * never catching the cursor; the island's size never changes for it.
 */
export function IslandLights({ mode, isTucked, quiet }: Props) {
  const t = useTranslation();
  const [host, setHost] = useState<Element | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [volume, setVolume] = useState<SystemVolume>({ level: 0, muted: false });
  const [privacy, setPrivacy] = useState<PrivacyInUse>(NO_PRIVACY_USE);
  const privacyRef = useRef(privacy);
  const hideTimer = useRef<number | undefined>(undefined);

  const show = (next: Hud, ms: number) => {
    setHud(next);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setHud(null), ms);
  };

  useEffect(() => {
    setHost(document.querySelector(".island__surface-contents"));
    return () => window.clearTimeout(hideTimer.current);
  }, []);

  useListen(() => listenSystemVolume((next) => {
    setVolume(next);
    show({ kind: "volume", volume: next }, VOLUME_HUD_MS);
  }));

  useListen(() => {
    const apply = (next: PrivacyInUse, announce: boolean) => {
      const started = newlyCapturing(privacyRef.current, next);
      privacyRef.current = next;
      setPrivacy(next);
      if (announce && started) show({ kind: "privacy", ...started }, PRIVACY_HUD_MS);
    };
    void getPrivacyInUse().then((state) => apply(state, false)).catch(logError);
    return listenPrivacyInUse((state) => apply(state, true));
  });

  const place = mode === "expanded" ? "expanded" : isTucked ? "tucked" : "collapsed";
  const shownHud = quiet || place === "expanded" ? null : hud;

  // The closed island's own contents step aside while it shows the volume or an app's name.
  useEffect(() => {
    const root = document.documentElement;
    if (shownHud && place === "collapsed") root.dataset.islandHud = shownHud.kind;
    else delete root.dataset.islandHud;
    return () => { delete root.dataset.islandHud; };
  }, [shownHud, place]);

  if (!host) return null;
  const capturing = { microphone: privacy.microphone.length > 0, camera: privacy.camera.length > 0 };
  const announcement = hud?.kind === "privacy"
    ? (hud.device === "camera" ? t.island.cameraInUse(hud.app) : t.island.microphoneInUse(hud.app))
    : "";

  return createPortal(
    <div
      className="island-lights"
      data-place={place}
      data-hud={shownHud?.kind}
      data-muted={volume.muted || undefined}
      style={{ "--volume-level": volume.level } as CSSProperties}
    >
      <div className="island-lights__bloom" aria-hidden="true" />
      <div className="island-lights__hud" aria-hidden="true">
        {shownHud?.kind === "privacy" ? (
          <>
            <span className="island-lights__badge" data-device={shownHud.device}>
              {shownHud.device === "camera" ? <Video size={13} strokeWidth={2.4} /> : <Mic size={13} strokeWidth={2.4} />}
            </span>
            <span className="island-lights__app">{shownHud.app}</span>
            <span className="island-lights__what">
              {shownHud.device === "camera" ? t.island.privacyCamera : t.island.privacyMicrophone}
            </span>
          </>
        ) : (
          <>
            <VolumeGlyph volume={volume} />
            <span className="island-lights__track"><span className="island-lights__fill" /></span>
            <span className="island-lights__value">{Math.round(volume.level * 100)}</span>
          </>
        )}
      </div>
      <div className="island-lights__lip" aria-hidden="true"><span className="island-lights__fill" /></div>
      <div className="island-lights__privacy" data-on={capturing.microphone || capturing.camera || undefined} aria-hidden="true">
        {capturing.camera && <span className="island-lights__dot" data-device="camera" />}
        {capturing.microphone && <span className="island-lights__dot" data-device="microphone" />}
      </div>
      <span className="island-lights__sr" role="status">{announcement}</span>
    </div>,
    host,
  );
}

function VolumeGlyph({ volume }: { volume: SystemVolume }) {
  const Glyph = volume.muted || volume.level === 0 ? VolumeX : volume.level < 0.34 ? Volume : volume.level < 0.67 ? Volume1 : Volume2;
  return <Glyph className="island-lights__glyph" size={15} strokeWidth={2.2} />;
}
