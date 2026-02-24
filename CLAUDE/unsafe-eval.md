# PixiJS unsafe-eval in Chrome Extension Content Scripts

## The Problem
Chrome MV3 content scripts block `new Function()` / `eval()`. PixiJS 8.x proactively tests for this in `AbstractRenderer.constructor()` (called before `app.init()`) via `_unsafeEvalCheck()`, which throws:

> "Current environment does not allow unsafe-eval, please use pixi.js/unsafe-eval module to enable support."

## What `pixi.js/unsafe-eval` Does
It's a side-effect-only module (`node_modules/pixi.js/lib/unsafe-eval/init.mjs`) that patches 7 PixiJS prototypes:
- `AbstractRenderer.prototype._unsafeEvalCheck` → no-op (bypasses the check)
- `UboSystem.prototype._systemCheck` → no-op
- `GlUniformGroupSystem.prototype._generateUniformsSync` → polyfill (no eval)
- `GlUboSystem.prototype._generateUboSync` → polyfill (no eval)
- `GpuUboSystem.prototype._generateUboSync` → polyfill (no eval)
- `GlShaderSystem.prototype._generateShaderSync` → polyfill (no eval)
- `ParticleBuffer.prototype.generateParticleUpdate` → polyfill (no eval)

The patches must be applied **before** `new PIXI.Application()` is called.

## Steps Taken (in order)

### Step 1 — Wrong: import as namespace
```js
import { filters as pixiFilters } from 'pixi-filters'
```
**Error**: `"filters" is not exported by pixi-filters` — filters are named exports directly.
**Fix**: Use named imports: `import { AsciiFilter, BulgePinchFilter, ... } from 'pixi-filters'`

### Step 2 — Wrong: `import * as PIXI from 'pixi.js/unsafe-eval'`
Tried importing the unsafe-eval entry as the PIXI namespace.
**Problem**: `pixi.js/unsafe-eval` only exports the init patch, not the full PIXI API.
**Error**: `"Filter" is not exported by pixi.js/lib/unsafe-eval/init.mjs`

### Step 3 — Wrong: Vite alias `'pixi.js' → 'pixi.js/unsafe-eval'`
```js
resolve: { alias: { 'pixi.js': 'pixi.js/unsafe-eval' } }
```
**Problem**: This redirects ALL pixi.js imports (including pixi-filters' internal imports) to the init-only module, which doesn't re-export the PIXI classes.
**Error**: `"Filter" is not exported by pixi.js/lib/unsafe-eval/init.mjs`

### Step 4 — Correct approach (still debugging): side-effect import at entry
```js
// src/content/index.js — must be first import
import 'pixi.js/unsafe-eval'
```
This is the documented way. `pixi.js/unsafe-eval` is in pixi.js's `sideEffects` array so it shouldn't be tree-shaken. The patch runs at module evaluation time, before any `new Application()`.

### Step 5 — Added treeshake config to vite.config.js
To ensure Rollup doesn't strip the side-effect import:
```js
rollupOptions: {
  treeshake: { moduleSideEffects: true }
}
```

### Step 6 — Fixed concurrent createOverlay() race condition
The MutationObserver on some pages (e.g. earthcam.com with VideoJS) fires many times as VideoJS creates/disposes video elements. Without a guard, multiple `createOverlay()` calls ran concurrently before `overlayInstance` was set, each triggering `new Application()`.
```js
let creating = false
detectVideos(async (video) => {
  if (overlayInstance || creating) return
  creating = true
  try {
    overlayInstance = await createOverlay(video)
    createUI(...)
  } finally {
    creating = false
  }
})
```

## Current Status (2026-02-24)
Steps 4+5+6 are in place. Still testing whether the patch is reliably applied before Application creation in the IIFE bundle. If it persists, next steps to try:
- Switch build format from `iife` to `es` + `"type": "module"` in manifest content_scripts
- Import directly from file path: `import '/node_modules/pixi.js/lib/unsafe-eval/init.mjs'`
- Use a Rollup plugin to physically move init.mjs code to the top of the bundle output

## Key Files
- `src/content/index.js` — entry, has `import 'pixi.js/unsafe-eval'` as first import
- `src/content/overlay.js` — creates PIXI Application, imports from `pixi.js`
- `vite.config.js` — `treeshake: { moduleSideEffects: true }`, IIFE format
- `public/manifest.json` — Chrome MV3, content script runs at `document_idle`
