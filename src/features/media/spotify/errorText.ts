import type { SpotifyErrorCode, SpotifyText } from "../../../i18n/sections/spotify";

/** The sentence for an error the backend reported as `spotify:<code>`. */
export function spotifyErrorText(text: SpotifyText, error: string) {
  const code = error.startsWith("spotify:") ? error.slice("spotify:".length) : "";
  return code in text.errors ? text.errors[code as SpotifyErrorCode] : text.errors.network;
}
