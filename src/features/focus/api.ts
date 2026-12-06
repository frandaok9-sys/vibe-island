import { invoke } from "@tauri-apps/api/core";

/**
 * Vibe Island fork: opens the Dots ask window (src-tauri/src/dots_ask.rs) from the island: as it is,
 * on a conversation (`hilo`), on the conversation a notice is about (`seguir`), on a Dot by name
 * (`dot`) or with a request written in the bar (`p`). Rejects when Dots is not set up.
 */
export const openDotsAsk = (params: { hilo?: string; seguir?: string; dot?: string; p?: string } = {}) =>
  invoke<void>("dots_ask_open", { params });
