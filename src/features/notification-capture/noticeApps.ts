/**
 * Vibe Island fork: the apps and sites whose notifications people outside China care about, named
 * and drawn as a small letter tile (not their logo). A notice is matched by its app id, then by
 * words in its text: a browser's notice ends with the site's address, a phone app mirrored by Phone
 * Link names the app.
 */
export type NoticeApp = {
  name: string;
  /** One or two letters on the tile. */
  letters: string;
  /** Tile colour and letter colour. */
  tile: string;
  ink: string;
  /** Lower-case words in the app id or the notice's text that mean this app. */
  words: readonly string[];
  /** Words that only count in the app id (a WhatsApp chat may well mention "Gmail"). */
  ids?: readonly string[];
};

export const NOTICE_APPS: readonly NoticeApp[] = [
  { name: "Mercado Libre", letters: "ML", tile: "#ffe600", ink: "#2d3277", words: ["mercadolibre", "mercado libre", "mercadopago", "mercado pago"] },
  { name: "Tienda Nube", letters: "TN", tile: "#22305c", ink: "#ffffff", words: ["tiendanube", "tienda nube", "nuvemshop"] },
  { name: "WhatsApp", letters: "W", tile: "#25d366", ink: "#ffffff", words: ["whatsapp"] },
  { name: "Gmail", letters: "M", tile: "#ea4335", ink: "#ffffff", words: ["mail.google.com", "gmail"] },
  { name: "Outlook", letters: "O", tile: "#0f6cbd", ink: "#ffffff", words: ["outlook.live.com", "outlook.office.com"], ids: ["outlook"] },
  { name: "Telegram", letters: "T", tile: "#2aabee", ink: "#ffffff", words: ["web.telegram.org"], ids: ["telegram"] },
  { name: "Instagram", letters: "IG", tile: "#d62976", ink: "#ffffff", words: ["instagram"] },
  { name: "Messenger", letters: "M", tile: "#0866ff", ink: "#ffffff", words: ["messenger.com"], ids: ["messenger", "facebook.317180b0bb486"] },
  { name: "Discord", letters: "D", tile: "#5865f2", ink: "#ffffff", words: ["discord.com"], ids: ["discord"] },
  { name: "Slack", letters: "S", tile: "#4a154b", ink: "#ffffff", words: ["app.slack.com"], ids: ["slack"] },
  { name: "Teams", letters: "T", tile: "#5b5fc7", ink: "#ffffff", words: ["teams.microsoft.com"], ids: ["msteams", "teams"] },
  { name: "Thunderbird", letters: "TB", tile: "#0a84ff", ink: "#ffffff", words: [], ids: ["thunderbird"] },
  { name: "Signal", letters: "S", tile: "#3a76f0", ink: "#ffffff", words: [], ids: ["signal"] },
  // Jarvis (tools/jarvis) answers through the webhook plugin; matched by that name only, never captured.
  { name: "Jarvis", letters: "J", tile: "#d97757", ink: "#ffffff", words: [] },
];

/** The app a notice comes from, by its app id first and then by its text; null when unknown. */
export function noticeAppFor(appId: string, text: string): NoticeApp | null {
  const id = appId.toLowerCase();
  const byId = NOTICE_APPS.find((app) => [...(app.ids ?? []), ...app.words].some((word) => id.includes(word)));
  if (byId) return byId;
  const lower = text.toLowerCase();
  return NOTICE_APPS.find((app) => app.words.some((word) => lower.includes(word))) ?? null;
}

/** The app a notice names by name, for a notice already turned into a preview. */
export function noticeAppNamed(name: string): NoticeApp | null {
  return NOTICE_APPS.find((app) => app.name === name) ?? null;
}

/** Phone Link, which mirrors the phone's notifications (WhatsApp, Instagram, the shops' apps). */
export const PHONE_LINK_ID = "Microsoft.YourPhone_8wekyb3d8bbwe!App";
/** WhatsApp's Windows app from the Microsoft Store. */
export const WHATSAPP_DESKTOP_ID = "5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App";

/**
 * Apps whose every notification is worth catching: browsers (a site only notifies once allowed),
 * mail, chat and Phone Link. Matched against the app ids Windows has seen notify.
 */
const CAPTURED_APP = /^(chrome|msedge|firefox|brave|opera)|whatsapp|yourphone|telegram|discord|slack|msteams|outlook|thunderbird|instagram|messenger|facebook\.317180b0bb486|signal/i;

export function isCapturedApp(appId: string) {
  return CAPTURED_APP.test(appId);
}
