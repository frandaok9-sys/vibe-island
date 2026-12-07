// Los procesos que dots dejó andando (el puente y OpenDots), reconocidos antes de apagarlos.
// Windows vuelve a usar los números de proceso: después de reiniciar la PC, el número guardado
// puede ser de otro programa, y `taskkill /T /F` se lo llevaría puesto con todo lo que abrió.
import { spawnSync } from "node:child_process";

/** Qué tiene en su línea de comando cada proceso que lanza dots. */
export const MARCAS = { puente: "puente.mjs", opendots: "dist/server/server/index.js" };

/** Si esa línea de comando es la de un proceso de Node que lanzó dots con `marca`. */
export function esNuestro(linea, marca) {
  if (!linea || !marca) return false;
  const texto = linea.toLowerCase().replaceAll(String.fromCharCode(92), "/");
  return /(^|[/"\s])node(\.exe)?["\s]/.test(texto) && texto.includes(marca.toLowerCase());
}

/** La línea de comando de cada proceso de `pids` que sigue vivo: { pid: linea }. */
export function lineasDeComando(pids) {
  const numeros = pids.map(Number).filter((pid) => Number.isInteger(pid) && pid > 0);
  if (!numeros.length) return {};
  const filtro = numeros.map((pid) => `ProcessId=${pid}`).join(" OR ");
  const pedido = `Get-CimInstance Win32_Process -Filter '${filtro}' | ForEach-Object { "$($_.ProcessId)\`t$($_.CommandLine)" }`;
  const hecho = spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", pedido], { encoding: "utf8", windowsHide: true });
  const lineas = {};
  for (const renglon of (hecho.stdout ?? "").split(/\r?\n/)) {
    const corte = renglon.indexOf("\t");
    if (corte > 0) lineas[renglon.slice(0, corte).trim()] = renglon.slice(corte + 1);
  }
  return lineas;
}
