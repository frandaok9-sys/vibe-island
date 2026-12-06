import { useEffect } from "react";

/** Listens to a Tauri event for the component's life; a plain browser (Vite) only logs. */
export function useEventListen(subscribe: () => Promise<() => void>, label: string) {
  useEffect(() => {
    let didCancel = false;
    let unlisten: (() => void) | null = null;
    void subscribe()
      .then((next) => { if (didCancel) next(); else unlisten = next; })
      .catch((error: unknown) => console.error(`[${label}]`, error));
    return () => { didCancel = true; unlisten?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- subscribes once
  }, []);
}
