// Vibe Island: lo que el comando único sabe de cada parte, sin tocar la PC.
// Todo acá es puro (entra texto, sale texto) y se prueba en tests/unit/vibe-partes.test.mjs.

export const PARTES = ["isla", "jarvis", "dots", "ventas"];
export const ORDENES = ["arrancar", "parar", "reiniciar", "estado", "instalar", "quitar"];

/** El acceso que deja `vibe instalar` en el inicio de Windows, y los que reemplaza. */
export const ACCESO = "Vibe Island.lnk";
export const ACCESOS_VIEJOS = ["Vibe Island Jarvis.lnk"];

const plano = (texto) => String(texto ?? "").toLowerCase().replaceAll(String.fromCharCode(92), "/");

/** `vibe`, `vibe parar`, `vibe arrancar jarvis dots`, `vibe arrancar --al-inicio`. */
export function leerOrden(argumentos) {
  const sueltos = argumentos.filter((a) => !a.startsWith("--")).map((a) => a.toLowerCase());
  const alInicio = argumentos.includes("--al-inicio");
  // Sin orden (doble clic en vibe.cmd) es "arrancar": prende lo que falte y muestra cómo quedó.
  const [orden = "arrancar", ...nombres] = sueltos;
  if (!ORDENES.includes(orden)) return { orden: "ayuda", error: orden === "ayuda" ? null : `No conozco la orden "${orden}".` };
  const ajena = nombres.find((nombre) => !PARTES.includes(nombre));
  if (ajena) return { orden: "ayuda", error: `No conozco "${ajena}". Las partes son: ${PARTES.join(", ")}.` };
  return { orden, partes: nombres.length ? PARTES.filter((parte) => nombres.includes(parte)) : PARTES, alInicio };
}

/**
 * A qué parte pertenece un proceso de Windows ({ nombre, linea, ruta }), o null si no es nuestro.
 * Dots no aparece: se reconoce y se apaga a sí mismo (tools/dots/procesos.mjs).
 */
export function parteDe(proceso) {
  const nombre = plano(proceso?.nombre);
  const linea = plano(proceso?.linea);
  const ruta = plano(proceso?.ruta) || linea;
  if (nombre === "fly-island.exe") return "isla";
  if (nombre === "jarvis.exe" && ruta.includes("/tools/jarvis/bin/jarvis.exe")) return "jarvis";
  // El vigilante es ventas.py sin opciones; `ventas.py --estado` es una consulta que termina sola.
  if (nombre.startsWith("python") && /\/tools\/ventas\/ventas\.py"?\s*$/.test(linea)) return "ventas";
  return null;
}

/** Los procesos de cada parte: { isla: [pid], jarvis: [pid], ventas: [pid] }. */
export function repartir(procesos) {
  const partes = { isla: [], jarvis: [], ventas: [] };
  for (const proceso of procesos) {
    const parte = parteDe(proceso);
    if (parte) partes[parte].push(proceso.pid);
  }
  return partes;
}

/** Hay que compilar si falta el programa o alguna fuente es más nueva que él (horas en milisegundos). */
export function faltaCompilar(fuentes, programa) {
  return programa == null || fuentes.some((hora) => hora > programa);
}

/** De varios fly-island.exe ({ ruta, hora }) el más nuevo, o null si no hay ninguno. */
export function masNuevo(candidatos) {
  return candidatos.reduce((mejor, uno) => (!mejor || uno.hora > mejor.hora ? uno : mejor), null)?.ruta ?? null;
}

/**
 * Qué vigila ventas según ventas.json: las fuentes listas y las que están prendidas pero sin terminar
 * de configurar. Sin ninguna lista no hay nada que arrancar.
 */
export function fuentesDeVentas(config, permisoML = false) {
  const listas = [];
  const faltan = [];
  const tienda = config?.tiendanube;
  if (config?.mercadolibre?.activo) (permisoML ? listas : faltan).push(permisoML ? "Mercado Libre" : "Mercado Libre sin autorizar");
  if (tienda?.activo) (tienda.tienda_id && tienda.token ? listas : faltan).push(tienda.tienda_id && tienda.token ? "Tienda Nube" : "Tienda Nube sin tienda_id o token");
  return { listas, faltan };
}

/**
 * El acceso del inicio de Windows. Con conhost --headless Node corre sin ninguna ventana;
 * sin conhost, el acceso apunta a Node y Windows lo abre minimizado.
 */
export function acceso({ conhost, node, guion }) {
  const orden = `"${guion}" arrancar --al-inicio`;
  return conhost ? { destino: conhost, argumentos: `--headless "${node}" ${orden}` } : { destino: node, argumentos: orden };
}

/** Una fila del estado: nombre, cómo está y un detalle, en columnas. */
export function fila(nombre, andando, detalle = "") {
  return `${nombre.padEnd(22)} ${(andando ? "andando" : "apagado").padEnd(9)} ${detalle}`.trimEnd();
}
