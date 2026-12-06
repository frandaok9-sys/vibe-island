// Vibe Island fork: the team strip on the Agent page (features/focus/TeamStrip.tsx). One face per
// AI tool and per Dot in its own colour; a free one is only its face, one with news shows its name
// and a badge, and a click reports that member alone.
// pnpm dev, then open /tests/regression/team-strip.html (?hold=1 keeps the strip for visual QA).
import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../../src/styles/tokens.css";
import "../../src/styles/base.css";
import { I18nProvider, LOCALE_STORAGE_KEY } from "../../src/i18n";
import { TeamStrip } from "../../src/features/focus/TeamStrip";
import { TEAM_COLOURS, type TeamMember } from "../../src/features/focus/team";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const savedLocale = localStorage.getItem(LOCALE_STORAGE_KEY);
localStorage.setItem(LOCALE_STORAGE_KEY, "es");
const hold = new URLSearchParams(location.search).has("hold");
const members: TeamMember[] = [
  { key: "ai:claudeCode", kind: "ai", name: "Claude Code", colour: "#D97757", state: "working", target: "claudeCode:s1" },
  { key: "dot:Asistente", kind: "dot", name: "Asistente", colour: TEAM_COLOURS[0], state: "idle", target: null },
  { key: "dot:Coach de foco", kind: "dot", name: "Coach de foco", colour: TEAM_COLOURS[1], state: "waiting", target: "b" },
  { key: "dot:Investigador", kind: "dot", name: "Investigador", colour: TEAM_COLOURS[2], state: "idle", target: null },
  { key: "dot:Redactor", kind: "dot", name: "Redactor", colour: TEAM_COLOURS[3], state: "done", target: "c" },
  { key: "dot:Analista de procesos", kind: "dot", name: "Analista de procesos", colour: TEAM_COLOURS[4], state: "idle", target: null },
];
const messages: string[] = [];
const check = (condition: unknown, message: string) => {
  if (!condition) throw new Error(message);
  messages.push(`PASS ${message}`);
};
const opened: string[] = [];
const root = createRoot(document.getElementById("root")!);
const chips = () => [...document.querySelectorAll<HTMLButtonElement>(".team-chip")];
const nameWidth = (chip: HTMLElement) => chip.querySelector<HTMLElement>(".team-chip__name")!.getBoundingClientRect().width;

try {
  await act(async () => root.render(
    <StrictMode><I18nProvider><TeamStrip members={members} onOpen={(member) => opened.push(member.key)} /></I18nProvider></StrictMode>,
  ));
  await new Promise((done) => setTimeout(done, 400));
  const strip = document.querySelector<HTMLElement>(".team-strip");
  check(strip?.getAttribute("aria-label") === "Equipo", "The strip is a group named Equipo");
  check(chips().length === members.length, `One face per member (${chips().length})`);
  check(strip!.getBoundingClientRect().height === 24, `The strip is 24px tall, the height the Agent page counts (${strip!.getBoundingClientRect().height})`);
  check(chips().every((chip, index) => chip.style.getPropertyValue("--chip") === members[index].colour), "Each face has its member's colour");
  check(new Set(chips().map((chip) => getComputedStyle(chip.querySelector(".team-chip__face")!).backgroundImage)).size === members.length, "No two faces look the same");
  check(chips().map((chip) => chip.className.replace("team-chip team-chip--", "")).join() === "working,idle,waiting,idle,done,idle", "Each face shows its own state");
  check(chips()[1].getAttribute("aria-label") === "Asistente: libre" && chips()[2].getAttribute("aria-label") === "Coach de foco: te necesita", "A face says who it is and what it is doing");
  check(nameWidth(chips()[1]) === 0 && nameWidth(chips()[0]) > 20 && nameWidth(chips()[2]) > 20, "A free member is only its face; one with news shows its name");
  check(chips()[0].textContent === "Claude" && chips()[5].textContent === "Analista", "The name on a face is its first word");
  check(chips()[2].querySelector(".team-chip__badge")?.textContent === "!" && Boolean(chips()[4].querySelector(".team-chip__badge--done")), "Waiting and done carry a badge");
  check(!chips()[1].querySelector(".team-chip__badge") && !chips()[0].querySelector(".team-chip__badge"), "Free and working carry none");
  check(strip!.scrollWidth <= strip!.clientWidth, `The team fits the page without scrolling (${strip!.scrollWidth}/${strip!.clientWidth})`);
  await act(async () => { chips()[2].click(); chips()[1].click(); });
  check(opened.join() === "dot:Coach de foco,dot:Asistente", "A click reports that member alone");
  if (!hold) await act(async () => root.unmount());
  document.getElementById("results")!.textContent = [...messages, "ALL PASS"].join("\n");
  document.documentElement.dataset.testResult = "passed";
} catch (error) {
  document.getElementById("results")!.textContent = [...messages, `FAIL ${String(error)}`].join("\n");
  document.documentElement.dataset.testResult = hold ? "passed" : "failed";
} finally {
  if (savedLocale === null) localStorage.removeItem(LOCALE_STORAGE_KEY); else localStorage.setItem(LOCALE_STORAGE_KEY, savedLocale);
}
