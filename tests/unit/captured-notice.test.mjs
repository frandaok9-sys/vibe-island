import assert from "node:assert/strict";
import test from "node:test";
import { capturedNotice, SITE_WORDS } from "../../src/features/notification-capture/capturedNotice.ts";

const item = (appId, title, body) => ({ id: `${appId}:1`, appId, title, body, createdAt: 1000, filtered: false });

test("a shop's browser notice is named after the site, without the address line", () => {
  assert.deepEqual(capturedNotice(item("Chrome", "¡Vendiste! Lámpara Luna", "Preparalo para despachar\nwww.mercadolibre.com.ar")), {
    source: "plugin", title: "Mercado Libre", body: "¡Vendiste! Lámpara Luna · Preparalo para despachar", receivedAt: 1000, captureId: "Chrome:1",
  });
  assert.equal(capturedNotice(item("Chrome", "Nuevo pedido #1042", "lumalab.mitiendanube.com")).title, "Tienda Nube");
});

test("other apps are named from their id and keep their own title", () => {
  const notice = capturedNotice(item("Microsoft.YourPhone_8wekyb3d8bbwe!App", "Hola", "¿Llegó?"));
  assert.equal(notice.title, "Phone Link");
  assert.equal(capturedNotice(item("C:/Apps/Slack.exe", "Canal", "Mensaje")).title, "Slack");
  assert.equal(notice.body, "Hola · ¿Llegó?");
});

test("the Chrome rule's words cover both shops", () => {
  for (const word of ["mercadolibre", "tiendanube", "nuvemshop"]) assert.ok(SITE_WORDS.includes(word), word);
});
