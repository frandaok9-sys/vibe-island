import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { clamp } from "../../utils/number";
import { listenIslandHover } from "./api";

/**
 * Moves the liquid-glass highlight with the pointer, at most once per frame. Vibe Island fork: the
 * light shows only while the pointer is over the island (`data-glass-pointer`) and fades out where
 * it was when the pointer leaves, rather than resting on a fixed spot. The native hover event also
 * clears it: once the cursor leaves, the window lets clicks through and may never see a pointerleave.
 */
export function useGlassPointer(isLiquidGlass: boolean) {
  const glassFrameRef = useRef<number | null>(null);
  const islandRef = useRef<HTMLElement | null>(null);

  useEffect(
    () => () => {
      if (glassFrameRef.current !== null) {
        window.cancelAnimationFrame(glassFrameRef.current);
      }
    },
    [],
  );

  const hideLight = useCallback(() => {
    if (glassFrameRef.current !== null) {
      window.cancelAnimationFrame(glassFrameRef.current);
      glassFrameRef.current = null;
    }
    islandRef.current?.removeAttribute("data-glass-pointer");
  }, []);

  useEffect(() => {
    if (!isLiquidGlass) return;
    let cancelled = false;
    let stop: (() => void) | null = null;
    void listenIslandHover((inside) => { if (!inside) hideLight(); })
      .then((unlisten) => { if (cancelled) unlisten(); else stop = unlisten; })
      .catch(() => {});
    return () => {
      cancelled = true;
      stop?.();
      hideLight();
    };
  }, [isLiquidGlass, hideLight]);

  const handleGlassPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (
        !isLiquidGlass ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        glassFrameRef.current !== null
      ) {
        return;
      }

      const island = event.currentTarget;
      islandRef.current = island;
      const rect = island.getBoundingClientRect();
      const pointerX = clamp((event.clientX - rect.left) / rect.width, 0, 1);
      const pointerY = clamp((event.clientY - rect.top) / rect.height, 0, 1);

      glassFrameRef.current = window.requestAnimationFrame(() => {
        glassFrameRef.current = null;
        island.style.setProperty("--glass-pointer-x", `${pointerX * 100}%`);
        island.style.setProperty("--glass-pointer-y", `${pointerY * 100}%`);
        island.setAttribute("data-glass-pointer", "");
      });
    },
    [isLiquidGlass],
  );

  const resetGlassPointer = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (!isLiquidGlass) {
        return;
      }
      islandRef.current = event.currentTarget;
      hideLight();
    },
    [isLiquidGlass, hideLight],
  );

  return { handleGlassPointerMove, resetGlassPointer };
}
