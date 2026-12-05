import type { MessagePreview } from "../messages/messagePreview";
import type { Captured } from "./api";

/** Sites whose browser notices the island names (Vibe Island fork); matched in the notice's text. */
const SITES: ReadonlyArray<{ name: string; words: readonly string[] }> = [
  { name: "Mercado Libre", words: ["mercadolibre", "mercado libre", "mercadopago", "mercado pago"] },
  { name: "Tienda Nube", words: ["tiendanube", "tienda nube", "nuvemshop"] },
];

/** Words a Chrome rule keeps notices for: the sites above. */
export const SITE_WORDS: readonly string[] = SITES.flatMap(({ words }) => words);

/** A line that is only a web address, as browsers add under a site's notice. */
const ADDRESS_LINE = /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i;

/** Apps whose id says little about them. */
const APP_NAMES: Readonly<Record<string, string>> = { "microsoft.yourphone_8wekyb3d8bbwe!app": "Phone Link" };

function appName(appId: string) {
  const known = APP_NAMES[appId.toLowerCase()];
  if (known) return known;
  const parts = appId.split(/[\\/!]/).filter(Boolean);
  const base = parts[parts.length - 1] ?? appId;
  return base.replace(/\.exe$/i, "").replace(/_[a-z0-9]{13}$/i, "");
}

/**
 * A captured notification as an island preview: the site (or app) as the sender, then its title
 * and text, without the address line a browser adds. Shown with the plugin source's look.
 */
export function capturedNotice(item: Captured): MessagePreview {
  const text = `${item.title}\n${item.body}`.toLowerCase();
  const site = SITES.find(({ words }) => words.some((word) => text.includes(word)))?.name;
  const lines = item.body.split("\n").map((line) => line.trim()).filter((line) => line && !ADDRESS_LINE.test(line));
  const title = site ?? appName(item.appId);
  const body = [item.title.trim(), ...lines].filter((line) => line && line !== title).join(" · ");
  return { source: "plugin", title, body, receivedAt: item.createdAt, captureId: item.id };
}
