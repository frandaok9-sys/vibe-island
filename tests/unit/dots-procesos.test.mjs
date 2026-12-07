import assert from "node:assert/strict";
import test from "node:test";
import { esNuestro, lineasDeComando, MARCAS } from "../../tools/dots/procesos.mjs";

test("dots only stops the processes it started", () => {
  const puente = '"C:\\Program Files\\nodejs\\node.exe" C:\\dev\\vibe-island\\tools\\dots\\puente.mjs';
  const opendots = "C:\\Program Files\\nodejs\\node.exe --env-file-if-exists=.env dist/server/server/index.js";
  assert.ok(esNuestro(puente, MARCAS.puente));
  assert.ok(esNuestro(opendots, MARCAS.opendots));
  // The saved number now belongs to something else: another Node program, or not Node at all.
  assert.ok(!esNuestro('"C:\\Program Files\\nodejs\\node.exe" C:\\Users\\x\\claude\\cli.js', MARCAS.puente));
  assert.ok(!esNuestro("notepad.exe C:\\notas\\puente.mjs", MARCAS.puente));
  assert.ok(!esNuestro(undefined, MARCAS.puente));
  assert.ok(!esNuestro(puente, undefined));
});

test("command lines are read for live processes only", { skip: process.platform !== "win32" }, () => {
  const lineas = lineasDeComando([process.pid, 0, "x"]);
  assert.match(lineas[process.pid] ?? "", /node/i);
  assert.deepEqual(Object.keys(lineas), [String(process.pid)]);
});
