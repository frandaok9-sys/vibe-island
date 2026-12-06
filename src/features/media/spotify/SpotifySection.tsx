import { useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { SettingsGroup } from "../../../components/settings/SettingsGroup";
import { SettingsRow } from "../../../components/settings/SettingsRow";
import { SettingsInput } from "../../../components/settings/SettingsInput";
import { SettingsLinkButton } from "../../../components/settings/SettingsLinkButton";
import { useTranslation } from "../../../i18n";
import { cancelSpotifyConnect, connectSpotify, disconnectSpotify } from "./api";
import { spotifyErrorText } from "./errorText";
import { useSpotifyStatus } from "./useSpotify";

const DASHBOARD = "https://developer.spotify.com/dashboard";
const REDIRECT_URI = "http://127.0.0.1:47325/callback";
const CLIENT_ID = /^[0-9a-f]{32}$/i;

/**
 * Settings → Music → Spotify: the Client ID of the user's own developer app and the account it
 * was allowed by. Connecting opens Spotify's consent page in the browser; nothing else is asked.
 */
export function SpotifySection() {
  const t = useTranslation();
  const text = t.spotify.settings;
  const [status, setStatus] = useSpotifyStatus();
  // Null until the user types: the field then shows the saved Client ID.
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clientId = (draft ?? status?.clientId ?? "").trim();
  const waiting = busy || Boolean(status?.connecting);
  const connected = Boolean(status?.connected);

  const run = async (action: () => Promise<typeof status>) => {
    setBusy(true);
    setError(null);
    try {
      setStatus(await action());
      setDraft(null);
    } catch (failure) {
      if (String(failure) !== "spotify:cancelled") setError(String(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsGroup
      title="Spotify"
      footer={error ? <span role="alert">{spotifyErrorText(t.spotify, error)}</span> : <>
        {text.steps(status?.redirectUri ?? REDIRECT_URI)}{" "}
        <SettingsLinkButton onClick={() => { void openUrl(DASHBOARD).catch(() => {}); }}>{text.dashboard}</SettingsLinkButton>
      </>}
    >
      <SettingsRow
        title={text.clientId}
        description={text.clientIdHint}
        control={waiting ? (
          <SettingsLinkButton onClick={() => { void cancelSpotifyConnect().catch(() => {}); }}>{text.cancel}</SettingsLinkButton>
        ) : (
          <SettingsLinkButton disabled={!CLIENT_ID.test(clientId)} onClick={() => { void run(() => connectSpotify(clientId)); }}>
            {connected ? text.reconnect : text.connect}
          </SettingsLinkButton>
        )}
      >
        <SettingsInput
          monospace
          aria-label={text.clientId}
          autoComplete="off"
          value={draft ?? status?.clientId ?? ""}
          placeholder={text.clientIdPlaceholder}
          maxLength={64}
          disabled={waiting}
          onChange={(event) => setDraft(event.target.value)}
        />
      </SettingsRow>
      <SettingsRow
        title={text.account}
        description={waiting ? text.waiting : connected ? text.connectedAs(status?.account ?? null) : text.notConnected}
        control={connected && !waiting && (
          <SettingsLinkButton tone="danger" onClick={() => { void run(disconnectSpotify); }}>{text.disconnect}</SettingsLinkButton>
        )}
      />
    </SettingsGroup>
  );
}
