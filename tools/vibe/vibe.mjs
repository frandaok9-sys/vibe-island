#!/usr/bin/env node
// vibe: un solo comando para la isla, Jarvis, Dots y el vigilante de ventas.
//
//   vibe                 prende lo que esté apagado y muestra cómo quedó
//   vibe estado          qué está andando y si arranca con Windows
//   vibe parar           apaga todo
//   vibe reiniciar       apaga y vuelve a prender
//   vibe instalar        deja un acceso en el inicio de Windows que prende todo, sin ventana
//   vibe quitar          saca ese acceso
//
// Después de arrancar, parar o reiniciar podés nombrar partes: vibe reiniciar jarvis, vibe parar dots ventas.
// Las partes son: isla, jarvis, dots, ventas. Lo que va pasando queda en %LOCALAPPDATA%\VibeIsland\vibe.log.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ajustes } from "../dots/almacen.mjs";
import { ACCESO, ACCESOS_VIEJOS, acceso, faltaCompilar, fila, fuentesDeVentas, leerOrden, masNuevo, repartir } from "./partes.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, "..", "..");
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
const DATOS = path.join(LOCAL, "VibeIsland");
const REGISTRO = path.join(DATOS, "vibe.log");
const INICIO = path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "Microsoft", "Windows", "Start Menu", "Programs", "Startup");
const JARVIS = path.join(RAIZ, "tools", "jarvis");
const JARVIS_EXE = path.join(JARVIS, "bin", "jarvis.exe");
const DOTS_CLI = path.join(RAIZ, "tools", "dots", "cli.mjs");
const VENTAS = path.join(RAIZ, "tools", "ventas", "ventas.py");
// La isla compilada acá, o la instalada con el instalador: corre la más nueva.
const ISLAS = [path.join(RAIZ, "src-tauri", "target", "release", "fly-island.exe"), path.join(LOCAL, "Vibe Island", "fly-island.exe")];

const dormir = (ms) => new Promise((listo) => setTimeout(listo, ms));
const hora = (ruta) => fs.statSync(ruta, { throwIfNoEntry: false })?.mtimeMs ?? null;
const correr = (programa, args, opciones = {}) => spawnSync(programa, args, { encoding: "utf8", windowsHide: true, ...opciones });

// Si quien lee la salida se va antes (vibe estado | head), el comando sigue hasta terminar.
process.stdout.on("error", () => {});

/** Lo que se dice va a la pantalla y al registro: al arrancar con Windows no hay pantalla. */
function decir(texto = "") {
  console.log(texto);
  try {
    fs.mkdirSync(DATOS, { recursive: true });
    if ((fs.statSync(REGISTRO, { throwIfNoEntry: false })?.size ?? 0) > 200_000) fs.renameSync(REGISTRO, `${REGISTRO}.1`);
    const ahora = new Date().toLocaleString("sv-SE");
    fs.appendFileSync(REGISTRO, texto.split("\n").map((linea) => `${ahora} ${linea}\n`).join(""), "utf8");
  } catch {
    // El registro es una ayuda: si no se puede escribir, el comando sigue igual.
  }
}

/** Los procesos de la isla, Jarvis y Python que hay ahora, repartidos por parte. */
function vivos() {
  const pedido = "[Console]::OutputEncoding = [Text.Encoding]::UTF8; ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_Process -Filter \"Name='fly-island.exe' OR Name='jarvis.exe' OR Name LIKE 'python%'\" | ForEach-Object { @{ pid = $_.ProcessId; nombre = $_.Name; linea = $_.CommandLine; ruta = $_.ExecutablePath } })";
  const hecho = correr("powershell", ["-NoProfile", "-NonInteractive", "-Command", pedido]);
  try {
    return repartir([].concat(JSON.parse(hecho.stdout.trim() || "[]")));
  } catch {
    throw new Error("No pude leer los procesos de Windows (PowerShell no respondió).");
  }
}

async function responde(url) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok;
  } catch {
    return false;
  }
}

/** Un programa que sigue vivo cuando este comando termina. */
function soltar(programa, args, cwd) {
  return new Promise((listo, fallo) => {
    const proceso = spawn(programa, args, { cwd, detached: true, windowsHide: true, stdio: "ignore" });
    proceso.once("error", fallo);
    proceso.once("spawn", () => {
      proceso.unref();
      listo();
    });
  });
}

async function esperarQue(parte, andando, segundos) {
  for (let i = 0; i < segundos * 2; i++) {
    if (vivos()[parte].length > 0 === andando) return true;
    await dormir(500);
  }
  return false;
}

/** Apaga a la fuerza y confirma mirando de nuevo: un proceso puede irse solo cuando cae el que lo abrió. */
function matar(parte, pids, arbol = false) {
  for (const pid of pids) correr("taskkill", ["/PID", String(pid), "/F", ...(arbol ? ["/T"] : [])]);
  return esperarQue(parte, false, 5);
}

/** Las fuentes de ventas.json, mirando si Mercado Libre ya tiene su permiso (como ventas.py --estado). */
function ventas() {
  let config = null;
  try {
    config = JSON.parse(fs.readFileSync(path.join(DATOS, "ventas.json"), "utf8"));
  } catch {
    // Sin ventas.json todavía no hay nada configurado.
  }
  const carpeta = String(config?.mercadolibre?.carpeta ?? "").replace(/%([^%]+)%/g, (_, nombre) => process.env[nombre] ?? "");
  return fuentesDeVentas(config, carpeta !== "" && fs.existsSync(path.join(carpeta, "tokens.json")));
}

const jarvisViejo = () => faltaCompilar(fs.readdirSync(JARVIS).filter((nombre) => nombre.endsWith(".cs")).map((nombre) => hora(path.join(JARVIS, nombre))), hora(JARVIS_EXE));
const dotsUrls = () => {
  const { puerto, opendots } = ajustes();
  return { puente: `http://127.0.0.1:${puerto}/salud`, dots: `${opendots}/api/focus`, ver: opendots };
};

// Cada parte sabe prenderse y apagarse, y devuelve una frase con lo que pasó.
const PARTE = {
  isla: {
    nombre: "Isla",
    async arrancar(antes) {
      if (antes.isla.length) return "ya estaba andando";
      const exe = masNuevo(ISLAS.map((ruta) => ({ ruta, hora: hora(ruta) })).filter((uno) => uno.hora != null));
      if (!exe) return "no encuentro fly-island.exe: compilala con pnpm tauri build --no-bundle";
      await soltar(exe, [], exe.startsWith(RAIZ) ? path.join(RAIZ, "src-tauri") : path.dirname(exe));
      return (await esperarQue("isla", true, 10)) ? "prendida" : "no arrancó";
    },
    async parar(antes) {
      if (!antes.isla.length) return "no estaba andando";
      // La isla no tiene una orden para salir desde afuera. Las ventanas que tenga guardadas quedan
      // anotadas en el disco y las devuelve al volver a abrirse.
      return (await matar("isla", antes.isla)) ? "apagada" : "no se pudo apagar";
    },
  },
  jarvis: {
    nombre: "Jarvis",
    async arrancar(antes) {
      if (antes.jarvis.length) return jarvisViejo() ? "ya estaba andando, con cambios sin compilar: vibe reiniciar jarvis" : "ya estaba andando";
      let aviso = "";
      if (jarvisViejo()) {
        const hecho = correr("cmd", ["/c", path.join(JARVIS, "build.cmd")]);
        if (hecho.status !== 0 && hora(JARVIS_EXE) == null) return `no se pudo compilar: ${(hecho.stdout || hecho.stderr || "").trim().split("\n").pop()}`;
        aviso = hecho.status === 0 ? " (recién compilado)" : " (no se pudo compilar: sigue la versión anterior)";
      }
      await soltar(JARVIS_EXE, [], JARVIS);
      return (await esperarQue("jarvis", true, 10)) ? `prendido${aviso}` : "no arrancó: mirá jarvis.cmd --estado";
    },
    async parar(antes) {
      if (!antes.jarvis.length) return "no estaba andando";
      correr(JARVIS_EXE, ["--salir"], { timeout: 10_000 });
      if (await esperarQue("jarvis", false, 5)) return "apagado";
      return (await matar("jarvis", vivos().jarvis, true)) ? "apagado a la fuerza (no respondió)" : "no se pudo apagar";
    },
  },
  dots: {
    nombre: "Dots",
    async arrancar() {
      const urls = dotsUrls();
      if ((await responde(urls.puente)) && (await responde(urls.dots))) return "ya estaba andando";
      // dots arranca el puente y OpenDots, y compila OpenDots si hace falta (un minuto la primera vez).
      const hecho = correr(process.execPath, [DOTS_CLI, "--sin-abrir"], { timeout: 300_000 });
      return hecho.status === 0 ? `prendido en ${urls.ver}` : `no arrancó: ${(hecho.stderr || hecho.stdout || "sin respuesta").trim().split("\n").pop()}`;
    },
    async parar() {
      const hecho = correr(process.execPath, [DOTS_CLI, "parar"], { timeout: 30_000 });
      return hecho.status === 0 ? (hecho.stdout.trim().replaceAll(/\r?\n/g, ", ") || "no estaba andando") : "no se pudo apagar";
    },
  },
  ventas: {
    nombre: "Ventas",
    async arrancar(antes) {
      if (antes.ventas.length) return "ya estaba andando";
      const { listas, faltan } = ventas();
      if (!listas.length) return `sin prender: ${faltan.length ? faltan.join(", ") : "no hay nada configurado"} (ventas.cmd --estado)`;
      if (correr("where", ["pythonw"]).status !== 0) return "no encuentro Python (pythonw) en esta PC";
      await soltar("pythonw", [VENTAS], path.dirname(VENTAS));
      return (await esperarQue("ventas", true, 10)) ? "prendido" : `no arrancó: mirá ${path.join(DATOS, "ventas.log")}`;
    },
    async parar(antes) {
      if (!antes.ventas.length) return "no estaba andando";
      return (await matar("ventas", antes.ventas, true)) ? "apagado" : "no se pudo apagar";
    },
  },
};

async function hacer(accion, partes) {
  // Al apagar, primero lo que le habla a la isla y la isla al final.
  for (const parte of accion === "parar" ? [...partes].reverse() : partes) {
    let frase;
    try {
      frase = await PARTE[parte][accion](vivos());
    } catch (error) {
      frase = `falló: ${error.message}`;
    }
    decir(`${PARTE[parte].nombre}: ${frase}`);
  }
}

async function estado() {
  const ahora = vivos();
  const urls = dotsUrls();
  const dots = (await responde(urls.puente)) && (await responde(urls.dots));
  const { listas, faltan } = ventas();
  decir(fila("Isla", ahora.isla.length > 0));
  decir(fila("Jarvis", ahora.jarvis.length > 0, jarvisViejo() ? "con cambios sin compilar" : ""));
  decir(fila("Dots", dots, dots ? urls.ver : ""));
  decir(fila("Ventas", ahora.ventas.length > 0, [listas.length ? `vigila ${listas.join(" y ")}` : "", faltan.join(", ")].filter(Boolean).join("; ") || "sin configurar"));
  const instalado = fs.existsSync(path.join(INICIO, ACCESO));
  decir(`${"Inicio con Windows".padEnd(22)} ${instalado ? "instalado" : "sin instalar: vibe instalar"}`);
  const viejos = ACCESOS_VIEJOS.filter((nombre) => fs.existsSync(path.join(INICIO, nombre)));
  if (viejos.length) decir(`Accesos de antes en el inicio: ${viejos.join(", ")} (vibe instalar los reemplaza)`);
}

function instalar() {
  const conhost = path.join(process.env.WINDIR || path.join("C:", "Windows"), "System32", "conhost.exe");
  const { destino, argumentos } = acceso({ conhost: fs.existsSync(conhost) ? conhost : null, node: process.execPath, guion: path.join(AQUI, "vibe.mjs") });
  const icono = ISLAS.find((ruta) => fs.existsSync(ruta)) ?? "";
  const pedido = "$a = (New-Object -ComObject WScript.Shell).CreateShortcut($env:VIBE_ACCESO); $a.TargetPath = $env:VIBE_DESTINO; $a.Arguments = $env:VIBE_ARGUMENTOS; $a.WorkingDirectory = $env:VIBE_CARPETA; $a.WindowStyle = 7; $a.Description = 'Vibe Island: la isla, Jarvis, Dots y ventas'; if ($env:VIBE_ICONO) { $a.IconLocation = $env:VIBE_ICONO }; $a.Save()";
  fs.mkdirSync(INICIO, { recursive: true });
  const hecho = correr("powershell", ["-NoProfile", "-NonInteractive", "-Command", pedido], {
    env: { ...process.env, VIBE_ACCESO: path.join(INICIO, ACCESO), VIBE_DESTINO: destino, VIBE_ARGUMENTOS: argumentos, VIBE_CARPETA: AQUI, VIBE_ICONO: icono },
  });
  if (hecho.status !== 0 || !fs.existsSync(path.join(INICIO, ACCESO))) throw new Error(`No pude dejar el acceso en ${INICIO}. ${(hecho.stderr || "").trim().split("\n")[0]}`);
  decir(`Listo: al iniciar sesión en Windows se prenden la isla, Jarvis, Dots y ventas. Acceso: ${path.join(INICIO, ACCESO)}`);
  // Un solo acceso: el de antes arrancaba una parte sola y la prendería dos veces.
  for (const nombre of ACCESOS_VIEJOS) {
    if (!fs.existsSync(path.join(INICIO, nombre))) continue;
    fs.rmSync(path.join(INICIO, nombre), { force: true });
    decir(`Saqué el acceso de antes: ${nombre}`);
  }
}

function quitar() {
  const ruta = path.join(INICIO, ACCESO);
  if (!fs.existsSync(ruta)) return decir("No había ningún acceso en el inicio de Windows.");
  fs.rmSync(ruta, { force: true });
  decir("Listo: ya no arranca con Windows. Lo que está andando sigue andando (vibe parar lo apaga).");
}

async function principal(argumentos) {
  const { orden, partes, alInicio, error } = leerOrden(argumentos);
  if (orden === "ayuda") {
    if (error) console.error(`${error}\n`);
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 12).map((linea) => linea.replace(/^\/\/ ?/, "")).join("\n"));
    if (error) process.exitCode = 1;
    return;
  }
  if (alInicio) decir("Arranque con Windows.");
  if (orden === "instalar") return instalar();
  if (orden === "quitar") return quitar();
  if (orden === "parar" || orden === "reiniciar") await hacer("parar", partes);
  if (orden === "arrancar" || orden === "reiniciar") await hacer("arrancar", partes);
  if (orden !== "estado") decir();
  await estado();
}

principal(process.argv.slice(2)).catch((error) => {
  decir(`vibe: ${error.message}`);
  process.exitCode = 1;
});
