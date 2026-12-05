import type { CSSProperties } from "react";
import { Bell } from "lucide-react";
import type { NoticeApp } from "./noticeApps";
import "./NoticeTile.css";

/** Vibe Island fork: a notice's app as a small rounded tile with its letters, or a bell when unknown. */
export function NoticeTile({ app, size = 30 }: { app: NoticeApp | null; size?: number }) {
  const style = { "--notice-tile-size": `${size}px`, "--notice-tile": app?.tile, "--notice-tile-ink": app?.ink } as CSSProperties;
  return (
    <span className={`notice-tile${app ? "" : " notice-tile--unknown"}`} style={style} aria-hidden="true">
      {app ? app.letters : <Bell size={Math.round(size * 0.5)} strokeWidth={2} />}
    </span>
  );
}
