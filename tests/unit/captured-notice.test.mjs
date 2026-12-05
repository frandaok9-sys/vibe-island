import assert from "node:assert/strict";
import test from "node:test";
import { capturedNotice } from "../../src/features/notification-capture/capturedNotice.ts";
import { isCapturedApp, noticeAppFor } from "../../src/features/notification-capture/noticeApps.ts";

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

test("web and phone notices are named after the app people know", () => {
  assert.equal(capturedNotice(item("Chrome", "Sofi", "¿Venís hoy?\nweb.whatsapp.com")).title, "WhatsApp");
  assert.equal(capturedNotice(item("Chrome", "Factura de luz", "Vence el 10\nmail.google.com")).title, "Gmail");
  assert.equal(capturedNotice(item("Microsoft.OutlookForWindows_8wekyb3d8bbwe!Microsoft.OutlookforWindows", "Ana", "Reunión")).title, "Outlook");
  assert.equal(noticeAppFor("Microsoft.YourPhone_8wekyb3d8bbwe!App", "Instagram\nle gustó tu foto")?.name, "Instagram");
  assert.equal(noticeAppFor("Chrome", "Nada conocido"), null);
});

test("capture covers browsers, mail, chat and Phone Link, not the system", () => {
  for (const id of ["Chrome", "MSEdge", "Microsoft.YourPhone_8wekyb3d8bbwe!App", "5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App", "ThunderbirdToast-D78BF5DD33499EC2", "MSTeams_8wekyb3d8bbwe!MSTeams"]) assert.ok(isCapturedApp(id), id);
  for (const id of ["Windows.SystemToast.AutoPlay", "SpotifyAB.SpotifyMusic_zpdnekdrzrea0!SpotifyLauncher", "Claude_pzs8sxrjxfjjc!Claude"]) assert.ok(!isCapturedApp(id), id);
});
