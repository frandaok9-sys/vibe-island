import { useRef, type CSSProperties, type ReactNode } from "react";
import { Archive, ArrowDownUp, Bell, Bot, CircleMinus, RotateCcw, Settings } from "lucide-react";
import claudeGlyph from "../../assets/brands/marks/claude.svg";
import { useTranslation } from "../../i18n";
import { PageButtonContent } from "./PageButtonContent";
import { PAGE_ICONS } from "./pageIcons";
import { usePageButtonLabels } from "./usePageButtonLabels";
import type { PageButtonStyle, PageDot } from "./types";
import "./AgentPagePreview.css";

/** Product names, the same in every language. */
const SAMPLE_MODEL = "Opus 5.5 · Xhigh";
const SAMPLE_TOOL = "PowerShell";
/** Percent used of the 5-hour and 7-day windows, drawn as the island's bars (QuotaBars.tsx). */
const SAMPLE_QUOTAS = [
  { agent: "claude", name: "Claude", windows: [16, 59] },
  { agent: "codex", name: "Codex", windows: [7, 8] },
] as const;
const SAMPLE_TOOL_DETAIL = "pnpm verify";
const HEADER_BUTTONS = [Settings, Bell, RotateCcw, CircleMinus];
const LABELED_HEADER_BUTTONS = [ArrowDownUp, Settings, CircleMinus];

/** Claude's bare mark in the text colour, as the island draws it (AgentProviderIcon GLYPHS). */
function ClaudeIcon() {
  return <span className="agent-page-preview__provider" aria-hidden="true" style={{ "--agent-glyph": `url("${claudeGlyph}")` } as CSSProperties} />;
}

function Row({ light, project, title, status, model, below }: {
  light: "needs" | "your-turn" | "done";
  project: string;
  title: string;
  status: string;
  model?: string;
  /** The working line under the title, on a session mid-turn. */
  below?: ReactNode;
}) {
  return (
    <span className={`agent-page-preview__row agent-page-preview__row--${light}`}>
      <span className="agent-page-preview__dot" />
      <span className="agent-page-preview__main">
        <span className="agent-page-preview__heading">
          <span className="agent-page-preview__title">{project} · {title}</span>
          {model && <span className="agent-page-preview__model">{model}</span>}
          <span className="agent-page-preview__status">{status}</span>
          <ClaudeIcon />
          <Archive className="agent-page-preview__archive" size={9} strokeWidth={2} />
        </span>
        {below}
      </span>
    </span>
  );
}

/**
 * The expanded island in the appearance preview, drawn small: the header (Agent light, page dots,
 * window buttons), the quota rings and the Agent page's list view, laid out as on the island
 * (IslandHeader, AgentQuotaRings, AgentSessionsPanel) with sample sessions.
 */
export function AgentPagePreview({ pageOrder, pageButtonStyle }: { pageOrder: PageDot[]; pageButtonStyle: PageButtonStyle }) {
  const t = useTranslation();
  const showIcons = pageButtonStyle !== "capsule";
  const labeled = pageButtonStyle === "iconLabel";
  const dotsRef = useRef<HTMLSpanElement>(null);
  const labelRowProps = usePageButtonLabels(dotsRef, labeled, "agents");
  const pageClass = labeled ? "agent-page-preview__page agent-page-preview__page--icon-label" : "agent-page-preview__page";
  const { sessions } = t.settings.appearance.preview;
  const { phase } = t.agent;
  const { justNow, minutesAgo, yourTurn } = t.agent.sessions;
  return (
    <div className="agent-page-preview" aria-hidden="true">
      <span className={labeled ? "agent-page-preview__header agent-page-preview__header--icon-label" : "agent-page-preview__header"}>
        {!labeled && (showIcons
          ? <Bot className="agent-page-preview__light" size={16} strokeWidth={1.5} absoluteStrokeWidth />
          : <span className="agent-page-preview__light agent-page-preview__light--capsule" />)}
        <span
          className={labeled ? "agent-page-preview__dots agent-page-preview__dots--icon-label" : "agent-page-preview__dots"}
          ref={dotsRef}
          {...labelRowProps}
        >
          {labeled && (
            <span className={`${pageClass} agent-page-preview__page--agents`} data-page-button="agents" data-page-button-current="">
              <PageButtonContent icon={<Bot size={16} strokeWidth={1.5} absoluteStrokeWidth />} label={t.island.agentPage} />
            </span>
          )}
          {pageOrder.map((page) => {
            const Icon = PAGE_ICONS[page];
            return (
              <span key={page} className={`${pageClass} agent-page-preview__page--${page}`} data-page-button={labeled ? page : undefined}>
                {showIcons ? <PageButtonContent
                  icon={<Icon size={16} strokeWidth={1.5} absoluteStrokeWidth />}
                  label={labeled ? t.island.pageNames[page] : undefined}
                /> : <span />}
              </span>
            );
          })}
          {labeled && (
            <span className={`${pageClass} agent-page-preview__page--messages`} data-page-button="qq">
              <PageButtonContent icon={<Bell size={16} strokeWidth={1.5} absoluteStrokeWidth />} label={t.messages.title} />
            </span>
          )}
        </span>
        <span className="agent-page-preview__buttons">
          {(labeled ? LABELED_HEADER_BUTTONS : HEADER_BUTTONS).map((Icon, index) => (
            <span key={index} className="agent-page-preview__button"><Icon size={10} strokeWidth={2} /></span>
          ))}
        </span>
      </span>

      <span className="agent-page-preview__usage">
        {SAMPLE_QUOTAS.map(({ agent, name, windows }) => (
          <span key={agent} className={`agent-page-preview__quota agent-page-preview__quota--${agent}`}>
            <b>{name}</b>
            {windows.map((used, index) => (
              <span key={index} className="agent-page-preview__window">
                {index === 0 ? t.agent.usage.fiveHour : t.agent.usage.sevenDay}
                <span className="agent-page-preview__bar"><span style={{ width: `${used}%` }} /></span>
                {used}%
              </span>
            ))}
          </span>
        ))}
      </span>

      <span className="agent-page-preview__list">
        <Row
          light="needs"
          {...sessions.needs}
          status={`${phase.waiting} · ${justNow}`}
          model={SAMPLE_MODEL}
          below={(
            <span className="agent-page-preview__tool">
              <span className="agent-page-preview__tool-name">{SAMPLE_TOOL}</span> {SAMPLE_TOOL_DETAIL}
            </span>
          )}
        />
        <Row light="your-turn" {...sessions.yourTurn} status={`${yourTurn} · ${justNow}`} />
        <Row light="done" {...sessions.done} status={minutesAgo(16)} />
      </span>
    </div>
  );
}
