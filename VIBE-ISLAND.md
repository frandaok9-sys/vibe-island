# Vibe Island

Fork personal de [fly-island](https://github.com/flyl1u/fly-island) (GPL-3.0) adaptado para vibecoding: Claude Code al frente, música, y un **webhook local** para que cualquier script, build o automatización te avise en la isla.

> Licencia: GPL-3.0, igual que el original. Para uso personal no cambia nada; si algún día lo redistribuís, tiene que seguir siendo GPL-3.0 y con el código disponible.

## Qué cambia respecto de fly-island

| Cambio | Dónde |
| --- | --- |
| Idioma por defecto: español (si el sistema está en otro idioma no soportado) | `src/i18n/index.ts` |
| Abre en la página de **IA / Agentes** en vez de Tareas | `src/windows/island/lastPage.ts` |
| Avisos de WeChat, QQ y correo de QQ apagados por defecto (Ajustes → Mensajes → **QQ y WeChat (China)**) | `onboarding/defaults.ts`, `notification-capture/vibeDefaults.ts` |
| Actualización automática apagada: el canal de updates es el de fly-island y pisaría este fork | `src/features/updater/storage.ts` |
| Espejos chinos de GitHub apagados por defecto | `src/features/updater/storage.ts` |
| Host de plugins encendido (`plugins: true`) para poder cargar el webhook | `release-features.json` |
| Plugin nuevo **Webhook local** | `plugins/island-webhook/` |
| **Isla negra total** (#000), unida al borde de la pantalla con curvas, sin borde blanco | `features/appearance/theme.ts`, `settingsDefaults.ts`, `IslandShell.css` |
| **Movimiento fluido**: al abrir se estira hacia los lados y después cae, con un pequeño rebote; al cerrar sube y se recoge. El contenido aparece desde un desenfoque | `IslandShell.css` |
| **Isla más simple**: quedan IA (Claude Code), Música y Avisos. Tareas, Portapapeles, Archivos y Traducción arrancan apagados (se prenden en Ajustes) | `settingsDefaults.ts` (`VIBE_SIMPLE_SETTINGS`), `onboarding/defaults.ts` |
| **Solo las IAs que usás**: Codex, DeepSeek, WorkBuddy y los plugins de IA no instalados (Antigravity, Cursor, Kimi…) no aparecen; Ajustes → AI Agent y la tienda de plugins tienen un enlace **Más herramientas de IA** para verlos. Antigravity ya no viene instalado | `AgentSettingsPage.tsx`, `PluginMarket.tsx` |
| **Reproductor clásico** (carátula, letra centrada y controles) en vez del tocadiscos; el vinilo sigue en Ajustes → Música → Estilo | `settingsDefaults.ts` |
| **Espacio = reproducir / pausar** con la página de música abierta (la isla toma el teclado mientras el cursor está encima) | `features/media/useSpacePlayPause.ts` |
| **Aro de uso** alrededor del punto de la isla cerrada: cuánto llevás usado de Claude (ventana de 5 h, o la semanal si la de 5 h no está al día). Amarillo desde 50 %, rojo desde 85 %; el número aparece al pasar el mouse | `windows/island/UsageRing.tsx` |
| **Uso legible** en la página de IA: "Claude 5h ▰▱ 18 % · 7d ▰▱ 42 %" en vez del logo entre dos arcos | `agent-status/QuotaBars.tsx` |
| **Logo de Claude en blanco**, sin el cuadradito naranja, junto al título del chat y en cada sesión | `agent-status/AgentProviderIcon.tsx` |
| **La canción aparece solo un momento** (unos 6 s) cuando cambia de tema, y después la isla vuelve a lo suyo. Se cambia en Ajustes → Música | `features/media/useSongPeek.ts` |
| **Isla abierta un 10 % más chica** | `settingsDefaults.ts` (`VIBE_FOCUS_SETTINGS`) |
| **Avisos para todo público**: la isla captura las notificaciones de Chrome/Edge (WhatsApp Web, Gmail, Mercado Libre, Tienda Nube…), Outlook, Thunderbird, Teams, Telegram, Discord, Slack y Enlace Móvil (las del celular). La página **Avisos** las lista con el nombre de la app y un iconito de letra | `notification-capture/noticeApps.ts`, `vibeDefaults.ts`, `NotificationHistoryPanel.tsx` |
| **Aviso lateral claro** (prueba): cada aviso nuevo sale por la derecha de la isla en una tarjeta blanca tipo iPhone, sin agrandar la isla. Es solo para leer (los clics pasan de largo); se apaga en Ajustes → Mensajes | `windows/island/SideNotice.tsx` |
| **Punto de Claude**: naranja en reposo; **titila** mientras Claude piensa; **amarillo** cuando respondió y todavía no miraste la respuesta (vuelve a naranja al traer su ventana al frente o abrirla en la página de IA); rojo cuando te pide permiso. El naranja de reposo se cambia en Ajustes → Apariencia → color del punto | `useAgentIndicator.ts`, `IslandCollapsedBar.css` |
| **Isla más llena**: vuelven las Tareas (con su temporizador en la isla cerrada) y viene instalado **Hora y clima** (el clima aparece al elegir tu ciudad en Ajustes → Plugins → Hora y clima) | `settingsDefaults.ts` (`VIBE_FILL_SETTINGS`), `initializeDefaults.ts` |
| **Vigilante de ventas**: tus ventas y preguntas de Mercado Libre y tus pedidos de Tienda Nube llegan a la isla con su cuadradito y el número de venta del día | `tools/ventas/` |
| **Botones de páginas centrados** y con íconos llenos de un solo color (estilo iPhone): la IA adelante en el color de su punto, la página abierta en blanco sobre una píldora suave y las demás atenuadas. Los botones de ventana quedan a la derecha | `features/appearance/pageGlyphs.tsx`, `IslandHeaderVibe.css` |
| **Luz del vidrio solo con el mouse encima**: en el material Vidrio líquido, el brillo que sigue al cursor se apaga al sacar el mouse en vez de quedar fijo | `useGlassPointer.ts`, `IslandGlass.css` |

Si ya habías abierto la isla antes, al primer arranque de esta versión se pasa sola a negro con curvas y a la disposición simple: reproductor clásico, sin Tareas, Archivos, Traducción ni historial del portapapeles, sin Antigravity y solo con el anillo de cuota de Claude Code. En una segunda tanda también achica la isla abierta, deja la canción solo al cambiar de tema, prende el aviso lateral, apaga QQ, WeChat y el correo, y prende la captura de notificaciones de las apps de arriba. En una tercera tanda vuelven las Tareas, se instala Hora y clima y el punto pasa a naranja (si habías elegido otro color, queda el tuyo). Cada tanda pasa una sola vez; después respeta lo que elijas en Ajustes.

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

## Recibir WhatsApp, Mercado Libre y Tienda Nube en la isla

La isla lee las notificaciones que ya llegan a Windows; no se conecta a ninguna cuenta.

1. **Permiso de Windows**: la primera vez Windows pregunta si la isla puede leer notificaciones. Si no apareció, Ajustes → Mensajes → **Abra la configuración de notificaciones de Windows**.
2. **En la compu (Chrome)**: entrá a web.whatsapp.com, Gmail, Mercado Libre y el panel de Tienda Nube, y aceptá "Mostrar notificaciones" en cada sitio.
3. **Del celular**: abrí **Enlace Móvil** (Phone Link) y vinculá el teléfono con notificaciones activadas. Lo que te llegue al celular (WhatsApp, la app de Mercado Libre, la de Tienda Nube, Instagram…) aparece también en la isla.

Para sumar o sacar apps: Ajustes → Mensajes → **Captura de notificaciones de Windows**.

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

## Ventas de Mercado Libre y Tienda Nube en vivo

`tools\ventas\ventas.py` mira cada minuto y medio tus ventas del día y tus preguntas sin responder, y te avisa en la isla por el webhook local (hace falta tenerlo activado, ver arriba):

- "Mercado Libre · ¡Vendiste! Lámpara Alto · $ 25.000 · 3.ª venta de hoy"
- "Mercado Libre · Pregunta nueva: ¿Hacen envíos a Córdoba?"
- "Tienda Nube · ¡Nueva venta! #1001 Lámpara Nube · $ 31.500 · 1.ª de hoy"

La primera vez solo anota lo que ya había, para no llenarte la isla; desde ahí avisa lo nuevo. Usa solo Python, sin instalar nada.

1. **Mercado Libre** usa el mismo permiso que ml-fotos (`%USERPROFILE%\.ml-fotos`). Si nunca lo autorizaste, corré una vez el `auth` de ml-fotos e iniciá sesión en Mercado Libre:

   ```powershell
   & "$env:USERPROFILE\.ml-fotos\venv\Scripts\python.exe" "$env:USERPROFILE\.claude\skills\publicar-ml\mcp\ml_fotos.py" auth
   ```

   El permiso se renueva solo y lo comparten los dos.
2. **Tienda Nube** necesita el número de tu tienda y un token de una app tuya de Tienda Nube (Partners). Cargalos en `%LOCALAPPDATA%\VibeIsland\ventas.json` (`tiendanube.tienda_id`, `tiendanube.token`) y poné `"activo": true`. Mientras tanto, las ventas de Tienda Nube igual llegan como aviso si Gmail o la app del celular te las notifican (ver "Recibir WhatsApp…").
3. Probalo y dejalo andando:

   ```powershell
   C:\dev\vibe-island\tools\ventas\ventas.cmd --prueba
   C:\dev\vibe-island\tools\ventas\ventas.cmd --estado
   C:\dev\vibe-island\tools\ventas\ventas.cmd
   ```

   Sin argumentos corre sin ventana. Para que arranque con Windows, poné un acceso directo a `ventas.cmd` en `shell:startup`. Lo que va pasando queda en `%LOCALAPPDATA%\VibeIsland\ventas.log`.

Nota: el manifiesto del plugin solo admite textos `zh-CN` y `en`, y la isla usa `en` para el español; en este fork ese campo lleva el texto en español.
