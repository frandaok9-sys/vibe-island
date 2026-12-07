import assert from "node:assert/strict";
import test from "node:test";
import { acceso, faltaCompilar, fuentesDeVentas, leerOrden, masNuevo, PARTES, parteDe, repartir } from "../../tools/vibe/partes.mjs";

// Windows paths, written with forward slashes here.
const win = (ruta) => ruta.replaceAll("/", String.fromCharCode(92));

test("vibe reads the order and the parts it applies to", () => {
  assert.deepEqual(leerOrden([]), { orden: "arrancar", partes: PARTES, alInicio: false });
  assert.deepEqual(leerOrden(["arrancar", "--al-inicio"]), { orden: "arrancar", partes: PARTES, alInicio: true });
  // Parts keep their start order whatever order they are named in.
  assert.deepEqual(leerOrden(["reiniciar", "Dots", "isla"]).partes, ["isla", "dots"]);
  assert.equal(leerOrden(["bailar"]).orden, "ayuda");
  assert.match(leerOrden(["parar", "spotify"]).error, /spotify/);
  assert.equal(leerOrden(["ayuda"]).error, null);
});

test("vibe only claims the processes that are its own", () => {
  const ventas = win("C:/dev/vibe-island/tools/ventas/ventas.py");
  assert.equal(parteDe({ nombre: "fly-island.exe" }), "isla");
  assert.equal(parteDe({ nombre: "jarvis.exe", ruta: win("C:/dev/vibe-island/tools/jarvis/bin/jarvis.exe") }), "jarvis");
  assert.equal(parteDe({ nombre: "jarvis.exe", ruta: win("C:/juegos/jarvis.exe") }), null);
  assert.equal(parteDe({ nombre: "pythonw.exe", linea: `pythonw "${ventas}"` }), "ventas");
  assert.equal(parteDe({ nombre: "pythonw3.13.exe", linea: `pythonw ${ventas}  ` }), "ventas");
  // A one-off question to ventas, another Python program, and a program that is not Python.
  assert.equal(parteDe({ nombre: "python.exe", linea: `python "${ventas}" --estado` }), null);
  assert.equal(parteDe({ nombre: "python.exe", linea: win("python C:/Users/x/ml_fotos.py") }), null);
  assert.equal(parteDe({ nombre: "notepad.exe", linea: `notepad ${ventas}` }), null);
  assert.equal(parteDe(undefined), null);
  assert.deepEqual(
    repartir([{ pid: 1, nombre: "fly-island.exe" }, { pid: 2, nombre: "python.exe", linea: "python x.py" }, { pid: 3, nombre: "pythonw.exe", linea: `pythonw "${ventas}"` }]),
    { isla: [1], jarvis: [], ventas: [3] },
  );
});

test("Jarvis is rebuilt when a source is newer than the program", () => {
  assert.ok(faltaCompilar([10, 20], null));
  assert.ok(faltaCompilar([10, 30], 20));
  assert.ok(!faltaCompilar([10, 20], 20));
});

test("the newest island build wins", () => {
  assert.equal(masNuevo([{ ruta: "a", hora: 5 }, { ruta: "b", hora: 9 }, { ruta: "c", hora: 7 }]), "b");
  assert.equal(masNuevo([]), null);
});

test("ventas starts only with a source that is ready", () => {
  const config = { mercadolibre: { activo: true }, tiendanube: { activo: true, tienda_id: "", token: "" } };
  assert.deepEqual(fuentesDeVentas(config, false), { listas: [], faltan: ["Mercado Libre sin autorizar", "Tienda Nube sin tienda_id o token"] });
  assert.deepEqual(fuentesDeVentas(config, true).listas, ["Mercado Libre"]);
  assert.deepEqual(fuentesDeVentas({ mercadolibre: { activo: false }, tiendanube: { activo: true, tienda_id: "1", token: "t" } }).listas, ["Tienda Nube"]);
  assert.deepEqual(fuentesDeVentas(null, true), { listas: [], faltan: [] });
});

test("the startup shortcut runs Node without a window when it can", () => {
  const node = win("C:/Program Files/nodejs/node.exe");
  const guion = win("C:/dev/vibe-island/tools/vibe/vibe.mjs");
  const conhost = win("C:/Windows/System32/conhost.exe");
  assert.deepEqual(acceso({ conhost, node, guion }), { destino: conhost, argumentos: `--headless "${node}" "${guion}" arrancar --al-inicio` });
  assert.deepEqual(acceso({ conhost: null, node, guion }), { destino: node, argumentos: `"${guion}" arrancar --al-inicio` });
});
