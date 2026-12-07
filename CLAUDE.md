# Vibe Island

Fork personal de fly-island (Tauri 2 + React 19 + Rust, GPL-3.0). La rama de trabajo es `vibe`. Las reglas del código son las de [AGENTS.md](AGENTS.md), [src/AGENTS.md](src/AGENTS.md) y [src-tauri/AGENTS.md](src-tauri/AGENTS.md); acá va solo lo que cambia en el fork.

## Qué es de quién

- El producto se llama **Vibe Island** en todo lo que lee una persona, en español rioplatense (voseo).
- No se renombran los nombres de compatibilidad: claves `fly-island-*`, nombres de comandos de Tauri, `com.flyisland.app`, `fly-island.exe` y la entrada de inicio "Fly Island". Cambiarlos pierde los ajustes guardados.
- La licencia GPL-3.0 y el crédito a fly-island (Ajustes → Acerca de) se quedan. El resto se puede rediseñar.
- No hay actualizador ni catálogo de plugins remoto: la isla se compila desde este repositorio. Nada debe volver a descargar del repositorio de fly-island.

## Dónde está cada cosa

- [VIBE-ISLAND.md](VIBE-ISLAND.md): qué cambia el fork, cómo instalar cada parte. Cada cambio visible se anota ahí.
- `tools/jarvis` (C#, se compila con `build.cmd`), `tools/dots` (Node), `tools/ventas` (Python), `plugins/island-webhook` (Rust; `src-tauri/build.rs` lo compila y la isla lo lleva adentro, ver `plugin_host/bundled.rs`). `tools/vibe` (Node) los prende y apaga juntos: una parte nueva se suma en `vibe.mjs` (`PARTE`) y en `partes.mjs`.
- Un texto nuevo de la isla va en los cinco idiomas; `src/i18n/locales/es.ts` es el que más importa.

## Antes de dar algo por terminado

```
npx tsc
npx tsc -p tsconfig.tests.json
npx eslint src
node scripts/check-file-size.mjs
node scripts/check-legacy-name.mjs
node --test --test-concurrency=8 "tests/**/*.test.mjs"
cargo test   (en src-tauri)
```

Nunca `tsc -b` ni `npx impeccable update`. Límites de tamaño: .ts/.tsx/.mjs 400 líneas, .css 500, .rs 800.
