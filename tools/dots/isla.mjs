// El puente con la isla: todo pasa por el webhook local (plugins/island-webhook), así que no hace
// falta tocar la isla para que un Dot avise o aparezca trabajando en la página de IA.
import fs from "node:fs";
import path from "node:path";

const CONFIG = path.join(process.env.LOCALAPPDATA || "", "VibeIsland", "webhook.json");
/** La tarea reservada del foco: la isla no la lista, dibuja la cuenta regresiva (focusSession.ts). */
export const TAREA_FOCO = "dots-foco";

function config() {
  try {
    const { url, token } = JSON.parse(fs.readFileSync(CONFIG, "utf8").replace(/^\uFEFF/, ""));
    return url && token ? { url: String(url).replace(/\/$/, ""), token } : null;
  } catch {
    return null;
  }
}

async function enviar(ruta, cuerpo) {
  const destino = config();
  if (!destino) return false;
  try {
    const respuesta = await fetch(`${destino.url}${ruta}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Island-Token": destino.token },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(3000),
    });
    return respuesta.ok;
  } catch {
    return false; // La isla cerrada no es un error: los Dots siguen trabajando.
  }
}

export async function conectada() {
  const destino = config();
  if (!destino) return false;
  try {
    return (await fetch(`${destino.url}/health`, { signal: AbortSignal.timeout(1500) })).ok;
  } catch {
    return false;
  }
}

/** Un aviso en la isla (y en Avisos), con la letra de app "D". */
export function avisar({ titulo, texto = "", url = null, app = "Dots" }) {
  return enviar("/notify", { app, title: String(titulo).slice(0, 200), body: String(texto).slice(0, 900), ...(url ? { url } : {}) });
}

/** Una tarea en la página de IA: "running" mientras el Dot trabaja, "completed" o "failed" al terminar. */
export function tarea({ id, titulo, estado, url = null, detalle = null }) {
  return enviar("/task", { id, title: String(titulo).slice(0, 200), status: estado, notify: false, ...(url ? { url } : {}), ...(detalle ? { cwd: detalle } : {}) });
}

/**
 * El foco viaja como tarea reservada: el título es la intención y el detalle lleva
 * "fin=<ms>;total=<ms>" para que la isla dibuje la cuenta regresiva sin que se la manden cada segundo.
 */
export function foco(actual) {
  if (!actual || actual.pausadoEn) return tarea({ id: TAREA_FOCO, titulo: actual?.intencion || "Foco", estado: "completed" });
  const tipo = actual.tipo === "descanso" ? "descanso" : "foco";
  return tarea({
    id: TAREA_FOCO, titulo: actual.intencion || (tipo === "descanso" ? "Descanso" : "Foco"), estado: "running",
    detalle: `fin=${actual.fin};total=${actual.minutos * 60_000};tipo=${tipo}`,
  });
}
