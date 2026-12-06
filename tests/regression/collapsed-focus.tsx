// Vibe Island fork: the Dots focus round in the collapsed bar (CollapsedFocus.tsx). The webhook
// plugin's reserved task "dots-foco" is counted down in a slot of its own, is not listed as an
// agent session, opens Dots on click and leaves when the round pauses, ends or a notice shows.
// pnpm dev, then open /tests/regression/collapsed-focus.html (?hold=1 keeps the pill for visual QA).
import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { emit } from "@tauri-apps/api/event";
import "../../src/styles/tokens.css";
import "../../src/styles/base.css";
import { I18nProvider, LOCALE_STORAGE_KEY } from "../../src/i18n";
import { PLUGINS_EVENT, type PluginsSnapshot } from "../../src/features/plugins/api";
import { usePlugins } from "../../src/features/plugins";
import { pluginSessions } from "../../src/features/agent-status/pluginSessions";
import { CollapsedFocus } from "../../src/windows/island/CollapsedFocus";
import { pluginMock } from "./settingsMocks";

Object.assign(globalThis, { isTauri: true, IS_REACT_ACT_ENVIRONMENT: true });
const savedLocale = localStorage.getItem(LOCALE_STORAGE_KEY);
localStorage.setItem(LOCALE_STORAGE_KEY, "es");
const hold = new URLSearchParams(location.search).has("hold");
const session = (id: string, title: string, status: "running" | "completed", cwd: string | null) =>
  ({ id, title, cwd, status, updatedAt: Date.now(), action: `open:task:${id}` });
const build = { ...session("build", "Compilar", "running", "C:\dev\proyecto") };
let sessions = [build];
const actions: string[] = [];
pluginMock.handle = (command, args) => {
  if (command === "get_plugins") return {
    registry: { developerMode: true, indexUrl: "", installed: { "island-webhook": { enabled: true, manifest: { id: "island-webhook", name: { en: "Webhook", "zh-CN": "Webhook" } } } } },
    live: { "island-webhook": { status: "running", quota: [], sessions, notifications: [] } },
  } as unknown as PluginsSnapshot;
  if (command === "run_plugin_action") { actions.push(`${String(args.id)}:${String(args.action)}`); return null; }
  return undefined;
};

const messages: string[] = [];
const check = (condition: unknown, label: string) => {
  if (!condition) throw new Error(label);
  messages.push(`PASS ${label}`);
};
const wait = (ms = 80) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });
const report = async (next: typeof sessions) => { sessions = next; await act(async () => { await emit(PLUGINS_EVENT); }); await wait(); };
const pill = () => document.querySelector<HTMLButtonElement>(".island-focus");
let listed: string[] = [];
function Probe({ hidden }: { hidden: boolean }) {
  listed = pluginSessions(usePlugins(), 24, Date.now()).map((item) => item.sessionId);
  return <CollapsedFocus animate={false} active hidden={hidden} />;
}
const root = createRoot(document.getElementById("root")!);
const render = (hidden = false) => act(async () => root.render(<StrictMode><I18nProvider><Probe hidden={hidden} /></I18nProvider></StrictMode>));

try {
  await render();
  await wait();
  check(!pill() && listed.join() === "island-webhook/build", "Without a round there is no pill, and ordinary webhook tasks are listed");

  const endsAt = Date.now() + 25 * 60_000;
  await report([build, session("dots-foco", "Escribir la ficha", "running", `fin=${endsAt};total=${25 * 60_000};tipo=foco`)]);
  check(pill()?.classList.contains("island-focus--focus") && /^2[45]:\d\d$/.test(pill()!.textContent ?? ""), `A running round shows its countdown (${pill()?.textContent})`);
  check(pill()?.getAttribute("aria-label") === "Foco: Escribir la ficha" && pill()?.title === "Escribir la ficha", "The pill is named after the intention");
  check(listed.join() === "island-webhook/build", "The round is not listed as an agent session");
  check(pill()!.closest(".island__status-slot") && pill()!.getBoundingClientRect().height <= 20, "It sits in a status slot of its own, as tall as the timer pill");
  await act(async () => { pill()!.click(); });
  check(actions.join() === "island-webhook:open:task:dots-foco", "A click opens Dots through the webhook's action");
  if (hold) throw new Error("hold=1: left on screen for visual QA");

  await render(true);
  check(!pill(), "A notice or an alert in the bar hides the countdown");
  await render();
  await report([build, session("dots-foco", "Estirar", "running", `fin=${Date.now() + 5 * 60_000};total=${5 * 60_000};tipo=descanso`)]);
  check(pill()?.classList.contains("island-focus--break") && pill()?.getAttribute("aria-label") === "Descanso: Estirar" && /^[45]:\d\d$|^0[45]:\d\d$/.test(pill()!.textContent ?? ""), "A break is counted down as a break");
  await report([build, session("dots-foco", "Foco", "completed", null)]);
  check(!pill(), "Pausing or finishing the round removes the pill");
  await report([build, session("dots-foco", "Casi", "running", `fin=${Date.now() + 250};total=60000;tipo=foco`)]);
  check(pill(), "A round about to end still shows");
  await wait(450);
  check(!pill(), "The pill leaves on its own when the time is up, without waiting for Dots");

  await act(async () => root.unmount());
  document.getElementById("results")!.textContent = [...messages, "ALL PASS"].join("\n");
  document.documentElement.dataset.testResult = "passed";
} catch (error) {
  document.getElementById("results")!.textContent = [...messages, `FAIL ${String(error)}`].join("\n");
  document.documentElement.dataset.testResult = hold ? "passed" : "failed";
} finally {
  if (savedLocale === null) localStorage.removeItem(LOCALE_STORAGE_KEY); else localStorage.setItem(LOCALE_STORAGE_KEY, savedLocale);
}
