import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Mic, ScreenShare, Sun, SunDim, Video, Volume, Volume1, Volume2, VolumeX } from "lucide-react";
import { useTranslation } from "../../i18n";
import { useArtworkTint } from "../../features/media/useArtworkTint";
import { tintOnLight } from "../../features/media/artworkTint";
import {
  getPrivacyInUse, listenPrivacyInUse, listenSystemBrightness, listenSystemVolume,
  type PrivacyInUse, type SystemVolume,
} from "./api";
import { newlyCapturing, NO_PRIVACY_USE, type CaptureDevice } from "./privacyUse";
import type { IslandMode } from "./types";
import "./IslandLights.css";

/** How long the volume or the brightness stays on the island after the last change. */
const LEVEL_HUD_MS = 1400;
/** How long the island names an app that just started capturing. */
const PRIVACY_HUD_MS = 2600;

type Hud = { kind: "volume" } | { kind: "brightness" } | { kind: "privacy"; device: CaptureDevice; app: string };

type Props = {
  mode: IslandMode;
  isTucked: boolean;
  quiet: boolean;
  /** The cover of the music playing now, for the island's ambient colour; null when nothing plays. */
  playingCover: string | null;
};

type Text = ReturnType<typeof useTranslation>;

const DEVICES: Record<CaptureDevice, { Icon: typeof Mic; label: (t: Text) => string; inUse: (t: Text, app: string) => string }> = {
  camera: { Icon: Video, label: (t) => t.island.privacyCamera, inUse: (t, app) => t.island.cameraInUse(app) },
  screen: { Icon: ScreenShare, label: (t) => t.island.privacyScreen, inUse: (t, app) => t.island.screenInUse(app) },
  microphone: { Icon: Mic, label: (t) => t.island.privacyMicrophone, inUse: (t, app) => t.island.microphoneInUse(app) },
};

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
 * Vibe Island fork: light for what happens outside the island. Turning the volume or the
 * brightness fills a bar of light on the closed island (a glow that brightens as it goes up) or on
 * the tucked bar; an app that starts using the microphone, the camera or the screen is named for a
 * moment, and a small light stays on the island's lip while it captures. While music plays, the
 * lower rim takes a faint glow in the cover's colour. Drawn inside the island's surface, above its
 * contents, never catching the cursor; the island's size never changes for it.
 */
export function IslandLights({ mode, isTucked, quiet, playingCover }: Props) {
  const t = useTranslation();
  const [host, setHost] = useState<Element | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [volume, setVolume] = useState<SystemVolume>({ level: 0, muted: false });
  const [brightness, setBrightness] = useState(0);
  const [privacy, setPrivacy] = useState<PrivacyInUse>(NO_PRIVACY_USE);
  const privacyRef = useRef(privacy);
  const hideTimer = useRef<number | undefined>(undefined);
  const coverTint = useArtworkTint(playingCover);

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
    show({ kind: "volume" }, LEVEL_HUD_MS);
  }));

  useListen(() => listenSystemBrightness((next) => {
    setBrightness(next.level);
    show({ kind: "brightness" }, LEVEL_HUD_MS);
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

  // The closed island's own contents step aside while it shows a level or an app's name.
  useEffect(() => {
    const root = document.documentElement;
    if (shownHud && place === "collapsed") root.dataset.islandHud = shownHud.kind;
    else delete root.dataset.islandHud;
    return () => { delete root.dataset.islandHud; };
  }, [shownHud, place]);

  if (!host) return null;
  const level = hud?.kind === "brightness" ? brightness : volume.level;
  const muted = hud?.kind !== "brightness" && volume.muted;
  const capturing = (["camera", "screen", "microphone"] as const).filter((device) => privacy[device].length > 0);
  const style = {
    "--lights-level": level,
    ...(coverTint ? { "--cover-tint": coverTint, "--cover-tint-light": tintOnLight(coverTint) } : {}),
  } as CSSProperties;

  return createPortal(
    <div
      className="island-lights"
      data-place={place}
      data-hud={shownHud?.kind}
      data-muted={muted || undefined}
      data-ambient={(coverTint && !quiet) || undefined}
      style={style}
    >
      <div className="island-lights__ambient" aria-hidden="true" />
      <div className="island-lights__bloom" aria-hidden="true" />
      <div className="island-lights__hud" aria-hidden="true">
        {shownHud?.kind === "privacy" ? (
          <CaptureNotice t={t} device={shownHud.device} app={shownHud.app} />
        ) : (
          <>
            <LevelGlyph kind={hud?.kind === "brightness" ? "brightness" : "volume"} level={level} muted={muted} />
            <span className="island-lights__track"><span className="island-lights__fill" /></span>
            <span className="island-lights__value">{Math.round(level * 100)}</span>
          </>
        )}
      </div>
      <div className="island-lights__lip" aria-hidden="true"><span className="island-lights__fill" /></div>
      <div className="island-lights__privacy" data-on={capturing.length > 0 || undefined} aria-hidden="true">
        {capturing.map((device) => <span key={device} className="island-lights__dot" data-device={device} />)}
      </div>
      <span className="island-lights__sr" role="status">
        {hud?.kind === "privacy" ? DEVICES[hud.device].inUse(t, hud.app) : ""}
      </span>
    </div>,
    host,
  );
}

function CaptureNotice({ t, device, app }: { t: Text; device: CaptureDevice; app: string }) {
  const { Icon, label } = DEVICES[device];
  return (
    <>
      <span className="island-lights__badge" data-device={device}><Icon size={13} strokeWidth={2.4} /></span>
      <span className="island-lights__app">{app}</span>
      <span className="island-lights__what">{label(t)}</span>
    </>
  );
}

function LevelGlyph({ kind, level, muted }: { kind: "volume" | "brightness"; level: number; muted: boolean }) {
  const Glyph = kind === "brightness"
    ? (level < 0.5 ? SunDim : Sun)
    : muted || level === 0 ? VolumeX : level < 0.34 ? Volume : level < 0.67 ? Volume1 : Volume2;
  return <Glyph className="island-lights__glyph" size={15} strokeWidth={2.2} />;
}
