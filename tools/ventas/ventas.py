"""Vibe Island: tus ventas de Mercado Libre y Tienda Nube, en la isla.

Cada minuto y medio mira tus ventas nuevas y preguntas sin responder y las manda a la isla por el
webhook local (plugin "Webhook local"). Solo usa la biblioteca estándar de Python.

    python ventas.py            vigila sin parar (ventas.cmd lo corre sin ventana)
    python ventas.py --una-vez  una sola pasada, y muestra qué encontró
    python ventas.py --prueba   manda tres avisos de prueba a la isla
    python ventas.py --estado   qué está configurado (sin mostrar claves)

Configuración: %LOCALAPPDATA%\\VibeIsland\\ventas.json (se crea sola la primera vez).
Mercado Libre usa el permiso de ml-fotos (%USERPROFILE%\\.ml-fotos): config.json con tu app y
tokens.json, que se renueva solo y se comparte con ml-fotos. Tienda Nube necesita tienda_id y token.
"""
import json
import msvcrt
import os
import pathlib
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime

HOME = pathlib.Path(os.environ.get("LOCALAPPDATA", pathlib.Path.home())) / "VibeIsland"
CONFIG, STATE, LOG, LOCK = (HOME / n for n in ("ventas.json", "ventas-estado.json", "ventas.log", "ventas.lock"))
ML_API, TN_API = "https://api.mercadolibre.com", "https://api.tiendanube.com/v1"
DEFAULTS = {
    "cada_segundos": 90,
    "mercadolibre": {"activo": True, "carpeta": str(pathlib.Path.home() / ".ml-fotos"), "preguntas": True},
    "tiendanube": {"activo": False, "tienda_id": "", "token": "", "user_agent": "Vibe Island ventas"},
}
KEEP_IDS = 500


class Falta(Exception):
    """Algo que el usuario tiene que configurar; se avisa una vez, sin cortar el resto."""


def leer(path, default=None):
    try:
        return json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def guardar(path, data):
    path = pathlib.Path(path)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, path)


def log(texto):
    HOME.mkdir(parents=True, exist_ok=True)
    if LOG.exists() and LOG.stat().st_size > 200_000:
        LOG.replace(LOG.with_suffix(".log.1"))
    with LOG.open("a", encoding="utf-8") as f:
        f.write(f"{datetime.now():%Y-%m-%d %H:%M:%S} {texto}\n")


def config():
    HOME.mkdir(parents=True, exist_ok=True)
    c = leer(CONFIG)
    if c is None:
        guardar(CONFIG, DEFAULTS)
        c = DEFAULTS
    for key, value in DEFAULTS.items():
        c[key] = {**value, **c.get(key, {})} if isinstance(value, dict) else c.get(key, value)
    return c


def http(metodo, url, headers=None, data=None, form=None):
    body, h = None, {"Accept": "application/json", **(headers or {})}
    if form is not None:
        body = urllib.parse.urlencode(form).encode()
        h["Content-Type"] = "application/x-www-form-urlencoded"
    elif data is not None:
        body = json.dumps(data).encode()
        h["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=body, headers=h, method=metodo)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            raw = r.read()
            return r.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw)
        except ValueError:
            return e.code, {"message": raw[:200].decode("utf-8", "replace")}


def pesos(valor):
    return "$ " + f"{round(float(valor or 0)):,}".replace(",", ".")


# ---------- la isla ----------
def isla():
    w = leer(HOME / "webhook.json")
    if not w or not w.get("url") or not w.get("token"):
        raise Falta("No encuentro el webhook de la isla: abrí la isla y prendé el plugin \"Webhook local\" en Ajustes → Plugins.")
    return w["url"].rstrip("/"), w["token"]


def avisar(app, cuerpo, url=None):
    base, token = isla()
    status, r = http("POST", base + "/notify", {"X-Island-Token": token}, {"app": app, "title": app, "body": cuerpo, "url": url})
    if status != 200:
        raise ConnectionError(f"la isla respondió {status}: {r}")


# ---------- Mercado Libre ----------
class MercadoLibre:
    def __init__(self, c):
        carpeta = pathlib.Path(os.path.expandvars(c["carpeta"]))
        self.app, self.tokens = carpeta / "config.json", carpeta / "tokens.json"
        self.preguntas = c.get("preguntas", True)

    def token(self, forzar=False):
        t = leer(self.tokens)
        if not t:
            raise Falta("Mercado Libre: falta autorizar la app una vez (python ml_fotos.py auth).")
        if not forzar and t.get("expires_at", 0) - time.time() > 300:
            return t
        app = leer(self.app) or {}
        status, r = http("POST", ML_API + "/oauth/token", form={
            "grant_type": "refresh_token", "client_id": app.get("client_id", ""),
            "client_secret": app.get("client_secret", ""), "refresh_token": t.get("refresh_token", "")})
        if status != 200:
            # ml-fotos pudo haberlo renovado recién: el permiso viejo ya no sirve, el del archivo sí.
            otro = leer(self.tokens) or {}
            if otro.get("refresh_token") != t.get("refresh_token") and otro.get("expires_at", 0) - time.time() > 300:
                return otro
            raise Falta(f"Mercado Libre: no pude renovar el permiso ({status}); volvé a autorizar (python ml_fotos.py auth).")
        nuevo = {"access_token": r["access_token"], "refresh_token": r.get("refresh_token") or t.get("refresh_token"),
                 "expires_at": time.time() + int(r.get("expires_in", 21600)), "user_id": r.get("user_id") or t.get("user_id")}
        guardar(self.tokens, nuevo)
        return nuevo

    def get(self, ruta):
        for forzar in (False, True):
            status, r = http("GET", ML_API + ruta, {"Authorization": "Bearer " + self.token(forzar)["access_token"]})
            if status != 401:
                break
        if status >= 400:
            raise ConnectionError(f"Mercado Libre {ruta.split('?')[0]} respondió {status}")
        return r

    def uid(self):
        return self.token().get("user_id") or self.get("/users/me")["id"]

    def ventas_de_hoy(self):
        desde = datetime.now().astimezone().replace(hour=0, minute=0, second=0, microsecond=0).isoformat(timespec="milliseconds")
        r = self.get(f"/orders/search?seller={self.uid()}&order.date_created.from={urllib.parse.quote(desde)}&sort=date_desc&limit=50")
        return [o for o in r.get("results", []) if o.get("status") in ("paid", "confirmed")]

    def preguntas_sin_responder(self):
        if not self.preguntas:
            return []
        r = self.get(f"/questions/search?seller_id={self.uid()}&status=UNANSWERED&api_version=4&sort_fields=date_created&sort_types=DESC&limit=50")
        return r.get("questions", [])


def nuevas_de_ml(ml, estado, avisos):
    ventas = ml.ventas_de_hoy()
    hoy = sorted(ventas, key=lambda o: o.get("date_created", ""))
    for n, o in enumerate(hoy, 1):
        clave = str(o["id"])
        if clave in estado["ml"]:
            continue
        items = o.get("order_items") or [{}]
        titulo = (items[0].get("item") or {}).get("title", "una publicación")
        cantidad = sum(i.get("quantity", 1) for i in items)
        detalle = f"{cantidad} × {titulo}" if cantidad > 1 else titulo
        avisos.append(("ml", clave, "Mercado Libre", f"¡Vendiste! {detalle} · {pesos(o.get('total_amount'))} · {n}.ª venta de hoy",
                       f"https://www.mercadolibre.com.ar/ventas/{o['id']}/detalle"))
    for q in ml.preguntas_sin_responder():
        clave = f"q{q['id']}"
        if clave not in estado["ml"]:
            avisos.append(("ml", clave, "Mercado Libre", f"Pregunta nueva: {q.get('text', '').strip()[:180]}",
                           "https://www.mercadolibre.com.ar/preguntas/vendedor"))


# ---------- Tienda Nube ----------
def nuevas_de_tn(c, estado, avisos):
    if not c.get("tienda_id") or not c.get("token"):
        raise Falta("Tienda Nube: completá tienda_id y token en ventas.json.")
    desde = datetime.now().astimezone().replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
    url = f"{TN_API}/{c['tienda_id']}/orders?created_at_min={urllib.parse.quote(desde)}&per_page=50"
    status, r = http("GET", url, {"Authentication": "bearer " + c["token"], "User-Agent": c.get("user_agent") or "Vibe Island ventas"})
    if status >= 400:
        raise ConnectionError(f"Tienda Nube respondió {status}")
    pedidos = sorted([p for p in r if p.get("status") != "cancelled"], key=lambda p: p.get("created_at", ""))
    for n, p in enumerate(pedidos, 1):
        clave = str(p["id"])
        if clave in estado["tn"]:
            continue
        productos = p.get("products") or [{}]
        detalle = productos[0].get("name", "un producto") + (f" y {len(productos) - 1} más" if len(productos) > 1 else "")
        pago = "" if p.get("payment_status") == "paid" else " · pago pendiente"
        avisos.append(("tn", clave, "Tienda Nube", f"¡Nueva venta! #{p.get('number', '')} {detalle} · {pesos(p.get('total'))}{pago} · {n}.ª de hoy",
                       None))


# ---------- vuelta ----------
def pasada(c, estado, mostrar=False):
    avisos, faltas, listas = [], [], set()
    fuentes = []
    if c["mercadolibre"]["activo"]:
        fuentes.append(("ml", lambda: nuevas_de_ml(MercadoLibre(c["mercadolibre"]), estado, avisos)))
    if c["tiendanube"]["activo"]:
        fuentes.append(("tn", lambda: nuevas_de_tn(c["tiendanube"], estado, avisos)))
    for nombre, mirar in fuentes:
        try:
            mirar()
            listas.add(nombre)
        except Falta as f:
            faltas.append(str(f))
        except Exception as e:  # una caída de red no corta la otra fuente
            log(f"{nombre}: {e}")
    for fuente, clave, app, cuerpo, url in avisos:
        # La primera vez que una fuente responde solo se anota lo que ya había, sin llenar la isla.
        primera = not estado.get("visto_" + fuente)
        if not primera:
            avisar(app, cuerpo, url)
            log(f"aviso {app}: {cuerpo}")
        estado[fuente] = (estado[fuente] + [clave])[-KEEP_IDS:]
        if mostrar:
            print(("(ya estaba) " if primera else "") + f"{app}: {cuerpo}")
    for fuente in listas:
        estado["visto_" + fuente] = True
    guardar(STATE, estado)
    return faltas


def main(args):
    c = config()
    if "--estado" in args:
        ml, tn = c["mercadolibre"], c["tiendanube"]
        print(f"Config: {CONFIG}\nMercado Libre: {'activo' if ml['activo'] else 'apagado'}, "
              f"permiso {'listo' if (pathlib.Path(os.path.expandvars(ml['carpeta'])) / 'tokens.json').exists() else 'falta autorizar'}\n"
              f"Tienda Nube: {'activo' if tn['activo'] else 'apagado'}, token {'cargado' if tn.get('token') else 'falta'}")
        return
    if "--prueba" in args:
        avisar("Mercado Libre", f"¡Vendiste! Lámpara de prueba · {pesos(25000)} · 1.ª venta de hoy")
        avisar("Tienda Nube", f"¡Nueva venta! #1001 Lámpara de prueba · {pesos(31500)} · 1.ª de hoy")
        avisar("Mercado Libre", "Pregunta nueva: ¿Hacen envíos a Córdoba?")
        print("Listo: mirá la isla.")
        return
    estado = {"ml": [], "tn": [], **(leer(STATE) or {})}
    if "--una-vez" in args:
        for f in pasada(c, estado, mostrar=True):
            print(f)
        return
    lock = open(LOCK, "a+")
    try:
        msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
    except OSError:
        if sys.stdout:  # pythonw no tiene consola
            print("Ya hay un vigilante de ventas corriendo.")
        return
    log("arranca")
    avisadas = set()
    while True:
        c = config()
        try:
            for f in pasada(c, estado):
                if f not in avisadas:  # cada problema de configuración se avisa una sola vez
                    avisadas.add(f)
                    log(f)
                    avisar("Ventas", f)
        except Exception as e:
            log(f"vuelta: {e}")
        time.sleep(max(30, int(c.get("cada_segundos", 90))))


if __name__ == "__main__":
    main(sys.argv[1:])
