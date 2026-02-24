# Streamizer Project Memory

## Project Overview
Chrome MV3 browser extension that detects `<video>` elements on any page and applies PixiJS visual filters (ASCII, Bulge/Pinch, Cross-Hatch, Drop Shadow, Tilt Shift, Blur) via a Shadow DOM panel.

## Stack
- **PixiJS 8.13.2** — rendering + filters via PIXI.Sprite(Texture.from(video))
- **pixi-filters 6.1.5** — named exports (`AsciiFilter`, `BulgePinchFilter`, etc.)
- **hls.js 1.6.13** — bundled but not yet wired (HLS streams handled by host page)
- **Vite 6** — builds `src/content/index.js` → `dist/content.js` (IIFE)

## Key Architecture
- `src/content/index.js` — entry, wires detector + overlay + UI
- `src/content/detector.js` — querySelectorAll + MutationObserver, marks processed videos with `data-streamizer`
- `src/content/overlay.js` — PIXI canvas over video, `setFilters(configs)` API
- `src/content/ui.js` — Shadow DOM filter panel (bottom-right toggle button)
- `public/manifest.json` — MV3, content script at `document_idle`, no icon
- `vite.config.js` — IIFE lib mode, `treeshake: { moduleSideEffects: true }`

## Build & Load
```
npm run build  →  dist/
```
Load as unpacked extension in Chrome → `dist/` folder.

## Active Issue (2026-02-24)
PixiJS 8.x blocks `new Function()` in Chrome extension content scripts.
See: [unsafe-eval.md](unsafe-eval.md) for full diagnosis + all steps tried.

Current approach: `import 'pixi.js/unsafe-eval'` as first import in index.js + `treeshake.moduleSideEffects: true` in vite.config.js. Still under test.
