import assert from "node:assert/strict";
import test from "node:test";
import { armarPedido, herramientasDe, resultadosFinales, textoDe } from "../../tools/dots/pedido.mjs";

test("a single user message goes to Claude as it is, with the system text apart", () => {
  assert.deepEqual(armarPedido([{ role: "system", content: "Sos Redactor." }, { role: "developer", content: "En español." }, { role: "user", content: "Hola" }]),
    { sistema: "Sos Redactor.\n\nEn español.", mensaje: "Hola" });
  assert.deepEqual(armarPedido([{ role: "system", content: "x" }]), { sistema: "x", mensaje: "" });
});

test("a longer conversation is flattened in order, naming each tool result", () => {
  const { mensaje } = armarPedido([
    { role: "user", content: [{ type: "text", text: "Guardá la nota" }] },
    { role: "assistant", content: null, tool_calls: [{ id: "c1", function: { name: "save_page", arguments: "{\"title\":\"Nota\"}" } }] },
    { role: "tool", tool_call_id: "c1", content: "ok" },
  ]);
  assert.match(mensaje, /Seguí desde donde quedaste/);
  assert.ok(mensaje.indexOf("[Usuario]\nGuardá la nota") < mensaje.indexOf("(usaste la herramienta save_page con {\"title\":\"Nota\"})"));
  assert.match(mensaje, /\[Resultado de save_page\]\nok/);
});

test("a very long conversation loses its beginning, never its end", () => {
  const largo = "a".repeat(50_000);
  const { mensaje } = armarPedido([
    { role: "user", content: `primero ${largo}` }, { role: "assistant", content: `segundo ${largo}` }, { role: "user", content: "lo último" },
  ]);
  assert.match(mensaje, /se omitió el principio/);
  assert.ok(!mensaje.includes("primero") && mensaje.includes("segundo") && mensaje.includes("lo último"));
});

test("tools and trailing tool results take the shapes the bridge needs", () => {
  assert.deepEqual(herramientasDe([{ type: "function", function: { name: "t", description: "d" } }, { function: {} }, null]),
    [{ name: "t", description: "d", inputSchema: { type: "object", properties: {} } }]);
  assert.deepEqual(resultadosFinales([{ role: "user", content: "x" }, { role: "tool", tool_call_id: "a", content: "1" }, { role: "tool", tool_call_id: "b", content: [{ text: "2" }] }]),
    [{ id: "a", texto: "1" }, { id: "b", texto: "2" }]);
  assert.deepEqual(resultadosFinales([{ role: "tool", tool_call_id: "a", content: "1" }, { role: "user", content: "x" }]), []);
  assert.equal(textoDe(null), "");
});
