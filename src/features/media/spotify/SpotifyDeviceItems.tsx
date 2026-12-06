import { useEffect, useState } from "react";
import { Check, Laptop, MonitorSpeaker, Smartphone, Speaker, Tv } from "lucide-react";
import { useTranslation } from "../../../i18n";
import { getSpotifyDevices, transferSpotify, type SpotifyDevice } from "./api";
import { spotifyErrorText } from "./errorText";
import "./Spotify.css";

function DeviceIcon({ kind }: { kind: string }) {
  const Icon = /computer/i.test(kind) ? Laptop : /smartphone|tablet/i.test(kind) ? Smartphone
    : /tv|castvideo/i.test(kind) ? Tv : /speaker|audio|avr|stb/i.test(kind) ? Speaker : MonitorSpeaker;
  return <Icon size={16} strokeWidth={2} />;
}

/**
 * The Spotify Connect devices, as items of the play-mode menu: the one playing now ticked, a
 * click on another moves playback there. Asked for each time the menu opens, never polled.
 */
export function SpotifyDeviceItems({ onDone }: { onDone: () => void }) {
  const text = useTranslation().spotify;
  const [devices, setDevices] = useState<SpotifyDevice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSpotifyDevices()
      .then((list) => { if (!cancelled) setDevices(list ?? []); })
      .catch((failure: unknown) => { if (!cancelled) setError(String(failure)); });
    return () => { cancelled = true; };
  }, []);

  const move = (device: SpotifyDevice) => {
    if (device.active) return onDone();
    setMoving(device.id);
    setError(null);
    transferSpotify(device.id)
      .then(onDone)
      .catch((failure: unknown) => setError(String(failure)))
      .finally(() => setMoving(null));
  };

  const note = error ? spotifyErrorText(text, error) : !devices ? text.devicesLoading : devices.length === 0 ? text.devicesEmpty : null;
  return (
    <>
      <div className="music-mode-menu__divider" role="separator" />
      <div className="spotify-devices__label" aria-hidden="true">{text.playOn}</div>
      {devices?.map((device) => (
        <button
          key={device.id}
          className="music-mode-menu__item"
          type="button"
          role="menuitemradio"
          aria-checked={device.active}
          aria-busy={moving === device.id}
          aria-label={`${text.playOn} ${device.name}`}
          disabled={device.restricted || Boolean(moving)}
          title={device.restricted ? text.restricted : undefined}
          onClick={() => move(device)}
        >
          <DeviceIcon kind={device.kind} />
          <span className="spotify-devices__name">{device.name}</span>
          {device.active && <Check className="music-mode-menu__check" size={14} strokeWidth={2.25} />}
        </button>
      ))}
      {note && <p className={`spotify-devices__note${error ? " spotify-devices__note--error" : ""}`} role={error ? "alert" : "status"}>{note}</p>}
    </>
  );
}
