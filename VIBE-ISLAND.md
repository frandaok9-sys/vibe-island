# Vibe Island

Fork personal de [fly-island](https://github.com/flyl1u/fly-island) (GPL-3.0) adaptado para vibecoding: Claude Code al frente, música, y un **webhook local** para que cualquier script, build o automatización te avise en la isla.

> Licencia: GPL-3.0, igual que el original. Para uso personal no cambia nada; si algún día lo redistribuís, tiene que seguir siendo GPL-3.0 y con el código disponible.

## Qué cambia respecto de fly-island

| Cambio | Dónde |
| --- | --- |
| Idioma por defecto: español (si el sistema está en otro idioma no soportado) | `src/i18n/index.ts` |
| Abre en la página de **IA / Agentes** en vez de Tareas | `src/windows/island/lastPage.ts` |
| Avisos de WeChat y QQ apagados por defecto (se pueden prender en Ajustes) | `src/features/messages/*/storage.ts` |
| Actualización automática apagada: el canal de updates es el de fly-island y pisaría este fork | `src/features/updater/storage.ts` |
| Espejos chinos de GitHub apagados por defecto | `src/features/updater/storage.ts` |
| Host de plugins encendido (`plugins: true`) para poder cargar el webhook | `release-features.json` |
| Plugin nuevo **Webhook local** | `plugins/island-webhook/` |

Lo que ya traía fly-island y se mantiene: control de música con carátula, progreso y letras sincronizadas; sesiones de Claude Code (y Codex, Cursor…) con estado, aprobación de permisos desde la isla y anillos de cuota; portapapeles; estante de archivos; traducción.

## Correrlo

Requisitos (ya están en esta PC): Node + pnpm 11, Rust (se baja solo la versión de `rust-toolchain.toml`), Visual Studio Build Tools 2022, WebView2.

```powershell
cd C:\dev\vibe-island
pnpm install
pnpm tauri dev                    # modo desarrollo
pnpm tauri build --bundles nsis   # instalador (unos 20 min la primera vez)
```

Instalador: `src-tauri\target\release\bundle\nsis\fly-island_3.6.4_x64-setup.exe`. El ejecutable suelto, sin instalar: `src-tauri\target\release\fly-island.exe`. Mantiene el nombre y el identificador de fly-island (`com.flyisland.app`), así que comparte datos y ajustes con un fly-island original si lo tuvieras instalado.

El proyecto vive en `C:\dev\vibe-island` y no en el Escritorio a propósito: el Escritorio está en OneDrive, y `node_modules` + `target` son gigas que OneDrive sincronizaría todo el tiempo.

## Conectar Claude Code

Ajustes → **AI Agent** → **Instalar / Reparar**. Escribe hooks en `%USERPROFILE%\.claude\settings.json` (hay copia de seguridad en `settings.json.bak-antes-de-vibe-island`). Después reiniciá las sesiones de Claude Code.

- La isla muestra cada sesión: corriendo, terminada o esperándote.
- Cuando Claude pide permiso para un comando o editar un archivo, aprobás o rechazás desde la isla.
- Si la isla está cerrada, según el código de fly-island (`src-tauri/src/agent_status/claude_hooks.rs`; no lo probamos en este fork), el hook de aprobación no bloquea: Claude Code espera unos 2 segundos a que Windows rechace la conexión y sigue con su diálogo de permiso normal. Para sacar los hooks, restaurá la copia de seguridad o borrá las entradas `fly-island` de `settings.json`.
- Los hooks se aplican a las sesiones de Claude Code que abras después de instalarlos.

## Webhook local (conectores personalizados)

### Activarlo (una sola vez)

1. Compilá y copiá el plugin: `plugins\island-webhook\stage.ps1` (lo deja en `%LOCALAPPDATA%\VibeIsland\plugins\island-webhook`).
2. En la isla: Ajustes → **Plugins** → desplegá **Desarrollador** → prendé **Modo desarrollador**.
3. En **Carpeta de plugin local** pegá `%LOCALAPPDATA%\VibeIsland\plugins\island-webhook` (ruta completa, por ejemplo `C:\Users\usuario\AppData\Local\VibeIsland\plugins\island-webhook`) → **Cargar** → activalo.
4. Botón **Enviar aviso de prueba**: tiene que aparecer en la isla.

Al arrancar, el plugin escribe `%LOCALAPPDATA%\VibeIsland\webhook.json` con la URL y el token, y deja el comando `island` en `%LOCALAPPDATA%\VibeIsland\bin`. Para usarlo desde cualquier terminal, sumá esa carpeta al PATH de tu usuario:

```powershell
[Environment]::SetEnvironmentVariable('Path', [Environment]::GetEnvironmentVariable('Path','User') + ";$env:LOCALAPPDATA\VibeIsland\bin", 'User')
```

### Comando `island`

```powershell
island "Build listo"
island "Deploy" "Producción OK" -url https://mi-app.vercel.app   # clic en el aviso abre el link
island run npm run build        # tarea "corriendo" en la página de IA; avisa ✅ o ❌ al terminar
island task "Migración DB" running
island task "Migración DB" completed
island config                   # muestra URL y token
```

### API HTTP

Escucha **solo en 127.0.0.1** (puerto 47321 por defecto, se cambia en los ajustes del plugin). Todo menos `/health` pide el token en `X-Island-Token: <token>`, `Authorization: Bearer <token>` o `?token=`. Rechaza pedidos con cabecera `Origin` (páginas web) o con un `Host` ajeno (DNS rebinding).

| Método y ruta | Cuerpo | Efecto |
| --- | --- | --- |
| `GET /health` | — | `{"ok":true}` sin token |
| `POST /notify` | JSON `{title, body?, app?, url?}` o texto plano (va como cuerpo; `?title=&app=` en la URL) | Aviso en la isla y en la página de Mensajes. `app` agrupa por fuente (Vercel, CI, n8n…) |
| `POST /task` | JSON `{title, status?, id?, cwd?, url?, notify?}`; `status`: `running`, `waiting`, `completed`, `failed` | Tarea en la página de IA, junto a las sesiones de Claude Code. Al pasar a `completed`/`failed` avisa (salvo `notify:false`) |
| `POST /clear` | — | Borra avisos y tareas |

Ejemplos:

```powershell
$cfg = Get-Content "$env:LOCALAPPDATA\VibeIsland\webhook.json" | ConvertFrom-Json
Invoke-RestMethod "$($cfg.url)/notify" -Method Post -Headers @{ 'X-Island-Token' = $cfg.token } `
  -ContentType 'application/json' -Body '{"app":"Supabase","title":"Migración aplicada"}'
```

```bash
curl -s -X POST "http://127.0.0.1:47321/notify?app=Tests&title=CI" -H "X-Island-Token: $TOKEN" -d "142 tests verdes"
```

```jsonc
// package.json: avisar cuando termina el build
"scripts": { "build:notify": "island run npm run build" }
```

Sirve para cualquier cosa que corra **en esta PC**: scripts, `npm`/`pnpm`, n8n local, tareas programadas, hooks de git, hooks de Claude Code. Servicios en la nube (GitHub Actions, Vercel) no pueden llegar a `127.0.0.1`; para eso hace falta un túnel o un conector que consulte su API.

Nota: el manifiesto del plugin solo admite textos `zh-CN` y `en`, y la isla usa `en` para el español; en este fork ese campo lleva el texto en español.
