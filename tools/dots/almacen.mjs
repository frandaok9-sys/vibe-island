// Dots para Vibe Island: dónde vive todo. Una carpeta de archivos simples en
// %LOCALAPPDATA%\VibeIsland\dots, para que el servicio, el servidor MCP y vos (con el Bloc de
// notas u Obsidian) lean y escriban lo mismo sin base de datos.
//
//   contexto\*.md      notas del contexto compartido entre IAs (una por archivo)
//   paginas\*.md       documentos que escriben los Dots o vos
//   conversaciones\    el chat con cada Dot
//   trabajo\<dot>\     la carpeta de trabajo de cada Dot
//   dots.json, rutinas.json, foco.json, ajustes.json, servicio.json
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const RAIZ = process.env.DOTS_HOME
  || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "VibeIsland", "dots");

export const carpeta = (...partes) => path.join(RAIZ, ...partes);

export function asegurar() {
  for (const nombre of ["contexto", "paginas", "conversaciones", "trabajo"]) fs.mkdirSync(carpeta(nombre), { recursive: true });
}

/** Escribe entero o no escribe: a un archivo temporal y después lo renombra. */
export function escribir(archivo, texto) {
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  const temporal = `${archivo}.${process.pid}.${randomBytes(3).toString("hex")}.tmp`;
  fs.writeFileSync(temporal, texto, "utf8");
  try {
    fs.renameSync(temporal, archivo);
  } catch (error) {
    fs.rmSync(temporal, { force: true });
    throw error;
  }
}

export function leerJson(nombre, porDefecto) {
  try {
    return JSON.parse(fs.readFileSync(carpeta(nombre), "utf8"));
  } catch {
    return porDefecto;
  }
}

export function escribirJson(nombre, valor) {
  escribir(carpeta(nombre), JSON.stringify(valor, null, 2));
}

export function nuevoId() {
  return randomBytes(5).toString("hex");
}

/** "Plan de la semana" -> "plan-de-la-semana": sirve de nombre de archivo y de id. */
export function slug(texto) {
  const limpio = String(texto ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/g, "");
  return limpio || "nota";
}

const CAMPOS = ["titulo", "etiquetas", "fijada", "autor", "creada", "actualizada"];

function leerDocumento(archivo) {
  const crudo = fs.readFileSync(archivo, "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const id = path.basename(archivo, ".md");
  const partes = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(crudo);
  const datos = {};
  for (const linea of partes ? partes[1].split("\n") : []) {
    const corte = linea.indexOf(":");
    if (corte > 0) datos[linea.slice(0, corte).trim()] = linea.slice(corte + 1).trim();
  }
  const modificado = fs.statSync(archivo).mtime.toISOString();
  return {
    id,
    titulo: datos.titulo || id,
    etiquetas: (datos.etiquetas || "").split(",").map((e) => e.trim()).filter(Boolean),
    fijada: datos.fijada === "true",
    autor: datos.autor || "vos",
    creada: datos.creada || modificado,
    actualizada: datos.actualizada || modificado,
    texto: (partes ? partes[2] : crudo).trim(),
  };
}

function serializar(doc) {
  const linea = (valor) => String(valor ?? "").replace(/[\r\n]+/g, " ").trim();
  const cabecera = CAMPOS.map((campo) => `${campo}: ${campo === "etiquetas" ? doc.etiquetas.map(linea).join(", ") : linea(doc[campo])}`);
  return `---\n${cabecera.join("\n")}\n---\n\n${doc.texto.trim()}\n`;
}

/** Una carpeta de documentos Markdown con cabecera: el contexto compartido o las páginas. */
export function coleccion(nombre) {
  const base = carpeta(nombre);
  const archivoDe = (id) => path.join(base, `${slug(id)}.md`);
  const todos = () => {
    let archivos = [];
    try { archivos = fs.readdirSync(base).filter((a) => a.endsWith(".md")); } catch { return []; }
    const docs = [];
    for (const archivo of archivos) {
      try { docs.push(leerDocumento(path.join(base, archivo))); } catch { /* un archivo roto no tapa a los demás */ }
    }
    return docs.sort((a, b) => Number(b.fijada) - Number(a.fijada) || b.actualizada.localeCompare(a.actualizada));
  };
  const leer = (id) => {
    try { return leerDocumento(archivoDe(id)); } catch { return null; }
  };
  /** Crea o actualiza. Sin id, lo saca del título y no pisa una nota que ya exista con ese nombre. */
  const guardar = ({ id, titulo, texto, etiquetas, fijada, autor }) => {
    const ahora = new Date().toISOString();
    const previo = id ? leer(id) : null;
    let destino = previo ? previo.id : slug(id || titulo);
    if (!previo) {
      for (let n = 2; fs.existsSync(archivoDe(destino)); n++) destino = `${slug(id || titulo)}-${n}`;
    }
    const doc = {
      id: destino,
      titulo: String(titulo ?? previo?.titulo ?? destino).trim().slice(0, 160) || destino,
      texto: String(texto ?? previo?.texto ?? "").slice(0, 200_000),
      etiquetas: (Array.isArray(etiquetas) ? etiquetas : previo?.etiquetas ?? []).map((e) => String(e).trim().toLowerCase()).filter(Boolean).slice(0, 12),
      fijada: typeof fijada === "boolean" ? fijada : previo?.fijada ?? false,
      autor: String(autor ?? previo?.autor ?? "vos").slice(0, 60),
      creada: previo?.creada ?? ahora,
      actualizada: ahora,
    };
    escribir(archivoDe(destino), serializar(doc));
    return doc;
  };
  /** Suma texto al final de una nota (la crea si no existe): para bitácoras. */
  const agregar = ({ id, titulo, linea, etiquetas, autor }) => {
    const previo = leer(id);
    return guardar({ id, titulo: previo?.titulo ?? titulo, texto: `${previo ? `${previo.texto}\n` : ""}${linea}`, etiquetas: previo?.etiquetas ?? etiquetas, autor: previo?.autor ?? autor });
  };
  const borrar = (id) => {
    const archivo = archivoDe(id);
    if (!fs.existsSync(archivo)) return false;
    fs.rmSync(archivo);
    return true;
  };
  /** Búsqueda simple por palabras: pesa más el título y las etiquetas que el texto. */
  const buscar = (consulta, limite = 8) => {
    const palabras = slug(consulta).split("-").filter((p) => p.length > 1);
    if (palabras.length === 0) return todos().slice(0, limite);
    const puntuar = (doc) => {
      const titulo = slug(doc.titulo), etiquetas = slug(doc.etiquetas.join(" "));
      const texto = doc.texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      let puntos = 0;
      for (const palabra of palabras) {
        if (titulo.includes(palabra)) puntos += 5;
        if (etiquetas.includes(palabra)) puntos += 3;
        if (texto.includes(palabra)) puntos += 1 + Math.min(3, texto.split(palabra).length - 2);
      }
      return puntos;
    };
    return todos().map((doc) => ({ doc, puntos: puntuar(doc) })).filter((r) => r.puntos > 0)
      .sort((a, b) => b.puntos - a.puntos).slice(0, limite).map((r) => r.doc);
  };
  return { todos, leer, guardar, agregar, borrar, buscar };
}

export const contexto = coleccion("contexto");
export const paginas = coleccion("paginas");

// "carpeta" es dónde está clonado OpenDots (vacío: al lado de este repo) y "atajo" el de preguntar desde la isla.
export const AJUSTES = { puerto: 47340, modelo: "sonnet", claude: "", opendots: "http://127.0.0.1:4310", carpeta: "", atajo: "Ctrl+Shift+Space" };

export function ajustes() {
  return { ...AJUSTES, ...leerJson("ajustes.json", {}) };
}

/**
 * El resumen que se le da a cualquier IA: las notas fijadas enteras y el índice del resto. Es lo
 * mismo que copiás a mano para pegar en una IA sin MCP.
 */
export function resumenContexto({ limite = 6000 } = {}) {
  const notas = contexto.todos();
  if (notas.length === 0) return "Todavía no hay notas en el contexto compartido.";
  const fijadas = notas.filter((n) => n.fijada);
  const resto = notas.filter((n) => !n.fijada);
  const partes = [];
  let usado = 0;
  for (const nota of fijadas) {
    const bloque = `## ${nota.titulo}\n${nota.texto}`;
    if (usado + bloque.length > limite) { partes.push(`## ${nota.titulo}\n(larga: pedila por su id "${nota.id}")`); continue; }
    partes.push(bloque);
    usado += bloque.length;
  }
  if (resto.length > 0) {
    partes.push(`## Otras notas (pedilas por id o buscalas)\n${resto.slice(0, 40).map((n) =>
      `- ${n.titulo} [id: ${n.id}${n.etiquetas.length ? `; ${n.etiquetas.join(", ")}` : ""}]`).join("\n")}`);
  }
  return partes.join("\n\n");
}
