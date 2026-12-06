import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { AppWindow } from "lucide-react";
import { useTranslation } from "../../i18n";
import { listenWindowPocket, type WindowPocket as Pocket } from "./api";
import { useEventListen } from "./useEventListen";
import "./WindowPocket.css";

/** How long the pocket takes to go back up into the island, let go or left behind. */
const LEAVE_MS = 440;

type Leaving = "away" | "parked";

/**
 * Vibe Island fork: the pocket that hangs under the island while a window is dragged near it
 * (src-tauri/src/island/window_pocket.rs). It comes down out of the island, fills a ring while the
 * cursor rests on it, glows once letting go would keep the window, and is swallowed back up with
 * the window. Drawn only: the stage lets the cursor through here, and the drag is read natively.
 */
export function WindowPocket() {
  const t = useTranslation();
  const [stage, setStage] = useState<HTMLElement | null>(null);
  const [pocket, setPocket] = useState<Pocket | null>(null);
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const [origin, setOrigin] = useState({ left: 0, top: 0, accent: "" });
  const leaveTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    setStage(document.querySelector<HTMLElement>(".stage"));
    return () => window.clearTimeout(leaveTimer.current);
  }, []);

  useEventListen(() => listenWindowPocket((next) => {
    window.clearTimeout(leaveTimer.current);
    if (next.phase === "hidden" || next.phase === "parked") {
      setLeaving(next.phase === "parked" ? "parked" : "away");
      leaveTimer.current = window.setTimeout(() => { setPocket(null); setLeaving(null); }, LEAVE_MS);
      return;
    }
    setLeaving(null);
    setPocket((shown) => ({ ...next, icon: next.icon ?? shown?.icon ?? null }));
  }), "window-pocket");

  // The pocket's place counts from the window's corner; the stage may sit elsewhere in it. Its
  // light is the island's own: lime on the glass island, cyan on the black one.
  const isShown = pocket !== null;
  useLayoutEffect(() => {
    if (!isShown || !stage) return;
    const box = stage.getBoundingClientRect();
    const island = stage.querySelector<HTMLElement>(".island");
    const look = island ? getComputedStyle(island) : null;
    const accent = (look?.getPropertyValue("--vibe-lime") || look?.getPropertyValue("--color-accent") || "").trim();
    setOrigin({ left: box.left, top: box.top, accent });
  }, [isShown, stage]);

  if (!stage || !pocket) return null;
  const phase = leaving === "parked" ? "parked" : pocket.phase;
  const text = phase === "parked" ? t.island.windowPocketParked
    : phase === "armed" ? t.island.windowPocketDrop
    : phase === "full" ? t.island.windowPocketFull(pocket.capacity)
    : t.island.windowPocketHint;
  const style = {
    left: pocket.left - origin.left,
    top: pocket.top - origin.top,
    width: pocket.width,
    height: pocket.height,
    "--pocket-neck": `${pocket.neck}px`,
    "--pocket-hold": `${pocket.holdMs}ms`,
    ...(origin.accent ? { "--pocket-accent": origin.accent } : {}),
  } as CSSProperties;

  return createPortal(
    <div className="window-pocket" data-phase={phase} data-leaving={leaving ?? undefined} style={style} role="status" aria-live="polite">
      <span className="window-pocket__neck" aria-hidden="true" />
      <span className="window-pocket__body">
        <span className="window-pocket__app" aria-hidden="true">
          <svg className="window-pocket__ring" viewBox="0 0 36 36">
            <circle className="window-pocket__track" cx="18" cy="18" r="16.5" />
            <circle className="window-pocket__fill" cx="18" cy="18" r="16.5" pathLength="100" />
          </svg>
          {pocket.icon ? <img src={pocket.icon} alt="" draggable={false} /> : <AppWindow size={16} strokeWidth={2} />}
        </span>
        <span className="window-pocket__text">{text}</span>
      </span>
    </div>,
    stage,
  );
}
