import assert from "node:assert/strict";
import test from "node:test";
import { keepDismissed, noticeRows, pluginNoticeKey, pluginNoticeText } from "../../src/features/notification-capture/pluginNotices.ts";

const plugin = (id, appName, title, body, receivedAt) => ({ pluginId: "island-webhook", id, appName, title, body, receivedAt });

test("a webhook sale is named after its shop, a Jarvis answer after Jarvis with the request first", () => {
  assert.deepEqual(pluginNoticeText(plugin("1", "Mercado Libre", "Mercado Libre", "¡Vendiste! Lámpara Luna", 1)),
    { title: "Mercado Libre", body: "¡Vendiste! Lámpara Luna" });
  assert.deepEqual(pluginNoticeText(plugin("2", "Jarvis", "qué hora es", "Son las diez.", 1)),
    { title: "Jarvis", body: "qué hora es · Son las diez." });
});

test("other plugins keep the title they gave", () => {
  assert.deepEqual(pluginNoticeText(plugin("3", "DingTalk", "Ana", "¿Venís?", 1)), { title: "Ana", body: "¿Venís?" });
  assert.deepEqual(pluginNoticeText(plugin("4", "Build", "", "Listo", 1)), { title: "Build", body: "Listo" });
});

test("the notices page mixes captured and plugin notices, newest first, without dismissed ones", () => {
  const captured = [{ id: "Chrome:1", appId: "Chrome", title: "Sofi", body: "¿Venís hoy?\nweb.whatsapp.com", createdAt: 2000, filtered: false }];
  const sale = plugin("1", "Tienda Nube", "Tienda Nube", "¡Nueva venta! #1001", 3000);
  const old = plugin("2", "Mercado Libre", "Mercado Libre", "Pregunta nueva", 1000);
  const rows = noticeRows(captured, [sale, old], new Set([pluginNoticeKey(old)]));
  assert.deepEqual(rows.map((row) => [row.title, row.captureId]), [["Tienda Nube", undefined], ["WhatsApp", "Chrome:1"]]);
});

test("dismissed notices are only remembered while a plugin still holds them", () => {
  const held = plugin("1", "Jarvis", "hola", "Hola.", 5);
  const gone = "plugin:island-webhook/0@1";
  assert.deepEqual(keepDismissed(new Set([gone]), [held], [pluginNoticeKey(held)]), [pluginNoticeKey(held)]);
  assert.notEqual(pluginNoticeKey(held), pluginNoticeKey({ ...held, receivedAt: 6 }));
});
