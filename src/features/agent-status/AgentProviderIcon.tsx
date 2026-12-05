import claudeCodeIcon from "../../assets/brands/claude-code.png";
import codexIcon from "../../assets/brands/codex.webp";
import deepseekIcon from "../../assets/brands/deepseek.png";
import workbuddyIcon from "../../assets/brands/workbuddy.png";
import cursorIcon from "../../assets/brands/cursor.svg";
import kimiCodeIcon from "../../assets/brands/kimi-code.svg";
import hermesIcon from "../../assets/brands/hermes.svg";
import zcodeIcon from "../../assets/brands/zcode.svg";
import codebuddyIcon from "../../assets/brands/codebuddy.svg";
import antigravityIcon from "../../assets/brands/antigravity.svg";
import relayIcon from "../../assets/plugins/relay.svg";
import claudeGlyph from "../../assets/brands/marks/claude.svg";
import codexGlyph from "../../assets/brands/marks/codex.svg";
import type { AgentProvider } from "./api";
import { Puzzle } from "lucide-react";
import type { CSSProperties } from "react";
import "./AgentProviderIcon.css";

/** Each source's own app tile; DSH uses DeepSeek's mark on a light tile, as its desktop app does. */
const PROVIDER_ICONS: Record<Exclude<AgentProvider, "plugin">, string> = {
  claudeCode: claudeCodeIcon,
  codex: codexIcon,
  dsh: deepseekIcon,
  workbuddy: workbuddyIcon,
  cursor: cursorIcon,
  kimiCode: kimiCodeIcon,
  hermes: hermesIcon,
  zcode: zcodeIcon,
  codebuddy: codebuddyIcon,
  antigravity: antigravityIcon,
  relay: relayIcon,
};

/**
 * Vibe Island fork: Claude and Codex as their bare mark in the text colour, not a coloured app
 * tile, so they sit in the black island like the other line icons.
 */
const GLYPHS: Partial<Record<AgentProvider, string>> = { claudeCode: claudeGlyph, codex: codexGlyph };

export function AgentProviderIcon({ provider, size = 16 }: { provider: AgentProvider; size?: number }) {
  if (provider === "plugin") return <Puzzle size={size} aria-hidden="true" />;
  const glyph = GLYPHS[provider];
  if (glyph) return <span className={`agent-provider-icon agent-provider-icon--${provider} agent-provider-icon--glyph`} aria-hidden="true"
    style={{ width: size, height: size, "--agent-glyph": `url("${glyph}")` } as CSSProperties} />;
  return (
    <img
      className={`agent-provider-icon agent-provider-icon--${provider}`}
      src={PROVIDER_ICONS[provider]}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      draggable={false}
    />
  );
}
