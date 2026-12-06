// Claude Code sin ventana (`claude -p`): la misma cuenta y el mismo plan que ya usás, sin API key
// aparte. Acá se lo encuentra, se lo lanza y se lee su respuesta a medida que llega.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ajustes, carpeta, escribir, nuevoId } from "./almacen.mjs";

export const MODELOS = ["haiku", "sonnet", "opus"];

const versionDe = (nombre) => nombre.split(".").map((n) => Number.parseInt(n, 10) || 0);

function compararVersiones(a, b) {
  const va = versionDe(a), vb = versionDe(b);
  for (let i = 0; i < Math.max(va.length, vb.length); i++) {
    if ((va[i] ?? 0) !== (vb[i] ?? 0)) return (va[i] ?? 0) - (vb[i] ?? 0);
  }
  return 0;
}

function buscarAdentro(directorio, nombre, hondo = 3) {
  let entradas = [];
  try { entradas = fs.readdirSync(directorio, { withFileTypes: true }); } catch { return null; }
  const directo = entradas.find((e) => e.isFile() && e.name.toLowerCase() === nombre);
  if (directo) return path.join(directorio, directo.name);
  if (hondo === 0) return null;
  for (const entrada of entradas.filter((e) => e.isDirectory())) {
    const hallado = buscarAdentro(path.join(directorio, entrada.name), nombre, hondo - 1);
    if (hallado) return hallado;
  }
  return null;
}

/** claude.exe: el de los ajustes, el del PATH o el que trae la app de Claude (el más nuevo). */
export function rutaClaude() {
  const fijado = ajustes().claude;
  if (fijado && fs.existsSync(fijado)) return fijado;
  const lugares = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  lugares.push(path.join(os.homedir(), ".local", "bin"));
  for (const lugar of lugares) {
    const candidato = path.join(lugar.trim(), "claude.exe");
    if (fs.existsSync(candidato)) return candidato;
  }
  const datos = path.join(process.env.LOCALAPPDATA || "", "Claude-Data");
  let paquetes = [];
  try { paquetes = fs.readdirSync(datos).filter((n) => n.startsWith("claude_")); } catch { return null; }
  for (const paquete of paquetes) {
    const base = path.join(datos, paquete, "claude-code");
    let versiones = [];
    try { versiones = fs.readdirSync(base).sort(compararVersiones).reverse(); } catch { continue; }
    for (const version of versiones) {
      const hallado = buscarAdentro(path.join(base, version), "claude.exe");
      if (hallado) return hallado;
    }
  }
  return null;
}

/** "sonnet+web" -> { modelo: "sonnet", web: true }. Lo que no se reconoce usa el modelo por defecto. */
export function leerModelo(pedido) {
  const [nombre, ...extras] = String(pedido ?? "").toLowerCase().split("+");
  const modelo = MODELOS.find((m) => nombre.includes(m)) ?? ajustes().modelo;
  return { modelo, web: extras.includes("web") };
}

function matar(proceso) {
  if (!proceso.pid || proceso.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(proceso.pid), "/T", "/F"], { windowsHide: true });
  else proceso.kill("SIGKILL");
}

/** El entorno de Claude Code sin las marcas de la sesión que lanzó este servicio. */
function entornoLimpio() {
  const entorno = { ...process.env };
  for (const clave of Object.keys(entorno)) {
    if (/^CLAUDE_CODE_|^CLAUDECODE$/.test(clave)) delete entorno[clave];
  }
  return entorno;
}

/**
 * Lanza una respuesta. `alTexto(trozo)` recibe el texto a medida que sale y `alFin({ error, uso })`
 * avisa cuando el proceso terminó. `mcp` es la URL del servidor de herramientas de esta corrida.
 * Devuelve { cortar() }.
 */
export function lanzar({ modelo, web = false, sistema, mensaje, mcp = null, alTexto, alFin }) {
  const exe = rutaClaude();
  if (!exe) { alFin({ error: "No encontré Claude Code en esta PC. Instalalo o poné su ruta en ajustes.json (\"claude\").", sinClaude: true }); return { cortar() {} }; }
  const trabajo = carpeta("trabajo", "puente");
  fs.mkdirSync(trabajo, { recursive: true });
  const id = nuevoId();
  const archivoSistema = path.join(trabajo, `${id}.sistema.txt`);
  const archivoMcp = path.join(trabajo, `${id}.mcp.json`);
  escribir(archivoSistema, sistema || "Sos un asistente.");
  escribir(archivoMcp, JSON.stringify({ mcpServers: mcp ? { dots: { type: "http", url: mcp } } : {} }));
  const propias = web ? ["WebSearch", "WebFetch"] : [];
  const args = [
    "-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
    "--model", modelo, "--system-prompt-file", archivoSistema,
    "--tools", propias.join(","), "--allowedTools", ["mcp__dots", ...propias].join(","),
    "--mcp-config", archivoMcp, "--strict-mcp-config", "--disable-slash-commands",
    // Sin la configuración del usuario: sus hooks son los de la isla y cada respuesta de un Dot
    // contaría como una sesión de Claude Code más. Tampoco se guarda como sesión para retomar.
    "--setting-sources", "project,local", "--no-session-persistence",
  ];
  const proceso = spawn(exe, args, { cwd: trabajo, windowsHide: true, stdio: ["pipe", "pipe", "pipe"], env: entornoLimpio() });
  let pendiente = "", errores = "", resultado = null, cortado = false, huboTexto = false;

  const procesar = (evento) => {
    if (evento.type === "stream_event") {
      const delta = evento.event?.delta;
      if (evento.event?.type === "content_block_delta" && delta?.type === "text_delta" && delta.text) {
        huboTexto = true;
        alTexto(delta.text);
      } else if (evento.event?.type === "content_block_start" && evento.event.content_block?.type === "text" && huboTexto) {
        alTexto("\n\n"); // otro bloque de texto después de usar una herramienta
      }
    } else if (evento.type === "result") {
      resultado = evento;
    }
  };

  proceso.stdout.setEncoding("utf8");
  proceso.stdout.on("data", (trozo) => {
    pendiente += trozo;
    let corte;
    while ((corte = pendiente.indexOf("\n")) >= 0) {
      const linea = pendiente.slice(0, corte).trim();
      pendiente = pendiente.slice(corte + 1);
      if (!linea) continue;
      try { procesar(JSON.parse(linea)); } catch { /* una línea que no es JSON no rompe la respuesta */ }
    }
  });
  proceso.stderr.setEncoding("utf8");
  proceso.stderr.on("data", (trozo) => { errores = (errores + trozo).slice(-2000); });
  const limpiar = () => { fs.rmSync(archivoSistema, { force: true }); fs.rmSync(archivoMcp, { force: true }); };
  proceso.on("error", (error) => { limpiar(); alFin({ error: `No pude abrir Claude Code: ${error.message}` }); });
  proceso.on("close", () => {
    limpiar();
    if (cortado) return alFin({ error: "Cancelado.", cortado: true });
    const final = typeof resultado?.result === "string" ? resultado.result.trim() : "";
    if (!resultado) return alFin({ error: errores.trim().split("\n").at(-1) || "Claude Code se cerró sin responder." });
    if (resultado.is_error) return alFin({ error: final || "Claude Code devolvió un error." });
    // Una respuesta que llegó entera al final (sin trozos) igual se entrega.
    if (!huboTexto && final) alTexto(final);
    alFin({ uso: resultado.usage ?? null, costo: resultado.total_cost_usd ?? null });
  });
  proceso.stdin.on("error", () => {});
  proceso.stdin.end(mensaje, "utf8");
  return { cortar() { cortado = true; matar(proceso); } };
}
