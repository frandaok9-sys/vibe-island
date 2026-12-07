# Vibe Island

Una isla negra en el borde de arriba de la pantalla de Windows, hecha para trabajar con IA: muestra qué está haciendo Claude Code, la música, los avisos de WhatsApp, Gmail, Mercado Libre y Tienda Nube, y guarda a mano tareas, portapapeles, capturas y traducción.

Es un fork personal de [fly-island](https://github.com/flyl1u/fly-island), de flyliu, bajo la misma licencia GPL-3.0. El README original está en [README.fly-island.md](README.fly-island.md) (chino) y [README.en.md](README.en.md) (inglés).

## Qué trae además de la isla

- **Webhook local**: cualquier script o automatización avisa en la isla con el comando `island` o por HTTP.
- **Jarvis**: asistente de voz. Decís "Jarvis" y le preguntás a Claude sobre la ventana que tenés adelante. El dictado corre en la PC con Whisper.
- **Dots**: compañeros de IA (OpenDots) sobre tu Claude Code, con una ventana de preguntas en `Ctrl+Shift+Espacio`.
- **Ventas en vivo**: avisos de ventas y preguntas de Mercado Libre y Tienda Nube.
- **Un solo comando**: `tools\vibe\vibe.cmd` prende, apaga y muestra todo junto, y con `vibe instalar` arranca con Windows.

Todo está explicado, con los pasos para instalarlo, en [VIBE-ISLAND.md](VIBE-ISLAND.md).

## Correrla

```powershell
pnpm install
```

```powershell
pnpm tauri dev
```

Hace falta Node 22.9 o más nuevo, pnpm, Rust, las Build Tools de Visual Studio 2022 y WebView2. Las herramientas de `tools/` piden además Python 3 y Git. El detalle está en [VIBE-ISLAND.md](VIBE-ISLAND.md#correrlo).

## Licencia

GPL-3.0, como fly-island. El crédito al proyecto original se mantiene en Ajustes → Acerca de. Las licencias de lo que usa cada parte están en [docs/third-party-licenses.md](docs/third-party-licenses.md).
