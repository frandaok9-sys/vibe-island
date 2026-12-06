// Compatibility defaults: keep older profiles' missing fields and reset behaviour stable.
import { DEFAULT_LYRICS_SETTINGS } from "../media/lyrics/lyricsSettings.ts";
import { DEFAULT_BATTERY_PREFERENCES } from "../battery/preferences.ts";
import { DEFAULT_TODO_ICON } from "../todos/index.ts";
import {
  DEFAULT_AGENT_VISIBLE_ROWS, DEFAULT_AUTO_TUCK_RETRACT_DELAY_MS, DEFAULT_CLIPBOARD_VISIBLE_ROWS, DEFAULT_HOVER_COLLAPSE_DELAY_MS,
  DEFAULT_HOVER_EXPAND_DELAY_MS, DEFAULT_ISLAND_CORNER_RADIUS, DEFAULT_MAX_PANEL_HEIGHT, DEFAULT_SHELF_ITEMS, DEFAULT_TASK_TEXT_COLOR,
  AUTO_COLLAPSE_SECONDS, BROWSER_AUTO_TUCK_DELAY_SECONDS, COLLAPSED_ITEMS, COLLAPSED_SLOTS, PAGE_DOTS, TUCK_DELAY_SECONDS, DEFAULT_AUTO_COPY_OTP, GLASS_BLUR, TUCK_EDGE_HEIGHT,
  AGENT_QUOTA_SOURCES, TODO_VISIBLE_ROWS, COLLAPSED_CORNER_RADIUS, COLLAPSED_HEIGHT, COLLAPSED_PADDING, COLLAPSED_WIDTH, ISLAND_FONT_PERCENT,
  TODO_ROTATION_SECONDS, TODO_SCROLL_SPEED, MESSAGE_PREVIEW_SECONDS, MESSAGE_EXPAND_MAX_WIDTH, MESSAGE_EXPAND_MAX_HEIGHT,
  MESSAGE_EXPAND_SECONDS, GAME_NOTICE_SECONDS,
} from "./settingsLimits.ts";
import type { IslandSettings } from "./types";

// normalizeSettings and reset actions keep these fallbacks. New profiles receive
// FIRST_LAUNCH_SETTINGS once, without changing missing fields in older profiles.
export const DEFAULT_SETTINGS: IslandSettings = {
  topEdgeLayoutVersion: 1,
  material: "classic",
  colorScheme: "dark",
  fontFamily: "system",
  localFontFamily: "",
  islandFontPercent: ISLAND_FONT_PERCENT.default,
  pageButtonStyle: "icon",
  glassIntensity: 72,
  glassBlur: GLASS_BLUR.default,
  opacity: 100,
  collapsedScale: 1, // Any other scale resamples the island's text and 1px lines.
  collapsedAutoWidth: true,
  collapsedAutoWidthMin: 280,
  collapsedAutoWidthMax: 340,
  collapsedLyricsWidth: null,
  collapsedWidth: COLLAPSED_WIDTH.default,
  collapsedHeight: COLLAPSED_HEIGHT.default,
  collapsedPadding: COLLAPSED_PADDING.default,
  expandedScale: 1,
  marginY: 0,
  positionLocked: false,
  expandedCtrlDrag: true,
  islandMonitor: "primary",
  islandCornerRadius: DEFAULT_ISLAND_CORNER_RADIUS,
  collapsedCornerRadius: COLLAPSED_CORNER_RADIUS.default,
  islandCornerShape: "squircle",
  islandShape: "notch",
  // Optional top-edge shoulders; on in the Vibe Island fork, so the island flows out of the screen edge.
  topEdgeShoulders: true,
  topEdgeShoulderSize: 10,
  maxPanelHeight: DEFAULT_MAX_PANEL_HEIGHT,
  agentVisibleRows: DEFAULT_AGENT_VISIBLE_ROWS,
  agentHostDisplay: "icon",
  agentSessionView: "list",
  agentSessionSort: "recent",
  agentSessionGroup: "computer",
  agentArchiveMotion: "slide",
  agentCardEffects: "off",
  agentSessionHours: 2,
  agentShowClaudeCode: true,
  agentShowCodex: true,
  agentShowDsh: true,
  agentShowWorkbuddy: true,
  agentShowCursor: true,
  agentShowKimiCode: true,
  agentShowCodeBuddy: true,
  agentShowHermes: true,
  agentShowZcode: true,
  agentShowAntigravity: true,
  agentShowRelay: true,
  agentHideFinished: false,
  // Off unless asked for: the age alone keeps finished rows short.
  agentShowElapsed: false,
  agentShowModel: true,
  agentShowActivity: true,
  agentShowUsage: true,
  agentQuotaSources: [...AGENT_QUOTA_SOURCES],
  agentAlertCompleted: true,
  agentAlertFailed: true,
  agentAlertWaiting: true,
  // Only a finished task, an approval or a question pops up (docs/design/agent.md): a start is
  // the user's own doing, and a wait already announced is not announced again.
  agentAlertStarted: "off",
  agentAlertSeconds: 5,
  agentRemindSeconds: 0,
  agentQuotaAlertPercent: 80,
  taskTextColor: DEFAULT_TASK_TEXT_COLOR,
  pageTextColor: "",
  pulseColor: "#3AE489",
  pulseBrightness: 100,
  islandBackgroundColor: "#000000",
  todoBackgroundColor: "#ffffff",
  showTitle: false,
  showCollapsedText: true,
  showIdleTodoCount: true,
  todoIconStyle: DEFAULT_TODO_ICON,
  customTodoIconSvg: "",
  customTodoIconSvgs: [],
  idleText: "",
  todoPendingDisplay: "pendingCount",
  carryOverIncompleteTodos: true,
  enableTodoReorder: true,
  todoReorderVersion: 1,
  todoTimerEnabled: false,
  rotateTodos: false,
  todoRotationSeconds: TODO_ROTATION_SECONDS.default,
  todoRotationMode: "switch",
  todoScrollSpeed: TODO_SCROLL_SPEED.default,
  messagePreviewSeconds: MESSAGE_PREVIEW_SECONDS.default,
  messageAutoExpand: false,
  messageExpandMaxWidth: MESSAGE_EXPAND_MAX_WIDTH.default,
  messageExpandMaxHeight: MESSAGE_EXPAND_MAX_HEIGHT.default,
  messageExpandSeconds: MESSAGE_EXPAND_SECONDS.default,
  gameShowNotices: false,
  gameNoticeSeconds: GAME_NOTICE_SECONDS.default,
  todoTimerReminder: false,
  todoTimerReminderSound: false,
  scheduledTodoReminders: false,
  autoTuck: true,
  neverAutoTuck: false,
  // Off until chosen: the contributor's version defaulted on, which would tuck every user's island.
  browserAutoTuck: false,
  browserAutoTuckDelaySeconds: BROWSER_AUTO_TUCK_DELAY_SECONDS.default,
  browserAutoTuckClickToOpen: false,
  // On by default to preserve browser auto-tuck's existing collapse-on-leave behavior.
  browserAutoTuckCollapseOnLeave: true,
  tuckStyle: "line",
  tuckEdgeHeight: TUCK_EDGE_HEIGHT.default,
  tuckDelaySeconds: TUCK_DELAY_SECONDS.default,
  autoCollapseSeconds: AUTO_COLLAPSE_SECONDS.default,
  autoTuckRetract: true,
  autoTuckRetractDelayMs: DEFAULT_AUTO_TUCK_RETRACT_DELAY_MS,
  revealOnMessage: true,
  expandTrigger: "hover",
  hoverExpandDelayMs: DEFAULT_HOVER_EXPAND_DELAY_MS,
  hoverCollapseDelayMs: DEFAULT_HOVER_COLLAPSE_DELAY_MS,
  minimizeAction: "tuck",
  tuckedHoverAction: "reveal",
  // Selected activities can pause automatic tucking; each is opt-in.
  keepVisibleWhileAgentRunning: false,
  keepVisibleWhileLyrics: false,
  keepVisibleWhileTodoRunning: false,
  todoEnabled: true,
  ...DEFAULT_BATTERY_PREFERENCES,
  musicEnabled: true,
  musicWaveformPlayingOnly: false,
  // Vibe Island fork: off here (fly-island's behaviour); VIBE_FOCUS_SETTINGS turns it on.
  collapsedSongPeek: false,
  // Off here, where previews grow the island; VIBE_FOCUS_SETTINGS turns it on.
  sideNotices: false,
  musicPageStyle: "classic",
  agentStatusEnabled: true,
  agentTitleEnabled: true,
  collapsedPriority: [...COLLAPSED_ITEMS],
  collapsedShowCover: true,
  collapsedLayout: [...COLLAPSED_SLOTS],
  collapsedHidden: [],
  pageOrder: [...PAGE_DOTS],
  shelfEnabled: true,
  translationEnabled: true,
  translationTarget: "island",
  shelfExpandOnDrop: true,
  shelfAutoCleanupDays: 0,
  shelfRemoveMissing: true,
  shelfRemoveAfterDragOut: false,
  shelfMaxItems: DEFAULT_SHELF_ITEMS,
  shelfDoubleClick: "open",
  shelfShowCount: true,
  ...DEFAULT_LYRICS_SETTINGS,
  mailEnabled: true,
  autoCopyOtp: DEFAULT_AUTO_COPY_OTP,
  gameDoNotDisturb: true,
  gameAutoTuck: false,
  headerWheelPages: false,
  // Clipboard: keep the original four-row island height on first launch.
  clipboardVisibleRows: DEFAULT_CLIPBOARD_VISIBLE_ROWS,
  clipboardHoverPreview: false,
  todoVisibleRows: TODO_VISIBLE_ROWS.default,
  // Clipboard: a separate window is opt-in; pinning that window defaults to on.
  clipboardDetached: false,
  clipboardCloseOnBlur: false,
};

/**
 * Vibe Island fork (2026-12-05): a simpler island. AI (Claude Code), music on the classic cover page
 * and notices stay; to-dos, the file shelf, translation and other AI tools' sessions and quota rings
 * wait until switched on in Settings. Seeded into new profiles and, once, into older ones (storage.ts).
 */
export const VIBE_SIMPLE_SETTINGS: Pick<IslandSettings, "musicPageStyle" | "todoEnabled" | "shelfEnabled"
  | "translationEnabled" | "agentShowCodex" | "agentShowDsh" | "agentShowWorkbuddy" | "agentQuotaSources"> = {
  musicPageStyle: "classic",
  todoEnabled: false,
  shelfEnabled: false,
  translationEnabled: false,
  agentShowCodex: false,
  agentShowDsh: false,
  agentShowWorkbuddy: false,
  agentQuotaSources: ["claudeCode"],
};

/**
 * Vibe Island fork (2026-12-05, second pass): the open island a little smaller, the song only
 * for a moment when it changes rather than the whole time it plays, message previews as a light
 * card beside the island, and QQ-style mail off (the notices page catches Gmail and Outlook).
 */
export const VIBE_FOCUS_SETTINGS: Pick<IslandSettings, "expandedScale" | "collapsedSongPeek" | "sideNotices" | "mailEnabled"> = {
  expandedScale: 0.9, collapsedSongPeek: true, sideNotices: true, mailEnabled: false,
};

/**
 * Vibe Island fork (2026-12-05, third pass): a fuller island. To-dos come back, and the resting
 * light takes Claude's orange (it blinks while Claude thinks, IslandCollapsedBar.css). The clock
 * and weather plugin is installed alongside (initializeDefaults.ts).
 */
export const VIBE_FILL_SETTINGS: Pick<IslandSettings, "todoEnabled" | "pulseColor"> = {
  todoEnabled: true, pulseColor: "#D97757",
};

/**
 * Vibe Island fork (2026-12-05, fourth pass): the "glass sidebar" look the owner showed in a reel,
 * a grey frosted pane over the blurred desktop with lime for what is new or primary
 * (IslandLimeGlass.css). Material: Classic brings back the black island and its cyan.
 */
export const VIBE_GLASS_SETTINGS: Pick<IslandSettings, "material" | "glassBlur" | "glassIntensity"> = {
  material: "frostedGlass", glassBlur: 85, glassIntensity: 100,
};

/**
 * Vibe Island fork (2026-12-06, fifth pass): more tools on the island. The file shelf and the
 * translation page come back; clipboard history and the screenshot and laptop battery plugins
 * are switched on alongside (initializeDefaults.ts). Other AI tools still wait in Settings.
 */
export const VIBE_TOOLS_SETTINGS: Pick<IslandSettings, "shelfEnabled" | "translationEnabled"> = {
  shelfEnabled: true, translationEnabled: true,
};

/**
 * Vibe Island fork (2026-12-06, sixth pass): a lighter island. The frosted glass of the fourth
 * pass copied the desktop behind the island up to 30 times a second and blurred it, which kept
 * a core about a quarter busy with nothing happening; the flat black island draws nothing but
 * itself. Both glass materials stay in Settings > Appearance > Material.
 */
export const VIBE_LEAN_SETTINGS: Pick<IslandSettings, "material"> = { material: "classic" };

/** Owner's preferences (2026-11-27), seeded only into a completely new profile. */
export const FIRST_LAUNCH_SETTINGS: IslandSettings = {
  ...DEFAULT_SETTINGS,
  localFontFamily: "KaiTi",
  // glassIntensity 100 comes with VIBE_GLASS_SETTINGS, for whoever picks a glass material later.
  collapsedScale: 0.92,
  collapsedAutoWidthMin: 240,
  collapsedAutoWidthMax: 275,
  collapsedWidth: 280,
  collapsedHeight: 32,
  collapsedPadding: 15,
  agentSessionGroup: "none",
  todoTimerEnabled: true,
  messageExpandMaxWidth: 560,
  messageExpandMaxHeight: 360,
  todoTimerReminder: true,
  todoTimerReminderSound: true,
  tuckDelaySeconds: 8,
  autoCollapseSeconds: 10,
  expandTrigger: "click",
  keepVisibleWhileAgentRunning: true,
  keepVisibleWhileLyrics: true,
  keepVisibleWhileTodoRunning: true,
  collapsedPriority: ["lyrics", "agent", "todo", "centeredClock"],
  collapsedLayout: ["pulse", "todoIcon", "text", "centeredClock", "music", "mail", "shelf", "clock", "weather", "agents", "battery", "offWorkCountdown"],
  gameDoNotDisturb: false,
  clipboardVisibleRows: 6,
  todoVisibleRows: 6,
  clipboardCloseOnBlur: true,
  ...VIBE_SIMPLE_SETTINGS,
  ...VIBE_FOCUS_SETTINGS,
  ...VIBE_FILL_SETTINGS,
  ...VIBE_GLASS_SETTINGS,
  ...VIBE_TOOLS_SETTINGS,
  ...VIBE_LEAN_SETTINGS,
};
