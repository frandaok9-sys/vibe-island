import type { LucideIcon } from "lucide-react";
import { NotebookBatteryIcon } from "../battery/NotebookBatteryIcon";
import { BellGlyph, ClipboardGlyph, FolderGlyph, HourglassGlyph, MusicGlyph, TodoGlyph, TranslateGlyph } from "./pageGlyphs";
import type { PageDot } from "./types";

/** Vibe Island fork: solid one-colour glyphs (pageGlyphs.tsx) instead of lucide's outlines. */
export const PAGE_ICONS: Record<PageDot, LucideIcon> = {
  todo: TodoGlyph,
  music: MusicGlyph,
  clipboard: ClipboardGlyph,
  shelf: FolderGlyph,
  translation: TranslateGlyph,
  // The notebook battery keeps the mark its card and its settings entry use; the plain cell
  // outline belongs to "设备电量与音频".
  battery: NotebookBatteryIcon,
  offWorkCountdown: HourglassGlyph,
  history: BellGlyph,
};
