import { useEffect, useRef } from "react";

const SPACE_OWNERS = "input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='menu'], [role='menuitem'], [role='menuitemradio']";

/** Typing and the play-mode menu keep Space for themselves. */
function keepsSpace(event: KeyboardEvent) {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.isComposing) return true;
  return event.target instanceof Element && event.target.closest(SPACE_OWNERS) !== null;
}

function isSpace(event: KeyboardEvent) {
  return event.code === "Space" || event.key === " ";
}

/**
 * Vibe Island fork: Space plays or pauses while the music page is open, as in a media player.
 * The island holds the keyboard focus while the cursor rests on it (src-tauri/src/island/focus.rs).
 * Space on a focused button is taken too, so it never presses that button (next, previous…) instead.
 */
export function useSpacePlayPause(enabled: boolean, onPlayPause: (() => void) | undefined) {
  const latest = useRef(onPlayPause);
  useEffect(() => {
    latest.current = onPlayPause;
  });
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isSpace(event) || keepsSpace(event)) return;
      event.preventDefault();
      if (!event.repeat) latest.current?.();
    };
    // A button activates on Space's keyup; cancelling it there as well keeps the press to one action.
    const onKeyUp = (event: KeyboardEvent) => {
      if (isSpace(event) && !keepsSpace(event)) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [enabled]);
}
