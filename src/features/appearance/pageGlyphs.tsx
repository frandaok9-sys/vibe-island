import { forwardRef, type ReactNode } from "react";
import type { LucideIcon, LucideProps } from "lucide-react";

/**
 * Vibe Island fork: solid one-colour glyphs for the page buttons, in the manner of the phone's own
 * symbols (filled shapes, round joins, holes cut out), so they sit on the black island as one set.
 * They take the same props as a lucide icon; stroke props are accepted and ignored.
 */
function glyph(name: string, body: ReactNode) {
  const Glyph = forwardRef<SVGSVGElement, LucideProps>((props, ref) => {
    const { size = 24, className, color, absoluteStrokeWidth, strokeWidth, ...rest } = props;
    void absoluteStrokeWidth;
    void strokeWidth;
    return (
      <svg ref={ref} xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24"
        fill={color ?? "currentColor"} fillRule="evenodd" clipRule="evenodd"
        className={["island-glyph", `island-glyph--${name}`, className].filter(Boolean).join(" ")} {...rest}>
        {body}
      </svg>
    );
  });
  Glyph.displayName = `${name}Glyph`;
  return Glyph as unknown as LucideIcon;
}

/** AI: two sparkles. */
export const AgentGlyph = glyph("agent", <>
  <path d="M10.5 3c.45 3.9 2.6 6.05 6.5 6.5-3.9.45-6.05 2.6-6.5 6.5-.45-3.9-2.6-6.05-6.5-6.5 3.9-.45 6.05-2.6 6.5-6.5Z" />
  <path d="M18 13.6c.2 1.7 1.12 2.62 2.82 2.82-1.7.2-2.62 1.12-2.82 2.82-.2-1.7-1.12-2.62-2.82-2.82 1.7-.2 2.62-1.12 2.82-2.82Z" />
</>);

/** To-dos: a check in a disc. */
export const TodoGlyph = glyph("todo",
  <path d="M12 2.75a9.25 9.25 0 1 1 0 18.5 9.25 9.25 0 0 1 0-18.5Zm-1.4 13.15 6.5-6.5-1.4-1.4-5.1 5.1-2.3-2.3-1.4 1.4 3.7 3.7Z" />);

/** Music: two beamed notes. */
export const MusicGlyph = glyph("music", <>
  <path d="M7.4 6.3 17.7 3.6a.9.9 0 0 1 1.1.87V15.2h-1.7V8.1l-8 2.15v8.25H7.4V6.3Z" />
  <ellipse cx="6.1" cy="18.4" rx="3" ry="2.3" transform="rotate(-18 6.1 18.4)" />
  <ellipse cx="15.8" cy="15.1" rx="3" ry="2.3" transform="rotate(-18 15.8 15.1)" />
</>);

/** Notices: a bell. */
export const BellGlyph = glyph("bell", <>
  <path d="M12 2.6c.7 0 1.25.55 1.25 1.25v.55a6.1 6.1 0 0 1 4.85 5.97v3.9l1.55 2.15c.4.55 0 1.33-.68 1.33H5.03c-.68 0-1.08-.78-.68-1.33L5.9 14.27v-3.9a6.1 6.1 0 0 1 4.85-5.97v-.55c0-.7.55-1.25 1.25-1.25Z" />
  <path d="M9.7 19.1a2.3 2.3 0 0 0 4.6 0Z" />
</>);

/** Messages: a speech bubble with three dots cut out. */
export const BubbleGlyph = glyph("bubble",
  <path d="M5 3.75h14A2.25 2.25 0 0 1 21.25 6v9A2.25 2.25 0 0 1 19 17.25h-6.1l-4.4 3.3c-.5.37-1.2.02-1.2-.6v-2.7H5A2.25 2.25 0 0 1 2.75 15V6A2.25 2.25 0 0 1 5 3.75ZM8 9.3a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Zm4 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Zm4 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Z" />);

/** Clipboard. */
export const ClipboardGlyph = glyph("clipboard",
  <path d="M9 2.75h6c.69 0 1.25.56 1.25 1.25v.5h1.5A2.25 2.25 0 0 1 20 6.75v12A2.25 2.25 0 0 1 17.75 21H6.25A2.25 2.25 0 0 1 4 18.75v-12A2.25 2.25 0 0 1 6.25 4.5h1.5V4c0-.69.56-1.25 1.25-1.25Zm.25 1.5v1.5h5.5v-1.5h-5.5Z" />);

/** File shelf: a folder. */
export const FolderGlyph = glyph("folder",
  <path d="M2.75 7A2.25 2.25 0 0 1 5 4.75h3.9c.6 0 1.17.24 1.6.66l1.34 1.34H19A2.25 2.25 0 0 1 21.25 9v8.75A2.25 2.25 0 0 1 19 20H5a2.25 2.25 0 0 1-2.25-2.25V7Z" />);

/** Translation: a bubble with an "A" cut out. */
export const TranslateGlyph = glyph("translate",
  <path d="M5 3.75h14A2.25 2.25 0 0 1 21.25 6v9A2.25 2.25 0 0 1 19 17.25h-6.1l-4.4 3.3c-.5.37-1.2.02-1.2-.6v-2.7H5A2.25 2.25 0 0 1 2.75 15V6A2.25 2.25 0 0 1 5 3.75Zm6.2 3.3-3 7.4h1.7l.6-1.6h2.99l.6 1.6h1.7l-3-7.4H11.2Zm.8 2.3.9 2.45h-1.8l.9-2.45Z" />);

/** Countdown: an hourglass. */
export const HourglassGlyph = glyph("hourglass",
  <path d="M6.5 2.75h11V4.5c0 2.4-1.4 4.45-3.4 5.8L13 11v2l1.1.7c2 1.35 3.4 3.4 3.4 5.8v1.75h-11V19.5c0-2.4 1.4-4.45 3.4-5.8L11 13v-2l-1.1-.7C7.9 8.95 6.5 6.9 6.5 4.5V2.75Z" />);
