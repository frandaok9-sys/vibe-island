// Vibe Island fork: the Dots focus round in the collapsed bar (CollapsedFocus.tsx). The webhook
// plugin's reserved task "dots-foco" is counted down in a slot of its own, is not listed as an
// agent session, opens the ask window on click, stays while paused and leaves when the round ends
// or a notice shows. A Dot at work (task "dot-<conversation>") has its own beads beside it.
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
import { CollapsedDotsSlots } from "../../src/windows/island/CollapsedDots";
import { pluginMock } from "./settingsMocks";

Object.assign(globalThis, { isTauri: true, IS_REACT_ACT_ENVIRONMENT: true });
const savedLocale = localStorage.getItem(LOCALE_STORAGE_KEY);
localStorage.setItem(LOCALE_STORAGE_KEY, "es");
const hold = new URLSearchParams(location.search).has("hold");
const session = (id: string, title: string, status: "running" | "waiting" | "completed", cwd: string | null) =>
  ({ id, title, cwd, status, updatedAt: Date.now(), action: `open:task:${id}` });
const build = { ...session("build", "Compilar", "running", "C:\dev\proyecto") };
let sessions = [build];
const actions: string[] = [];
let noAskWindow = false;
pluginMock.handle = (command, args) => {
  if (command === "get_plugins") return {
    registry: { developerMode: true, indexUrl: "", installed: { "island-webhook": { enabled: true, manifest: { id: "island-webhook", name: { en: "Webhook", "zh-CN": "Webhook" } } } } },
    live: { "island-webhook": { status: "running", quota: [], sessions, notifications: [] } },
  } as unknown as PluginsSnapshot;
  if (command === "run_plugin_action") { actions.push(`${String(args.id)}:${String(args.action)}`); return null; }
  if (command === "dots_ask_open") {
    if (noAskWindow) throw new Error("dots:not-configured");
    actions.push(`ask:${JSON.stringify(args.params)}`);
    return null;
  }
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
const beads = () => document.querySelector<HTMLButtonElement>(".island-dot");
let listed: string[] = [];
function Probe({ hidden }: { hidden: boolean }) {
  listed = pluginSessions(usePlugins(), 24, Date.now()).map((item) => item.sessionId);
  return <CollapsedDotsSlots animate={false} active hidden={hidden} />;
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
  await wait(20);
  check(actions.join() === "ask:{}", "A click opens the ask window, where the round is paused or finished");
  noAskWindow = true;
  await act(async () => { pill()!.click(); });
  await wait(20);
  check(actions.join() === "ask:{},island-webhook:open:task:dots-foco", "Without the ask window the click opens Dots through the webhook's action");
  noAskWindow = false;
  actions.length = 0;

  await report([build, session("dots-foco", "Escribir la ficha", "waiting", `fin=${endsAt};total=${25 * 60_000};tipo=foco;pausa=${12 * 60_000 + 34_000}`)]);
  check(pill()?.classList.contains("island-focus--paused") && pill()!.textContent === "12:34" && pill()!.getAttribute("aria-label") === "En pausa: Escribir la ficha", `A paused round stays with its time standing still (${pill()?.textContent})`);

  check(!beads(), "No Dot at work, no beads");
  await report([build, session("dot-9e65", "Redactor: escribir la ficha", "running", null)]);
  check(beads()?.getAttribute("aria-label") === "Trabajando: Redactor: escribir la ficha" && beads()!.querySelectorAll("i").length === 3 && beads()!.closest(".island__status-slot"), "A Dot at work shows three beads in a slot of its own");
  check(listed.join() === "island-webhook/build,island-webhook/dot-9e65", "The Dot's turn is still listed as a session");
  await act(async () => { beads()!.click(); });
  await wait(20);
  check(actions.join() === 'ask:{"hilo":"9e65"}', "A click on the beads opens the ask window on that conversation");
  await report([build, session("dot-9e65", "Redactor espera tu revisión", "waiting", null)]);
  check(beads()?.classList.contains("island-dot--waiting") && beads()!.getAttribute("aria-label") === "Espera tu revisión: Redactor espera tu revisión", "A Dot waiting for a review is marked as waiting");
  await report([build, session("dot-9e65", "Redactor: escribir la ficha", "completed", null)]);
  check(!beads(), "The beads leave when the Dot is done");
  if (hold) throw new Error("hold=1: left on screen for visual QA");

  await render(true);
  check(!pill() && !beads(), "A notice or an alert in the bar hides the countdown and the beads");
  await render();
  await report([build, session("dots-foco", "Estirar", "running", `fin=${Date.now() + 5 * 60_000};total=${5 * 60_000};tipo=descanso`)]);
  check(pill()?.classList.contains("island-focus--break") && pill()?.getAttribute("aria-label") === "Descanso: Estirar" && /^[45]:\d\d$|^0[45]:\d\d$/.test(pill()!.textContent ?? ""), "A break is counted down as a break");
  await report([build, session("dots-foco", "Foco", "completed", null)]);
  check(!pill(), "Finishing the round removes the pill");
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
