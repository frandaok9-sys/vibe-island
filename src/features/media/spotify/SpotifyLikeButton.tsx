import { Heart } from "lucide-react";
import { useTranslation } from "../../../i18n";
import "./Spotify.css";

/** The heart beside the song: in Liked Songs or not, switched with one click. */
export function SpotifyLikeButton({ liked, busy, onToggle }: { liked: boolean; busy: boolean; onToggle: () => void }) {
  const text = useTranslation().spotify;
  const label = liked ? text.unlike : text.like;
  return (
    <button
      className={`music-icon-button spotify-like-button${liked ? " spotify-like-button--on" : ""}`}
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={liked}
      aria-busy={busy}
      onClick={onToggle}
    >
      <Heart size={17} strokeWidth={1.75} absoluteStrokeWidth fill={liked ? "currentColor" : "none"} aria-hidden="true" />
    </button>
  );
}
