#!/usr/bin/env node
// dots: arranca y maneja Dots junto a la isla. Dots es OpenDots (el de la comunidad, CopilotKit)
// corriendo en esta PC sobre tu Claude Code a través del puente (puente.mjs).
//
//   dots                 arranca todo y abre Dots en el navegador
//   dots estado          qué está andando
//   dots parar           apaga Dots y el puente
//   dots construir       vuelve a compilar OpenDots (después de cambiar su código)
//   dots conectar        registra el contexto compartido (MCP) en tus otras IAs
//   dots preguntar "..." una pregunta rápida desde la terminal [--dot Nombre]
//   dots foco 25 "..."   arranca un foco de 25 minutos
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ajustes, asegurar, carpeta, escribir, escribirJson, leerJson } from "./almacen.mjs";
import { rutaClaude } from "./claude.mjs";
import { conectada } from "./isla.mjs";
import { esNuestro, lineasDeComando, MARCAS } from "./procesos.mjs";
import { tokenDelPuente } from "./puente.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const config = ajustes();
const PUENTE = `http://127.0.0.1:${config.puerto}`;
const DOTS = config.opendots;
const CARPETA = config.carpeta || path.resolve(AQUI, "..", "..", "..", "OpenDots");
const decir = (texto) => console.log(texto);

async function vivo(url) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok;
  } catch {
    return false;
  }
}

async function esperar(url, segundos) {
  for (let i = 0; i < segundos * 4; i++) {
    if (await vivo(url)) return true;
    await new Promise((listo) => setTimeout(listo, 250));
  }
  return false;
}

/** Un proceso que sigue vivo cuando esta ventana se cierra; lo que imprime va a registro\<nombre>.log. */
function lanzar(nombre, args, cwd, env = {}) {
  fs.mkdirSync(carpeta("registro"), { recursive: true });
  const salida = fs.openSync(carpeta("registro", `${nombre}.log`), "a");
  const proceso = spawn(process.execPath, args, { cwd, detached: true, windowsHide: true, stdio: ["ignore", salida, salida], env: { ...process.env, ...env } });
  proceso.unref();
  const servicio = leerJson("servicio.json", {});
  escribirJson("servicio.json", { ...servicio, procesos: { ...servicio.procesos, [nombre]: proceso.pid } });
}

/** El .env de OpenDots: apunta al puente con su token. Lo demás que hayas puesto se respeta. */
function escribirEnv() {
  const archivo = path.join(CARPETA, ".env");
  const fijos = { OPENAI_API_KEY: tokenDelPuente(), OPENAI_BASE_URL: `${PUENTE}/v1` };
  const porDefecto = {
    OPENAI_MODEL: config.modelo, AGENT_RUN_TIMEOUT_MS: "300000", WEB_SEARCH_PROVIDER: "claude",
    COPILOTKIT_TELEMETRY_DISABLED: "true", DO_NOT_TRACK: "1", DOTS_SEED: "es",
  };
  let lineas = [];
  try { lineas = fs.readFileSync(archivo, "utf8").split(/\r?\n/).filter((linea) => linea.trim()); } catch { /* todavía no existe */ }
  const puestas = new Set(lineas.map((linea) => linea.split("=")[0].trim()));
  lineas = lineas.map((linea) => {
    const clave = linea.split("=")[0].trim();
    return clave in fijos ? `${clave}=${fijos[clave]}` : linea;
  });
  for (const [clave, valor] of Object.entries({ ...fijos, ...porDefecto })) if (!puestas.has(clave)) lineas.push(`${clave}=${valor}`);
  escribir(archivo, `${lineas.join("\n")}\n`);
}

function masNuevo(ruta) {
  let estado;
  try { estado = fs.statSync(ruta); } catch { return 0; }
  if (!estado.isDirectory()) return estado.mtimeMs;
  return Math.max(0, ...fs.readdirSync(ruta).map((nombre) => masNuevo(path.join(ruta, nombre))));
}

function faltaConstruir() {
  const hecho = Math.min(masNuevo(path.join(CARPETA, "dist", "server", "server", "index.js")) || 0, masNuevo(path.join(CARPETA, "dist", "client", "ask.html")) || 0);
  return hecho === 0 || ["src", "index.html", "ask.html", "vite.config.ts"].some((nombre) => masNuevo(path.join(CARPETA, nombre)) > hecho);
}

function construir() {
  if (!fs.existsSync(path.join(CARPETA, "node_modules"))) throw new Error(`A OpenDots le faltan sus dependencias. Corré una vez: cd "${CARPETA}" y después npm ci`);
  decir("Compilando OpenDots (tarda alrededor de un minuto)...");
  const hecho = spawnSync("npm run build", { cwd: CARPETA, stdio: "inherit", shell: true });
  if (hecho.status !== 0) throw new Error("No se pudo compilar OpenDots. El error está arriba.");
}

async function iniciar({ abrir = true } = {}) {
  if (!fs.existsSync(path.join(CARPETA, "package.json"))) throw new Error(`No encuentro OpenDots en ${CARPETA}. Poné su carpeta en ajustes.json ("carpeta").`);
  asegurar();
  if (!rutaClaude()) decir("Aviso: no encontré Claude Code en esta PC; los Dots no van a poder responder hasta que esté instalado.");
  if (await vivo(`${PUENTE}/salud`)) decir("El puente ya estaba andando.");
  else {
    lanzar("puente", [path.join(AQUI, "puente.mjs")], AQUI);
    if (!(await esperar(`${PUENTE}/salud`, 10))) throw new Error(`El puente no arrancó. Mirá ${carpeta("registro", "puente.log")}`);
    decir("Puente a Claude Code: listo.");
  }
  if (await vivo(`${DOTS}/api/focus`)) decir("Dots ya estaba andando.");
  else {
    escribirEnv();
    if (faltaConstruir()) construir();
    lanzar("opendots", ["--env-file-if-exists=.env", path.join("dist", "server", "server", "index.js")], CARPETA, { NODE_ENV: "production" });
    if (!(await esperar(`${DOTS}/api/focus`, 30))) throw new Error(`Dots no arrancó. Mirá ${carpeta("registro", "opendots.log")}`);
    decir(`Dots: listo en ${DOTS}`);
  }
  // Lo que lee la isla para el atajo "Preguntar a Dots" (src-tauri/src/dots_ask.rs).
  escribirJson("isla.json", { atajo: config.atajo, url: `${DOTS}/ask.html` });
  decir((await conectada()) ? `La isla está conectada. Atajo para preguntar: ${config.atajo} (la isla lo toma al abrirse).` : "La isla no está abierta: Dots anda igual, pero sin avisos ni cuenta regresiva.");
  if (abrir) spawn("cmd", ["/c", "start", "", DOTS], { detached: true, stdio: "ignore", windowsHide: true }).unref();
}

async function estado() {
  const puente = await vivo(`${PUENTE}/salud`);
  decir(`Puente a Claude Code   ${puente ? "andando" : "apagado"}   ${PUENTE}/v1`);
  decir(`Claude Code            ${rutaClaude() ?? "no encontrado"}`);
  decir(`Dots (OpenDots)        ${(await vivo(`${DOTS}/api/focus`)) ? "andando" : "apagado"}   ${DOTS}`);
  decir(`Isla                   ${(await conectada()) ? "conectada" : "cerrada o con el plugin webhook apagado"}`);
  decir(`Carpeta de OpenDots    ${CARPETA}`);
  decir(`Datos y registros      ${carpeta()}`);
}

function parar() {
  const servicio = leerJson("servicio.json", {});
  const procesos = Object.entries(servicio.procesos ?? {});
  // Solo se apaga lo que sigue siendo nuestro: el número guardado puede ser ya de otro programa.
  const lineas = lineasDeComando(procesos.map(([, pid]) => pid));
  for (const [nombre, pid] of procesos) {
    if (!esNuestro(lineas[pid], MARCAS[nombre])) {
      decir(`${nombre}: no estaba andando`);
      continue;
    }
    const hecho = spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true });
    decir(`${nombre}: ${hecho.status === 0 ? "apagado" : "no se pudo apagar"}`);
  }
  escribirJson("servicio.json", { ...servicio, procesos: {} });
}

/** Registrar un servidor MCP es configuración tuya: por eso es un comando aparte que corrés vos. */
function conectar() {
  const servidor = path.join(AQUI, "mcp.mjs");
  const claude = rutaClaude();
  if (claude) {
    const hecho = spawnSync(claude, ["mcp", "add", "--scope", "user", "dots", "--", "node", servidor], { stdio: "inherit" });
    decir(hecho.status === 0 ? "Claude Code: listo. En cualquier proyecto vas a tener las herramientas de Dots (contexto, páginas, foco, avisos)." : "Claude Code: no se pudo registrar (puede que ya estuviera; mirá con: claude mcp list).");
  } else decir("Claude Code: no lo encontré en esta PC.");
  decir("\nCodex: agregá esto a %USERPROFILE%\\.codex\\config.toml");
  decir(`[mcp_servers.dots]\ncommand = "node"\nargs = [${JSON.stringify(servidor)}]`);
  decir("\nCualquier otra IA con MCP (Claude Desktop, Cursor, etc.): en su archivo de servidores MCP");
  decir(JSON.stringify({ mcpServers: { dots: { command: "node", args: [servidor] } } }, null, 2));
}

async function pedir(ruta, cuerpo) {
  let respuesta;
  try {
    respuesta = await fetch(`${DOTS}${ruta}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  } catch {
    throw new Error("Dots no está andando. Arrancalo con: dots");
  }
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(datos.error || `Dots respondió ${respuesta.status}.`);
  return datos;
}

async function principal(argumentos) {
  // Una opción suelta (dots --sin-abrir) también es "iniciar".
  const [orden, ...resto] = !argumentos.length || argumentos[0].startsWith("--") ? ["iniciar", ...argumentos] : argumentos;
  if (orden === "iniciar") return iniciar({ abrir: !resto.includes("--sin-abrir") });
  if (orden === "estado") return estado();
  if (orden === "parar") return parar();
  if (orden === "construir") return construir();
  if (orden === "conectar") return conectar();
  if (orden === "preguntar") {
    const en = resto.indexOf("--dot");
    const dot = en >= 0 ? resto.splice(en, 2)[1] : undefined;
    if (!resto.length) throw new Error('Falta la pregunta: dots preguntar "..."');
    const { text, dot: nombre } = await pedir("/api/ask", { prompt: resto.join(" "), ...(dot ? { dot } : {}) });
    return decir(`${nombre}: ${text}`);
  }
  if (orden === "foco" || orden === "descanso") {
    const minutos = /^\d+$/.test(resto[0] ?? "") ? Number(resto.shift()) : orden === "foco" ? 25 : 5;
    await pedir("/api/focus/start", { minutes: minutos, intention: resto.join(" ").slice(0, 140), kind: orden === "foco" ? "focus" : "break" });
    return decir(`Listo: ${orden} de ${minutos} min. La cuenta regresiva está en la isla.`);
  }
  decir(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 11).map((linea) => linea.replace(/^\/\/ ?/, "")).join("\n"));
}

principal(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
