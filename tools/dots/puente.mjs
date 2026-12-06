// El puente: una API local con el formato de OpenAI (chat completions) que por dentro responde
// con tu Claude Code. Con esto OpenDots (y cualquier app que acepte "OpenAI compatible") funciona
// sin API key ni cuentas extra. Las herramientas del pedido se le ofrecen a Claude por MCP; cuando
// las usa, el puente se las devuelve a la app como "tool_calls" y deja a Claude esperando el resultado.
import { randomBytes } from "node:crypto";
import http from "node:http";
import { pathToFileURL } from "node:url";
import { ajustes, asegurar, escribirJson, leerJson } from "./almacen.mjs";
import { lanzar, leerModelo, MODELOS, rutaClaude } from "./claude.mjs";
import { armarPedido, herramientasDe, resultadosFinales } from "./pedido.mjs";

const MAX_A_LA_VEZ = 3;
/** Claude puede pedir varias herramientas juntas: se espera este ratito antes de entregarlas. */
const ESPERA_HERRAMIENTAS_MS = 150;
/** Cuánto se deja a Claude esperando un resultado (una revisión tuya, por ejemplo). */
const SUSPENSION_MAX_MS = 10 * 60_000;
const MAX_CUERPO = 8_000_000;

const hex = (bytes) => randomBytes(bytes).toString("hex");

/** El token con el que una app se presenta ante el puente (va como API key). */
export function tokenDelPuente() {
  const guardado = leerJson("servicio.json", {});
  if (typeof guardado.token === "string" && guardado.token.length >= 32) return guardado.token;
  const token = `dots-${hex(24)}`;
  escribirJson("servicio.json", { ...guardado, token });
  return token;
}

const corridas = new Map(); // token de la corrida -> corrida
const porLlamada = new Map(); // id de tool_call -> corrida que espera ese resultado
let activas = 0;
const enCola = [];

function tomarLugar() {
  if (activas < MAX_A_LA_VEZ) { activas++; return Promise.resolve(); }
  return new Promise((seguir) => enCola.push(seguir));
}

function dejarLugar() {
  const siguiente = enCola.shift();
  if (siguiente) siguiente(); else activas--;
}

/** Adónde va la respuesta: un flujo de eventos (stream) o un JSON entero al final. */
function salida(res, modelo, enFlujo) {
  const id = `chatcmpl-${hex(8)}`;
  const creado = Math.floor(Date.now() / 1000);
  let texto = "", abierto = false, cerrado = false;
  const trozo = (delta, fin = null) => res.write(`data: ${JSON.stringify({ id, object: "chat.completion.chunk", created: creado, model: modelo, choices: [{ index: 0, delta, finish_reason: fin }] })}\n\n`);
  const abrir = () => {
    if (abierto) return;
    abierto = true;
    res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache", Connection: "keep-alive" });
    trozo({ role: "assistant", content: "" });
  };
  return {
    get cerrado() { return cerrado; },
    texto(parte) { texto += parte; if (enFlujo) { abrir(); trozo({ content: parte }); } },
    cerrar({ llamadas = [], error = null, uso = null } = {}) {
      if (cerrado) return;
      cerrado = true;
      const usage = { prompt_tokens: uso?.input_tokens ?? 0, completion_tokens: uso?.output_tokens ?? 0, total_tokens: (uso?.input_tokens ?? 0) + (uso?.output_tokens ?? 0) };
      if (error && !texto && !llamadas.length && !abierto) {
        res.writeHead(error.sinClaude ? 400 : 500, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify({ error: { message: error.mensaje, type: "dots_puente_error" } }));
      }
      const aviso = error ? `${texto ? "\n\n" : ""}(No pude terminar: ${error.mensaje})` : "";
      const tool_calls = llamadas.map((l, index) => ({ index, id: l.id, type: "function", function: { name: l.nombre, arguments: JSON.stringify(l.argumentos ?? {}) } }));
      const motivo = tool_calls.length ? "tool_calls" : "stop";
      if (!enFlujo) {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify({
          id, object: "chat.completion", created: creado, model: modelo, usage,
          choices: [{ index: 0, finish_reason: motivo, message: { role: "assistant", content: texto + aviso || null, ...(tool_calls.length ? { tool_calls } : {}) } }],
        }));
      }
      abrir();
      if (aviso) trozo({ content: aviso });
      if (tool_calls.length) trozo({ tool_calls });
      trozo({}, motivo);
      res.write(`data: ${JSON.stringify({ id, object: "chat.completion.chunk", created: creado, model: modelo, choices: [], usage })}\n\n`);
      res.end("data: [DONE]\n\n");
    },
  };
}

function conectar(corrida, destino, res) {
  clearTimeout(corrida.suspension);
  corrida.destino = destino;
  // Si la app corta (cancelaste, o se cerró la página) no tiene sentido que Claude siga.
  res.on("close", () => { if (corrida.destino === destino && !destino.cerrado) corrida.proceso?.cortar(); });
  if (corrida.fin) return cerrar(corrida);
  entregar(corrida);
}

function cerrar(corrida) {
  const destino = corrida.destino;
  corrida.destino = null;
  destino?.cerrar(corrida.fin.error ? { error: { mensaje: corrida.fin.error, sinClaude: corrida.fin.sinClaude } } : { uso: corrida.fin.uso });
}

/** Le pasa a la app las herramientas que Claude pidió y lo deja esperando los resultados. */
function entregar(corrida) {
  if (!corrida.destino || corrida.sinEntregar.length === 0) return;
  const llamadas = corrida.sinEntregar.splice(0);
  const destino = corrida.destino;
  corrida.destino = null;
  destino.cerrar({ llamadas });
  corrida.suspension = setTimeout(() => corrida.proceso?.cortar(), SUSPENSION_MAX_MS);
}

function llamarHerramienta(corrida, nombre, argumentos) {
  return new Promise((resolver) => {
    const id = `call_${hex(10)}`;
    corrida.pendientes.set(id, resolver);
    porLlamada.set(id, corrida);
    corrida.sinEntregar.push({ id, nombre, argumentos });
    clearTimeout(corrida.reloj);
    corrida.reloj = setTimeout(() => entregar(corrida), ESPERA_HERRAMIENTAS_MS);
  });
}

async function empezar({ modelo, web, sistema, mensaje, herramientas, destino, res, puerto }) {
  const corrida = { token: hex(16), herramientas, pendientes: new Map(), sinEntregar: [], destino: null, fin: null, reloj: null, suspension: null, proceso: null };
  corridas.set(corrida.token, corrida);
  let cortadaAntes = false;
  res.on("close", () => { if (!corrida.proceso && !destino.cerrado) cortadaAntes = true; });
  await tomarLugar();
  if (cortadaAntes) { corridas.delete(corrida.token); return dejarLugar(); }
  corrida.proceso = lanzar({
    modelo, web, sistema, mensaje,
    mcp: herramientas.length ? `http://127.0.0.1:${puerto}/mcp/${corrida.token}` : null,
    alTexto: (parte) => corrida.destino?.texto(parte),
    alFin: (fin) => {
      dejarLugar();
      clearTimeout(corrida.reloj);
      clearTimeout(corrida.suspension);
      corridas.delete(corrida.token);
      for (const id of corrida.pendientes.keys()) porLlamada.delete(id);
      corrida.fin = fin;
      if (corrida.destino) cerrar(corrida);
    },
  });
  conectar(corrida, destino, res);
}

function leerCuerpo(req) {
  return new Promise((resolver, rechazar) => {
    let cuerpo = "";
    req.setEncoding("utf8");
    req.on("data", (parte) => { cuerpo += parte; if (cuerpo.length > MAX_CUERPO) { rechazar(new Error("El pedido es demasiado grande.")); req.destroy(); } });
    req.on("end", () => { try { resolver(cuerpo ? JSON.parse(cuerpo) : {}); } catch { rechazar(new Error("El pedido no es JSON válido.")); } });
    req.on("error", rechazar);
  });
}

const json = (res, estado, valor) => { res.writeHead(estado, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(valor)); };

/** El servidor MCP de una corrida: lista las herramientas del pedido y espera cada resultado. */
async function atenderMcp(req, res, corrida) {
  if (req.method === "DELETE") return json(res, 200, {});
  if (req.method !== "POST") { res.writeHead(405, { Allow: "POST, DELETE" }); return res.end(); }
  const cuerpo = await leerCuerpo(req);
  const responder = async (mensaje) => {
    if (mensaje?.id === undefined || mensaje.id === null) return null; // una notificación no se contesta
    const ok = (result) => ({ jsonrpc: "2.0", id: mensaje.id, result });
    if (mensaje.method === "initialize") return ok({ protocolVersion: mensaje.params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "dots", version: "1.0.0" } });
    if (mensaje.method === "ping") return ok({});
    if (mensaje.method === "tools/list") return ok({ tools: corrida.herramientas });
    if (mensaje.method === "tools/call") {
      const nombre = mensaje.params?.name;
      if (!corrida.herramientas.some((h) => h.name === nombre)) return ok({ content: [{ type: "text", text: `No existe la herramienta ${nombre}.` }], isError: true });
      const texto = await llamarHerramienta(corrida, nombre, mensaje.params?.arguments ?? {});
      return ok({ content: [{ type: "text", text: texto }] });
    }
    return { jsonrpc: "2.0", id: mensaje.id, error: { code: -32601, message: "Método no soportado." } };
  };
  if (Array.isArray(cuerpo)) {
    const respuestas = (await Promise.all(cuerpo.map(responder))).filter(Boolean);
    return respuestas.length ? json(res, 200, respuestas) : (res.writeHead(202), res.end());
  }
  const respuesta = await responder(cuerpo);
  return respuesta ? json(res, 200, respuesta) : (res.writeHead(202), res.end());
}

async function atenderChat(req, res, puerto) {
  const cuerpo = await leerCuerpo(req);
  const mensajes = Array.isArray(cuerpo.messages) ? cuerpo.messages : [];
  if (mensajes.length === 0) return json(res, 400, { error: { message: "Faltan los mensajes.", type: "invalid_request_error" } });
  const { modelo, web } = leerModelo(cuerpo.model);
  const destino = salida(res, String(cuerpo.model ?? modelo), cuerpo.stream === true);
  // ¿Son los resultados que un Claude en espera estaba aguardando? Entonces sigue esa misma corrida.
  const resultados = resultadosFinales(mensajes).filter((r) => porLlamada.has(r.id));
  if (resultados.length > 0) {
    const corrida = porLlamada.get(resultados[0].id);
    conectar(corrida, destino, res);
    for (const resultado of resultados) {
      const resolver = corrida.pendientes.get(resultado.id);
      corrida.pendientes.delete(resultado.id);
      porLlamada.delete(resultado.id);
      resolver?.(resultado.texto);
    }
    return;
  }
  const { sistema, mensaje } = armarPedido(mensajes);
  await empezar({ modelo, web, sistema, mensaje, herramientas: herramientasDe(cuerpo.tools), destino, res, puerto });
}

export function crearPuente({ puerto = ajustes().puerto, token = tokenDelPuente() } = {}) {
  const anfitriones = new Set([`127.0.0.1:${puerto}`, `localhost:${puerto}`]);
  return http.createServer((req, res) => {
    const ruta = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
    const fallar = (error) => { if (!res.headersSent) json(res, 400, { error: { message: error.message, type: "invalid_request_error" } }); else res.end(); };
    if (!anfitriones.has(req.headers.host ?? "")) return json(res, 403, { error: { message: "Solo se atiende desde esta PC." } });
    const corrida = ruta.startsWith("/mcp/") ? corridas.get(ruta.slice(5)) : null;
    if (corrida) return void atenderMcp(req, res, corrida).catch(fallar);
    if (ruta === "/salud") return json(res, 200, { ok: true, claude: Boolean(rutaClaude()), enCurso: activas, enCola: enCola.length });
    if (req.headers.authorization !== `Bearer ${token}`) return json(res, 401, { error: { message: "Falta el token del puente (va como API key).", type: "invalid_api_key" } });
    if (ruta === "/v1/models") return json(res, 200, { object: "list", data: MODELOS.map((id) => ({ id, object: "model", owned_by: "claude-code" })) });
    if (ruta === "/v1/chat/completions" && req.method === "POST") return void atenderChat(req, res, puerto).catch(fallar);
    json(res, 404, { error: { message: "No existe." } });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  asegurar();
  const puerto = ajustes().puerto;
  crearPuente({ puerto }).listen(puerto, "127.0.0.1", () => {
    console.log(`Puente de Dots en http://127.0.0.1:${puerto}/v1 (Claude Code: ${rutaClaude() ?? "no encontrado"})`);
  });
}
