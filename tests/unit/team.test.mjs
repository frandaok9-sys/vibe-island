import assert from "node:assert/strict";
import test from "node:test";
import { dotColour, dotsRoster, isTeamSession, teamMembers, TEAM_COLOURS } from "../../src/features/focus/team.ts";

const snapshot = (sessions, { enabled = true, status = "running" } = {}) => ({
  registry: { developerMode: true, indexUrl: "", installed: { "island-webhook": { enabled } } },
  live: { "island-webhook": { status, quota: [], sessions, notifications: [] } },
});
const task = (id, status, updatedAt, title, cwd = null) => ({ id, title, cwd, status, updatedAt, action: null });
const roster = task("dots-equipo", "completed", 1000, "Equipo de Dots", "Asistente|Coach de foco|Redactor");
const ai = (sessionId, phase, updatedAt, provider = "claudeCode") => ({ provider, sessionId, phase, updatedAt });
const name = (provider) => ({ claudeCode: "Claude Code", codex: "Codex" })[provider] ?? provider;
const MINUTE = 60_000;
const states = (members) => Object.fromEntries(members.map((member) => [member.name, member.state]));

test("the list of Dots is a signal, read in order; without it there is no team", () => {
  assert.deepEqual(dotsRoster(snapshot([roster])), ["Asistente", "Coach de foco", "Redactor"]);
  assert.deepEqual(dotsRoster(snapshot([task("dot-a", "running", 1000, "Redactor: ficha")])), []);
  assert.deepEqual(dotsRoster(snapshot([roster], { enabled: false })), []);
  assert.deepEqual(teamMembers(snapshot([]), [ai("s1", "running", 1000)], new Set(), 2000, name), []);
  assert.equal(isTeamSession("island-webhook", "dots-equipo"), true);
  assert.equal(isTeamSession("island-webhook", "dot-equipo"), false);
  assert.equal(isTeamSession("other", "dots-equipo"), false);
});

test("Claude Code is always on the team; other AI tools join with a session; Dots follow in order", () => {
  const team = teamMembers(snapshot([roster]), [ai("s2", "running", 2000, "codex"), ai("p1", "running", 3000, "plugin")], new Set(), 5000, name);
  assert.deepEqual(team.map((member) => member.key), ["ai:claudeCode", "ai:codex", "dot:Asistente", "dot:Coach de foco", "dot:Redactor"]);
  assert.deepEqual(team.slice(2).map((member) => member.colour), TEAM_COLOURS.slice(0, 3));
  assert.equal(new Set(team.map((member) => member.colour)).size, team.length);
  assert.deepEqual(team[0], { key: "ai:claudeCode", kind: "ai", name: "Claude Code", colour: "#D97757", state: "idle", target: null });
  assert.deepEqual([team[1].state, team[1].target], ["working", "codex:s2"]);
});

test("an AI tool shows what needs the owner first, then work, then what just finished", () => {
  const sessions = [ai("old", "completed", 1000), ai("run", "running", 2000), ai("ask", "waiting", 1500)];
  const of = (list, unseen = []) => teamMembers(snapshot([roster]), list, new Set(unseen), 5000, name)[0];
  assert.deepEqual([of(sessions).state, of(sessions).target], ["waiting", "claudeCode:ask"]);
  assert.deepEqual([of(sessions.slice(0, 2)).state, of(sessions.slice(0, 2)).target], ["working", "claudeCode:run"]);
  assert.deepEqual([of(sessions.slice(0, 1), ["claudeCode:old"]).state, of(sessions.slice(0, 1), ["claudeCode:old"]).target], ["done", "claudeCode:old"]);
  // Looked at already: free again, and a click still goes to its newest session.
  assert.deepEqual([of(sessions.slice(0, 1)).state, of(sessions.slice(0, 1)).target], ["idle", "claudeCode:old"]);
  assert.equal(of([ai("bad", "failed", 1000)], ["claudeCode:bad"]).state, "waiting");
});

test("each Dot has its own state from its latest turn, and its news grows old", () => {
  const turns = [
    roster,
    task("dot-a", "running", 4000, "Asistente: resumir el mail"),
    task("dot-b", "waiting", 3000, "Coach de foco: plan de la tarde"),
    task("dot-c", "completed", 2000, "Redactor: ficha de la lámpara"),
    task("dot-d", "running", 1000, "Redactor: borrador viejo"),
  ];
  const team = teamMembers(snapshot(turns), [], new Set(), 5000, name);
  assert.deepEqual(states(team), { "Claude Code": "idle", Asistente: "working", "Coach de foco": "waiting", Redactor: "done" });
  assert.deepEqual(team.slice(1).map((member) => member.target), ["a", "b", "c"]);
  const later = teamMembers(snapshot(turns), [], new Set(), 3000 + 31 * MINUTE, name);
  assert.deepEqual(states(later), { "Claude Code": "idle", Asistente: "working", "Coach de foco": "idle", Redactor: "idle" });
  assert.equal(later[3].target, null);
});

test("a Dot's beads take its colour by name, never a longer name's", () => {
  const names = ["Coach", "Coach de foco"];
  assert.equal(dotColour(names, "Coach de foco: plan"), TEAM_COLOURS[1]);
  assert.equal(dotColour(names, "Coach: plan"), TEAM_COLOURS[0]);
  assert.equal(dotColour(names, "Redactor: ficha"), null);
});
