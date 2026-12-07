# Vibe Island

Fork personal de [fly-island](https://github.com/flyl1u/fly-island) (GPL-3.0) adaptado para vibecoding: Claude Code al frente, música, y un **webhook local** para que cualquier script, build o automatización te avise en la isla.

> Licencia: GPL-3.0, igual que el original. Para uso personal no cambia nada; si algún día lo redistribuís, tiene que seguir siendo GPL-3.0 y con el código disponible.

## Qué cambia respecto de fly-island

| Cambio | Dónde |
| --- | --- |
| **Marca propia**: se llama **Vibe Island** en la isla, la bandeja, las ventanas, Ajustes, el Administrador de tareas y los textos (en español decía "isla-mosca"). Ícono nuevo: la isla negra colgando del borde, con el borde celeste de Jarvis y una onda de voz. En **Acerca de**, una fila "Basado en fly-island" (de flyl1u, GPL-3.0) reemplaza el grupo de WeChat, la estrella, la propina y el sitio del autor original; tampoco se muestra su historial de versiones. Capturas y exportaciones nuevas se guardan como `VibeIsland_…` y en `Documentos\Vibe Island` | `tauri.conf.json` (`productName`), `src-tauri/icons/` (desde `mark.svg` con `pnpm tauri icon`), `ProjectSettingsSection.tsx`, `AboutSettingsPage.tsx`, `src/i18n/` |
| Idioma por defecto: español (si el sistema está en otro idioma no soportado) | `src/i18n/index.ts` |
| Abre en la página de **IA / Agentes** en vez de Tareas | `src/windows/island/lastPage.ts` |
| Avisos de WeChat, QQ y correo de QQ apagados por defecto (Ajustes → Mensajes → **QQ y WeChat (China)**) | `onboarding/defaults.ts`, `notification-capture/vibeDefaults.ts` |
| **Sin actualizador**: la isla se compila desde este repositorio. Las versiones de fly-island instalarían fly-island encima, así que Ajustes → Acerca de y la bandeja ya no ofrecen buscar actualizaciones | `windows/settings/AboutSettingsPage.tsx`, `src-tauri/src/tray.rs` |
| Espejos chinos de GitHub apagados, sin interruptor: las descargas van directo a GitHub | `src-tauri/src/system/github_sources.rs` |
| Host de plugins encendido (`plugins: true`) para poder cargar el webhook | `release-features.json` |
| Plugin nuevo **Webhook local**, que viene instalado y prendido: viaja dentro del ejecutable de la isla | `plugins/island-webhook/`, `src-tauri/src/plugin_host/bundled.rs`, `src-tauri/build.rs` |
| **Isla negra total** (#000), unida al borde de la pantalla con curvas, sin borde blanco | `features/appearance/theme.ts`, `settingsDefaults.ts`, `IslandShell.css` |
| **Movimiento fluido**: al abrir se estira hacia los lados y después cae, con un pequeño rebote; al cerrar sube y se recoge. El contenido aparece desde un desenfoque | `IslandShell.css` |
| **Isla más simple**: quedan IA (Claude Code), Música y Avisos. Tareas, Portapapeles, Archivos y Traducción arrancan apagados (se prenden en Ajustes) | `settingsDefaults.ts` (`VIBE_SIMPLE_SETTINGS`), `onboarding/defaults.ts` |
| **Más herramientas** (quinta tanda): vuelven **Archivos** (soltás archivos sobre la isla y quedan a mano) y **Traducción** (`Alt+V`); se prende el **historial del portapapeles** (`Alt+C`) y vienen instalados los plugins **Captura de pantalla** (`Alt+A`: recortar, anotar, leer texto, fijar) y **Batería del portátil**. Todo se apaga o cambia de atajo en Ajustes | `settingsDefaults.ts` (`VIBE_TOOLS_SETTINGS`), `initializeDefaults.ts`, `onboarding/defaults.ts` |
| **Isla liviana** (sexta tanda): vuelve el material **Clásico**, el negro plano. El vidrio esmerilado copiaba el escritorio de atrás de la isla hasta 30 veces por segundo y lo desenfocaba; con la isla quieta ocupaba cerca de un cuarto de un núcleo. Los dos vidrios siguen en Ajustes → Apariencia → Material. Además las luces, las caritas y las barras de música cambian a saltos (pocos cuadros por segundo: cada cuadro recompone toda la ventana transparente de la isla), el estado de las IAs se lee dos veces por segundo, y la ventana **Preguntar a Dots** deja de dibujar cuando se guarda | `settingsDefaults.ts` (`VIBE_LEAN_SETTINGS`), `storage.ts`, `initializeDefaults.ts`, `IslandCollapsedBar.css`, `MusicWaveButton.tsx`, `dots_ask.rs`, `win32/webview_visible.rs` |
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
| **Ventas y Jarvis en Avisos**: lo que llega por el webhook (ventas, respuestas de Jarvis) también aparece en la página de Avisos y en el aviso lateral, con su letra de app (ML, TN, J). La X lo saca de Avisos sin borrarlo de Mensajes | `notification-capture/pluginNotices.ts`, `NotificationHistoryPanel.tsx` |
| **Punto de Claude**: naranja en reposo; **titila** mientras Claude piensa; **amarillo** cuando respondió y todavía no miraste la respuesta (vuelve a naranja al traer su ventana al frente o abrirla en la página de IA); rojo cuando te pide permiso. El naranja de reposo se cambia en Ajustes → Apariencia → color del punto | `useAgentIndicator.ts`, `IslandCollapsedBar.css` |
| **Isla más llena**: vuelven las Tareas (con su temporizador en la isla cerrada) y viene instalado **Hora y clima** (el clima aparece al elegir tu ciudad en Ajustes → Plugins → Hora y clima) | `settingsDefaults.ts` (`VIBE_FILL_SETTINGS`), `initializeDefaults.ts` |
| **Vigilante de ventas**: tus ventas y preguntas de Mercado Libre y tus pedidos de Tienda Nube llegan a la isla con su cuadradito y el número de venta del día | `tools/ventas/` |
| **Botones de páginas centrados** y con íconos llenos de un solo color (estilo iPhone): la IA adelante en el color de su punto, la página abierta en blanco sobre una píldora suave y las demás atenuadas. Los botones de ventana quedan a la derecha | `features/appearance/pageGlyphs.tsx`, `IslandHeaderVibe.css` |
| **Jarvis**, asistente de voz: decís "Jarvis", le pedís algo, mira la ventana que tenés al frente si hace falta y le pregunta a tu Claude; te contesta en voz y en la isla | `tools/jarvis/` |
| **La isla responde a Jarvis**: mientras escucha, piensa o habla, el borde de abajo se ilumina en celeste y respira, bien sutil; se apaga solo al terminar (o a los 4 minutos si Jarvis se colgó) | `features/voice/voicePhase.ts`, `useVoiceGlow.ts`, `IslandVoiceGlow.css`, `tools/jarvis/` |
| **Luz del vidrio solo con el mouse encima**: en el material Vidrio líquido, el brillo que sigue al cursor se apaga al sacar el mouse en vez de quedar fijo | `useGlassPointer.ts`, `IslandGlass.css` |
| **Spotify conectado** (opcional): con tu propia app de desarrollador de Spotify, la página de música muestra un **corazón** para guardar la canción en *Tus me gusta*, y el menú del modo de reproducción lista tus **dispositivos** (Spotify Connect) para pasar la música a otro. Play, pausa, saltar y volumen siguen yendo por los controles de Windows | `src-tauri/src/spotify/`, `src/features/media/spotify/` |
| **Dots junto a la isla** (opcional): OpenDots, el de la comunidad, corriendo en tu PC sobre tu Claude Code. La barra muestra la **cuenta regresiva del foco**, `Ctrl+Shift+Space` abre una **barra para preguntarle a un Dot** encima de cualquier ventana, los Dots avisan en la isla cuando terminan y un servidor MCP comparte el mismo contexto con tus otras IAs | `tools/dots/`, `features/focus/focusSession.ts`, `CollapsedFocus.tsx`, `src-tauri/src/dots_ask.rs` |
| **Traducción entre español e inglés**: en automático, lo que está en español va al inglés y todo lo demás viene al español (antes iba al chino). Una palabra suelta que vuelve igual se prueba hacia el inglés. Vale también para traducir capturas | `src-tauri/src/translation/direction.rs`, `features/screenshot/inlineTranslation.ts` |
| **Español rehecho**: los textos de la isla estaban traducidos por máquina ("Colapso", "1 todo a la izquierda", "Currículum" por reanudar). Ahora están escritos en rioplatense, con voseo, en todo el archivo | `src/i18n/locales/es.ts` |
| **Nada baja del repositorio de fly-island**: sin catálogo remoto de plugins (los plugins son los que trae la isla y las carpetas que cargás vos), y la guía de plugins y los scripts de publicación apuntan a este repositorio | `plugin_host/service.rs`, `features/updater/projectLinks.ts`, `scripts/release/` |
| **El registro dice qué falló**: antes anotaba solo `details_omitted`. Ahora guarda la primera línea del error, recortada y sin datos privados. Así apareció un pedido de la página de IA a un comando que no existía, que fallaba cada 5 segundos; se quitó, y una prueba cruza cada comando que usa la interfaz con los del motor | `src-tauri/src/app_log/format.rs`, `tests/unit/tauri-commands.test.mjs` |
| **Menos trabajo con música**: el nivel de sonido de las barritas se guardaba en el estado de toda la isla y la redibujaba entera dos veces por segundo. Ahora lo lee solo el botón de las barritas | `features/media/audioPeakStore.ts` |
| **Ventanas guardadas, más seguras**: la ventana se anota en el disco antes de esconderla (si la isla se cierra en ese instante, la devuelve al volver) y se reconoce también por la hora en que arrancó su programa, para no mostrar la ventana de otro después de reiniciar Windows | `src-tauri/src/island/parked_windows.rs` |
| **Modo juego sin sonidos de avisos**, menú de la imagen fijada y de la bandeja en español, y "Vibe Island" en el mensaje que ve Claude cuando rechazás un permiso | `notification-capture/useNotificationCapture.ts`, `screenshot/mod.rs`, `tray.rs`, `agent_approval/decision.rs` |
| **`dots parar` solo apaga lo suyo**: comprueba que el proceso guardado siga siendo el puente u OpenDots antes de cerrarlo (después de reiniciar, ese número puede ser de otro programa). **Jarvis borra las capturas** de tu ventana apenas las usa | `tools/dots/procesos.mjs`, `tools/jarvis/Contexto.cs` |
| **Un solo comando, `vibe`**: prende, apaga y muestra el estado de la isla, Jarvis, Dots y ventas, y con `vibe instalar` los deja arrancando con Windows, sin ventana | `tools/vibe/vibe.mjs`, `tools/vibe/partes.mjs` |
| **El motor duerme hasta que pasa algo**: antes miraba el cursor 83 veces por segundo, el botón del mouse 33, el volumen 8 y el registro de privacidad cada 1,5 s, todo el día. Ahora espera a que Windows avise: el mouse (entrada cruda), el volumen (aviso del dispositivo de audio) y el micrófono, la cámara y la pantalla (aviso del registro). La lista de sesiones de IA, que se pide cada segundo, abría unos 20 archivos chicos cada vez; ahora los guarda hasta que cambia su carpeta (de 23 ms a 2,5 ms por pedido). Con el mouse quieto la isla pasó de unas 420 despertadas por segundo a 145, y de 75 ms de procesador por segundo a 25. Si Windows no le entrega el mouse (una ventana abierta como administrador al frente), vuelve sola al sondeo de antes por un minuto. Arrancada con `FLY_ISLAND_TRACE_IPC=1`, anota cada 30 s en el registro qué le pide la interfaz al motor y cuánto cuesta | `island/mouse_pulse.rs`, `win32/raw_mouse.rs`, `system/island_lights.rs`, `win32/registry_watch.rs`, `agent_status/folder_memo.rs`, `ipc_trace.rs` |

**Lo que sigue llamándose fly-island por dentro, a propósito**: el identificador `com.flyisland.app` (ahí viven tus ajustes y la sesión del WebView; cambiarlo sería empezar de cero), el ejecutable `fly-island.exe` (`mainBinaryName`; por eso aparece así en *Detalles* del Administrador de tareas), las claves `fly-island-*`, los hooks y la regla que se instalan en Claude Code, la etiqueta `app: "fly-island"` de las copias de seguridad (si no, tus copias viejas no se podrían importar), el valor `Fly Island` del inicio con Windows y las notas de `docs/releases/`. Nada de eso se ve en el uso normal.

Si ya habías abierto la isla antes, al primer arranque de esta versión se pasa sola a negro con curvas y a la disposición simple: reproductor clásico, sin Tareas, Archivos, Traducción ni historial del portapapeles, sin Antigravity y solo con el anillo de cuota de Claude Code. En una segunda tanda también achica la isla abierta, deja la canción solo al cambiar de tema, prende el aviso lateral, apaga QQ, WeChat y el correo, y prende la captura de notificaciones de las apps de arriba. En una tercera tanda vuelven las Tareas, se instala Hora y clima y el punto pasa a naranja (si habías elegido otro color, queda el tuyo). En una quinta tanda vuelven Archivos y Traducción, se prende el historial del portapapeles y se instalan Captura de pantalla y Batería. En una sexta tanda la isla vuelve al material Clásico (negro plano), que casi no gasta procesador. Cada tanda pasa una sola vez; después respeta lo que elijas en Ajustes.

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

## Todo junto: el comando `vibe`

La isla, Jarvis, Dots y el vigilante de ventas se prenden y se apagan con un solo comando (o con doble clic en `vibe.cmd`, que prende lo que esté apagado):

```powershell
C:\dev\vibe-island\tools\vibe\vibe.cmd estado
C:\dev\vibe-island\tools\vibe\vibe.cmd arrancar
C:\dev\vibe-island\tools\vibe\vibe.cmd parar
C:\dev\vibe-island\tools\vibe\vibe.cmd reiniciar jarvis
C:\dev\vibe-island\tools\vibe\vibe.cmd instalar
C:\dev\vibe-island\tools\vibe\vibe.cmd quitar
```

- **`arrancar`** prende solo lo que falta, en orden: la isla (el `fly-island.exe` más nuevo, el compilado acá o el instalado), Jarvis (lo vuelve a compilar si cambió algún `.cs`), Dots (sin abrir el navegador) y ventas. Ventas se prende solo si tiene algo listo para vigilar: con Mercado Libre sin autorizar o Tienda Nube sin token te lo dice y no arranca.
- **`parar`** apaga en el orden inverso. Solo toca procesos que reconoce como propios: `fly-island.exe`, el `jarvis.exe` de `tools\jarvis\bin`, el Python que corre `tools\ventas\ventas.py`, y lo que Dots anotó como suyo.
- Después de `arrancar`, `parar` o `reiniciar` podés nombrar partes (`isla`, `jarvis`, `dots`, `ventas`) para tocar solo esas.
- **`instalar`** deja un único acceso, `Vibe Island.lnk`, en el inicio de Windows (`shell:startup`). Corre `vibe arrancar` sin ninguna ventana al iniciar sesión, y reemplaza el acceso viejo que arrancaba solo a Jarvis. **`quitar`** lo saca. No toca el registro ni la opción "Iniciar con Windows" de la isla: si además prendés esa opción no pasa nada, la isla no se abre dos veces.
- Lo que va pasando en cada arranque queda en `%LOCALAPPDATA%\VibeIsland\vibe.log`.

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

### Ya viene puesto

El plugin viaja dentro de `fly-island.exe`: al abrir la isla se instala solo en `%APPDATA%\com.flyisland.app\plugins\island-webhook` y queda prendido. No hace falta el modo desarrollador ni copiar nada. Cuando compilás una isla nueva, la primera vez que la abrís reemplaza el plugin por el de esa versión y conserva el puerto, el token y si lo tenías prendido o apagado.

- Para probarlo: Ajustes → **Plugins** → **Webhook local** → **Enviar aviso de prueba**. Tiene que aparecer en la isla.
- Se apaga con su interruptor; no tiene botón de desinstalar, porque no hay de dónde volver a bajarlo.
- Si ya lo habías cargado a mano desde `%LOCALAPPDATA%\VibeIsland\plugins\island-webhook`, la isla lo pasa sola a la copia incluida con los mismos ajustes. Esa carpeta vieja ya no se usa y la podés borrar.
- Para cambiar el plugin, editá `plugins\island-webhook` y volvé a compilar la isla: `src-tauri\build.rs` lo compila y lo mete adentro.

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
| `POST /notify` | JSON `{title, body?, app?, url?}` o texto plano (va como cuerpo; `?title=&app=` en la URL) | Aviso en la isla y en las páginas de Avisos y Mensajes. `app` agrupa por fuente (Vercel, CI, n8n…); con `Mercado Libre`, `Tienda Nube` o `Jarvis` sale con su letra de app |
| `POST /task` | JSON `{title, status?, id?, cwd?, url?, notify?}`; `status`: `running`, `waiting`, `completed`, `failed` | Tarea en la página de IA, junto a las sesiones de Claude Code. Al pasar a `completed`/`failed` avisa (salvo `notify:false`). El `id` `jarvis-voz` está reservado: no se lista y su `title` (`escuchando`, `pensando`, `hablando`) ilumina el borde de la isla mientras está `running` |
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

   Sin argumentos corre sin ventana. Para que arranque con Windows, usá [`vibe instalar`](#todo-junto-el-comando-vibe). Lo que va pasando queda en `%LOCALAPPDATA%\VibeIsland\ventas.log`.

## Spotify: corazón y dispositivos

Play, pausa, saltar, adelantar y volumen ya andan con Spotify (y con YouTube Music, Apple Music o cualquier reproductor) por los controles multimedia de Windows. La conexión con la API de Spotify suma lo que esos controles no tienen: el **corazón** (guardar o quitar la canción de *Tus me gusta*) y elegir en qué **dispositivo** suena. YouTube Music no tiene API oficial y la de Apple Music pide el programa de desarrolladores pago, así que esas dos siguen con los controles de Windows.

Necesita **Spotify Premium** y una app de desarrollador propia (gratis, se hace una sola vez):

1. Entrá a [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) con tu cuenta y tocá **Create app**.
2. Nombre y descripción, los que quieras. En **Redirect URIs** poné exactamente `http://127.0.0.1:47325/callback` (con `127.0.0.1`, no `localhost`) y tocá **Add**. En "Which API/SDKs are you planning to use?" marcá **Web API**. Aceptá los términos y guardá.
3. En la app, **Settings** → copiá el **Client ID** (32 caracteres). El *Client secret* no hace falta.
4. En la isla: **Ajustes → Música → Spotify**, pegá el Client ID y tocá **Conectar**. Se abre el navegador; aceptá y volvé.

El Client ID y la sesión se guardan en el Administrador de credenciales de Windows (`com.flyisland.app.spotify`), no en archivos. La isla no le pregunta a Spotify cada tanto: consulta solo cuando cambia la canción con la página de música abierta, y los dispositivos cuando abrís el menú. En modo desarrollo la app sirve para tu cuenta y hasta 5 más que agregues en **User Management**.

## Jarvis, el asistente de voz

Decís **"Jarvis"**, suena el aviso de Windows y le pedís algo: "¿qué significa este error?", "resumí esta página", "¿qué ves en la pantalla?". Mira lo que tenés abierto solo si hace falta, se lo pregunta a **tu** Claude y te contesta en voz alta (y en la isla, si está el webhook). Mientras espera es un programa chico: unos 50 MB de RAM y casi nada de procesador. Claude corre solo cuando le pedís algo. La voz Piper suma unos 160 MB mientras está cargada. Se carga al oír "Jarvis" y se suelta a los 5 minutos sin hablar.

Cómo está armado, de punta a punta:

| Parte | Qué usa | Internet |
| --- | --- | --- |
| **Oído**: espera "Jarvis" | Reconocimiento de voz de Windows con una gramática de pocas frases (es-MX). Ese reconocedor se queda sordo solo a los pocos segundos, así que Jarvis arma un oído nuevo cada 3 segundos de silencio y recién entonces suelta el anterior | No. Nada sale de tu PC mientras espera |
| **Tu pedido** | Recién después de "Jarvis" graba lo que decís (corta sola cuando terminás), lo pasa a texto con **Whisper** en tu PC y borra la grabación. Sin Whisper instalado usa el dictado en línea de Windows. Sin dictado andan los comandos fijos: "Jarvis, analizá esto", "qué ves", "explicame esto", "resumí esto", "seguí", "llevalo al chat", "callate" | Solo el dictado |
| **Ojos**, solo si hace falta | Siempre el título de la ventana al frente (pocas palabras). El texto de esa ventana con el OCR de Windows cuando pedís analizar, explicar o resumir. Una captura chica (1280 px) solo si preguntás por la pantalla o una imagen | No |
| **Cerebro** | Tu Claude por Claude Code (la que trae la app, misma cuenta y plan, sin API aparte). Haiku por defecto; "a fondo" o "pensalo bien" usa Sonnet. Sistema corto, sin MCP ni skills, solo la herramienta Read: así gasta pocos tokens | Sí |
| **Respuesta** | Una voz Piper (neuronal, ver abajo) o la de Windows (Sabina), y un aviso "Jarvis" en la isla | No |
| **La isla** | Mientras Jarvis escucha, piensa o habla, el borde de abajo de la isla se ilumina en celeste y respira (lento al escuchar, más rápido y tenue al pensar, suave al hablar); se apaga al terminar | No |

"Seguí" continúa la charla de Jarvis (corre en su propia carpeta, nunca toca la sesión en la que estás programando). "Llevalo al chat" o "…en el chat" pega el pedido, el texto de la ventana y la captura en la ventana de la app de Claude que tengas abierta, para seguir ahí con todo; no aprieta Enter salvo que pongas `"chat_enviar": true`.

Primera vez:

1. Iniciá sesión en Claude Code una vez (se abre el navegador con tu cuenta de siempre):

   ```powershell
   C:\dev\vibe-island\tools\jarvis\jarvis.cmd --login
   ```

2. Para preguntas libres corré `tools\jarvis\voces.cmd` una vez: instala Whisper (faster-whisper, modelo `small`, unos 540 MB) junto a las voces. No usa internet al dictar y tarda unos 3 segundos por pregunta. La alternativa es el dictado en línea de Windows (**Configuración → Privacidad y seguridad → Voz → Reconocimiento de voz en línea**), que en esta PC falla apenas detecta voz. Sin ninguno de los dos andan los comandos fijos. `jarvis.cmd --dictar` graba una pregunta y muestra cómo la entendió.
3. Fijate qué tiene listo y calibrá el oído: con `--oir` decí "Jarvis" un par de veces y mirá la confianza. `confianza_minima` arranca en 0 (vale todo lo que Windows no descarta: un "Jarvis" bien dicho puntúa entre 0,01 y 0,86); subila si salta con ruido, o agregá en `palabras` cómo lo pronunciás si no te toma.

   ```powershell
   C:\dev\vibe-island\tools\jarvis\jarvis.cmd --estado
   C:\dev\vibe-island\tools\jarvis\jarvis.cmd --oir
   ```

4. Probá una pregunta escrita (tenés 3 segundos para pasar a la ventana que querés que mire), y dejalo escuchando:

   ```powershell
   C:\dev\vibe-island\tools\jarvis\jarvis.cmd --pregunta "explicame esto" --esperar 3 --hablar
   C:\dev\vibe-island\tools\jarvis\jarvis.cmd
   ```

   `--salir` lo apaga. Para que arranque con Windows, poné un acceso directo a `tools\jarvis\bin\jarvis.exe` en `shell:startup` (directo al .exe: no abre ninguna ventana).

Se configura en `%LOCALAPPDATA%\VibeIsland\jarvis.json` (se crea solo): `palabras`, `confianza_minima`, `dictado` (`auto` o `windows`), `umbral_voz` (qué tan fuerte tiene que sonar el micrófono, de 0 a 1, para contar como voz; 0,045), `modelo` y `modelo_a_fondo`, `voz`, `velocidad_voz`, `hablar`, `max_texto_pantalla`, `chat_enviar` y `claude` (la ruta a claude.exe, si no la encuentra sola). Cada pedido y los tokens que usó quedan en `%LOCALAPPDATA%\VibeIsland\jarvis\jarvis.log`.

**Voces.** Además de las de Windows hay tres voces Piper, neuronales y sin internet, del repo [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices). `es_ES-davefx-medium` es la "estilo Jarvis": un hombre calmo y formal, un poco más lento (no imita a ningún actor). `es_MX-ald-medium` es un hombre mexicano y `es_AR-daniela-high` una mujer argentina. `voces.cmd` baja el motor ([piper-tts](https://github.com/OHF-Voice/piper1-gpl) en su propio Python) y las voces a `tools\jarvis\voces\`, unos 400 MB que no se suben al repo. Se elige con `"voz": "piper:es_ES-davefx-medium"`; `velocidad_voz` va de -10 a 10, y en negativo es más lenta. Si Piper falla, esa frase la dice la voz de Windows.

```powershell
C:\dev\vibe-island\tools\jarvis\voces.cmd
C:\dev\vibe-island\tools\jarvis\jarvis.cmd --voces
C:\dev\vibe-island\tools\jarvis\jarvis.cmd --decir --voz piper:es_AR-daniela-high Hola, soy Jarvis.
```

Se compila con el C# que ya trae Windows (`tools\jarvis\build.cmd`; `jarvis.cmd` lo hace solo la primera vez). Después de actualizar el fork, `vibe reiniciar jarvis` lo compila de nuevo (o corré `build.cmd`).

Nota: el manifiesto del plugin solo admite textos `zh-CN` y `en`, y la isla usa `en` para el español; en este fork ese campo lleva el texto en español.

## Dots: tus compañeros de IA junto a la isla

**Dots** es [OpenDots](https://github.com/CopilotKit/OpenDots), la versión de código abierto de la comunidad (CopilotKit, licencia MIT), corriendo entera en tu PC: un espacio con **Dots** (asistentes con nombre, instrucciones y memoria), **Espacios** con páginas que escriben vos y ellos, **tareas programadas** y **memorias**. En este fork no usa cuentas de CopilotKit ni de OpenAI: cada Dot piensa con **tu Claude Code** a través de un puente local, así que no hay API keys ni otro costo que tu plan de Claude.

Qué hay para concentrarse y para meter IA en tus procesos:

- **Cinco Dots en español** al primer arranque, editables: *Asistente* (rápido, el de la barra de preguntas), *Coach de foco*, *Investigador* (busca en la web), *Redactor* y *Analista de procesos* (te entrevista sobre un proceso tuyo y devuelve en qué pasos ayuda una IA, con el prompt o la tarea programada concreta).
- **Foco**: un temporizador (25, 50, 90 o los minutos que quieras, y descansos) con una intención por sesión. La **cuenta regresiva se ve en la barra de la isla**, también en pausa (con el tiempo quieto), y un clic en ella abre la barra de preguntas, donde se pausa o se termina; mientras dura, los avisos de tus Dots esperan y te llegan juntos al terminar. Cada sesión y lo que lograste queda en la página **Bitácora de foco** del Espacio, que los Dots leen (el Coach arma el cierre del día con eso).
- **Preguntar desde la isla**: `Ctrl+Shift+Space` abre una barra debajo de la isla, encima de cualquier ventana. Escribís, Enter, y la respuesta se escribe ahí mismo; Enter de nuevo sigue la conversación, hay botones para copiar y empezar otra, y `Esc` (o el mismo atajo, o un clic afuera) la guarda. Las pastillas eligen qué Dot responde, y su cara acompaña: se inclina mientras escribís, se mueve mientras piensa y rebota mientras contesta. `/` abre la lista de comandos (`/foco 25 terminar la ficha`, `/descanso 5`, `/pausa`, `/terminar`, `/nuevo`, `/copiar`, `/abrir`), `@` elige un Dot por nombre, `Alt+1` a `Alt+5` por lugar y la flecha arriba repite lo último. Cada respuesta trae botones para copiarla, pedirla de nuevo, **pasarla a otro Dot con su contexto** o arrancar un foco de 25 minutos con eso, y sugerencias de un clic para seguir. Si hay un temporizador en marcha, se ve en la barra con pausa y terminar.
- **Los Dots en la isla**: mientras un Dot trabaja, la barra muestra **tres puntitos que se mueven** (uno fijo, amarillo, si espera tu revisión) y aparece en la página de IA; un clic en los puntitos o en su fila abre la barra de preguntas en esa conversación. Cuando termina una tarea programada o un trabajo largo, llega un aviso de la app "Dots"; en la página de Avisos trae una flecha de **Responder** que abre la barra en la conversación de ese Dot.
- **El equipo**: arriba de la página de IA hay una tira con **una carita por cada IA conectada y por cada Dot, cada una con su color**. La que está libre es solo la carita (parpadea); la que trabaja mueve los ojos y muestra su nombre; la que **te necesita** lleva un `!` y se mueve; la que terminó cierra los ojos y lleva un tilde. Pasar el mouse muestra el nombre. Un clic va a esa sola: un Dot abre la barra de preguntas (en su conversación si tiene novedad, o para preguntarle algo nuevo) y una IA trae su sesión al frente. Los puntitos de la barra y la barra de preguntas usan el mismo color de ese Dot. La tira aparece cuando Dots está andando.
- **Contexto compartido entre IAs**: un servidor MCP (`tools\dots\mcp.mjs`) le da a Claude Code, Codex, Claude Desktop, Cursor o cualquier IA con MCP las mismas páginas, memorias y estado de foco: `contexto_resumen`, `pagina_buscar`, `pagina_leer`, `pagina_guardar`, `memoria_guardar`, `dot_preguntar` (le pasa un pedido a un Dot), `foco_estado`, `foco_iniciar` e `isla_avisar`. Lo que una IA guarda, las otras lo leen.

### Arrancarlo

OpenDots va clonado **al lado** de este repo (`C:\dev\OpenDots`, rama `vibe-island`), con sus dependencias instaladas. En una PC nueva se arma así, una sola vez:

```powershell
git clone https://github.com/CopilotKit/OpenDots C:\dev\OpenDots
cd C:\dev\OpenDots
git checkout -b vibe-island 521c8ce
git apply C:\dev\vibe-island\tools\dots\opendots.patch
npm ci
```

Después, para usarlo:

```powershell
C:\dev\vibe-island\tools\dots\dots.cmd
```

Levanta el puente (`127.0.0.1:47340`), compila OpenDots si cambió, lo levanta (`http://127.0.0.1:4310`) y lo abre en el navegador. Los dos quedan andando sin ventana; `dots parar` los apaga. La isla toma el atajo de preguntar **al abrirse**, así que la primera vez abrí Dots antes que la isla (o reiniciala).

| Comando | Qué hace |
| --- | --- |
| `dots` | Arranca todo y abre Dots (`--sin-abrir` para no abrir el navegador) |
| `dots estado` | Qué está andando: puente, Claude Code, Dots, isla |
| `dots parar` | Apaga Dots y el puente |
| `dots construir` | Recompila OpenDots después de tocar su código |
| `dots conectar` | Registra el contexto compartido en Claude Code y muestra qué pegar en Codex y en otras IAs |
| `dots preguntar "…"` | Una pregunta desde la terminal (`--dot Redactor` elige el Dot) |
| `dots foco 25 "…"` / `dots descanso 5` | Arranca un temporizador |

### Cómo está hecho

- **El puente** (`tools\dots\puente.mjs`, Node sin dependencias) habla el protocolo *chat completions* que OpenDots espera y por atrás corre `claude -p`. Las herramientas de cada Dot (guardar una página, programar una tarea, pedirte revisión) le llegan a Claude por un MCP de una sola corrida; cuando Claude usa una, el puente se la devuelve a OpenDots y retoma el mismo proceso con el resultado. El modelo de cada Dot es `haiku`, `sonnet` u `opus`; con búsqueda web activada se le suman las herramientas web de Claude. Solo atiende a `127.0.0.1` y con un token propio (`%LOCALAPPDATA%\VibeIsland\dots\servicio.json`). Como mucho corren 3 Claude a la vez.
- **OpenDots local**: sin la clave de CopilotKit Intelligence, las conversaciones se guardan en `data\conversations\` y siguen ahí después de reiniciar. Lo agregado al original (foco, `/api/ask`, la barra `ask.html`, los avisos a la isla, la siembra en español y la traducción de la interfaz) está en `tools\dots\opendots.patch`, sobre el commit `521c8ce` de OpenDots.
- **La isla**: Dots le habla por el webhook local. El foco viaja como una tarea reservada, `dots-foco`, con la hora de fin; la isla no la lista como sesión y dibuja la cuenta regresiva (`features/focus/focusSession.ts`, `CollapsedFocus.tsx`). El atajo y la ventana de preguntar están en `src-tauri/src/dots_ask.rs`: la isla los activa solo si existe `%LOCALAPPDATA%\VibeIsland\dots\isla.json` (lo escribe `dots.cmd`, con `atajo` y `url`), y la ventana solo acepta una página de esta PC. La lista de Dots viaja igual, como la tarea reservada `dots-equipo` (nombres separados por `|`, cada minuto), y con ella la isla arma la tira del equipo (`features/focus/team.ts`, `TeamStrip.tsx`); los colores van por posición, la misma lista en la isla y en OpenDots (`ask/commands.ts`).
- **Ajustes** (`%LOCALAPPDATA%\VibeIsland\dots\ajustes.json`, todos opcionales): `puerto` del puente, `modelo` por defecto, `claude` (ruta a `claude.exe` si no lo encuentra), `opendots` (dirección), `carpeta` (dónde está clonado OpenDots) y `atajo` (por defecto `Ctrl+Shift+Space`; `Ctrl+Alt+Space`, el de Nusa, en Windows ya lo usa la app de Claude). Si otro programa ya tiene el atajo, la isla no puede tomarlo: elegí otro acá y reiniciá Dots y la isla.

Para dejarlo siempre listo, usá [`vibe instalar`](#todo-junto-el-comando-vibe): prende Dots junto con la isla al iniciar sesión, sin abrir el navegador.
