import * as PIXI from 'pixi.js'
import {
  AsciiFilter,
  BulgePinchFilter,
  CrossHatchFilter,
  DropShadowFilter,
  TiltShiftFilter
} from 'pixi-filters'
import { CrossHatchBlendFilter } from './crosshatch-blend.js'
import { DotsFilter } from './dots-filter.js'
import { CrossStitchFilter } from './crossstitch-filter.js'
import { BallpointFilter } from './ballpoint-filter.js'
import { createLuminanceProbe } from './luminance-probe.js'

/**
 * Builds a PIXI filter instance from a config object.
 * { id, enabled, params }
 */
function buildFilter(config) {
  const p = config.params || {}
  switch (config.id) {
    case 'ascii':
      return new AsciiFilter({
        size: p.size ?? 8,
        color: p.color ?? 0xffffff,
        replaceColor: (p.replaceColor ?? 0) >= 0.5
      })
    case 'bulge':
      return new BulgePinchFilter({
        center: { x: p.centerX ?? 0.5, y: p.centerY ?? 0.5 },
        radius: p.radius ?? 100,
        strength: p.strength ?? 1
      })
    case 'crosshatch':
      return new CrossHatchBlendFilter({
        lineBlend: p.lineBlend ?? 1.0,
        bgBlend: p.bgBlend ?? 0.0,
        levels: p.levels ?? 8,
        useVideoColor: p.useVideoColor ?? 0,
        whiteBg: p.whiteBg ?? 0
      })
    case 'dots':
      return new DotsFilter({
        lineBlend: p.lineBlend ?? 1.0,
        bgBlend: p.bgBlend ?? 0.0,
        cellSize: p.cellSize ?? 8,
        maxDot: p.maxDot ?? 0.9,
        useVideoColor: p.useVideoColor ?? 0,
        whiteBg: p.whiteBg ?? 0
      })
    case 'crosshatch-orig':
      return new CrossHatchFilter()
    case 'dropshadow':
      return new DropShadowFilter({
        offset: { x: p.offsetX ?? 4, y: p.offsetY ?? 4 },
        blur: p.blur ?? 2,
        alpha: p.alpha ?? 0.5
      })
    case 'tiltshift':
      return new TiltShiftFilter({
        blur: p.blur ?? 100,
        gradientBlur: p.gradientBlur ?? 600,
        start: { x: p.startX ?? 0, y: p.startY ?? 540 },
        end: { x: p.endX ?? 1920, y: p.endY ?? 540 }
      })
    case 'blur':
      return new PIXI.BlurFilter({ strength: p.strength ?? 8 })
    case 'crossstitch':
      return new CrossStitchFilter({
        crossSize: p.crossSize ?? 14,
        lightStr:  p.lightStr  ?? 1.0,
        vignette:  p.vignette  ?? 1.0
      })
    case 'ballpoint':
      return new BallpointFilter({
        strength:      p.strength      ?? 1.0,
        edgeStr:       p.edgeStr       ?? 8.0,
        edgeLen:       p.edgeLen       ?? 12.0,
        vignette:      p.vignette      ?? 1.0,
        density:       p.density       ?? 3.0,
        densityRadius: p.densityRadius ?? 24.0
      })
    default:
      return null
  }
}

/**
 * Creates a PixiJS overlay on top of the given video element.
 * Returns { setFilters(filterConfigs), destroy() }
 */
export async function createOverlay(video) {
  console.log('[Streamizer] createOverlay called', video)

  // --- Canvas positioning helpers ---
  function getRect() {
    return video.getBoundingClientRect()
  }

  function positionCanvas(canvas) {
    const rect = getRect()
    canvas.style.position = 'fixed'
    canvas.style.top = `${rect.top}px`
    canvas.style.left = `${rect.left}px`
    canvas.style.width = `${rect.width}px`
    canvas.style.height = `${rect.height}px`
    canvas.style.zIndex = '2147483640'
    canvas.style.pointerEvents = 'none'
  }

  // --- Init PIXI ---
  const rect = getRect()
  console.log('[Streamizer] video rect:', rect.width, 'x', rect.height)

  console.log('[Streamizer] creating PIXI.Application...')
  const app = new PIXI.Application()
  await app.init({
    backgroundAlpha: 0,
    width: rect.width || 640,
    height: rect.height || 360,
    antialias: false
  })
  console.log('[Streamizer] PIXI.Application ready, renderer:', app.renderer.type)

  positionCanvas(app.canvas)
  document.body.appendChild(app.canvas)

  // Don't hide the video — some players (VideoJS) break when visibility is changed.
  // The PIXI canvas sits on top at max z-index and covers it visually.

  // Wait for the video to have actual frame data before capturing it as a texture
  if (video.readyState < 2) {
    console.log('[Streamizer] waiting for video to have data...')
    await new Promise((resolve) => {
      video.addEventListener('canplay', resolve, { once: true })
    })
    console.log('[Streamizer] video ready')
  }

  // --- Video sprite ---
  const texture = PIXI.Texture.from(video)
  const sprite = new PIXI.Sprite(texture)
  sprite.width = app.screen.width
  sprite.height = app.screen.height
  app.stage.addChild(sprite)
  console.log('[Streamizer] overlay ready, canvas appended to body')

  // PIXI 8: use texture.source.update() to push new video frames to GPU each tick
  app.ticker.add(() => {
    texture.source.update()
    sprite.width = app.screen.width
    sprite.height = app.screen.height
  })

  // --- Canvas sync (size + position + fullscreen) ---
  function getFullscreenEl() {
    return document.fullscreenElement || document.webkitFullscreenElement || null
  }

  function isVideoFullscreen() {
    const fs = getFullscreenEl()
    return fs && (fs === video || fs.contains(video))
  }

  function syncCanvas() {
    if (isVideoFullscreen()) {
      const fs = getFullscreenEl()
      // Move canvas into the fullscreen element so it's visible
      if (app.canvas.parentElement !== fs) {
        fs.appendChild(app.canvas)
      }
      app.canvas.style.position = 'absolute'
      app.canvas.style.top = '0'
      app.canvas.style.left = '0'
      app.canvas.style.width = '100%'
      app.canvas.style.height = '100%'
      app.renderer.resize(fs.clientWidth || 640, fs.clientHeight || 360)
    } else {
      // Move canvas back to body if returning from fullscreen
      if (app.canvas.parentElement !== document.body) {
        document.body.appendChild(app.canvas)
      }
      const r = getRect()
      app.renderer.resize(r.width || 640, r.height || 360)
      positionCanvas(app.canvas)
    }
  }

  const resizeObserver = new ResizeObserver(syncCanvas)
  resizeObserver.observe(video)

  window.addEventListener('scroll', syncCanvas, { passive: true })
  window.addEventListener('resize', syncCanvas, { passive: true })
  document.addEventListener('fullscreenchange', syncCanvas)
  document.addEventListener('webkitfullscreenchange', syncCanvas)

  // --- Luminance probe — shared by any filter that exposes lumMin/lumMax ---
  let lumProbe = null
  let probedLumMin = 0.0
  let probedLumMax = 1.732
  let adaptiveFilters = []

  // --- Public API ---
  function setFilters(filterConfigs) {
    const enabledConfigs = filterConfigs.filter((c) => c.enabled)
    const active = enabledConfigs.map((c) => buildFilter(c)).filter(Boolean)
    sprite.filters = active.length ? active : []

    // Collect all active filter instances that support adaptive luminance range
    adaptiveFilters = active.filter((f) => 'lumMin' in f)

    // Apply the last probed range immediately to any newly built instances
    adaptiveFilters.forEach((f) => { f.lumMin = probedLumMin; f.lumMax = probedLumMax })

    // Start probe if any adaptive filter is active; stop it if none are
    if (adaptiveFilters.length > 0 && !lumProbe) {
      lumProbe = createLuminanceProbe(video, 1000, (min, max) => {
        probedLumMin = min
        probedLumMax = max
        adaptiveFilters.forEach((f) => { f.lumMin = min; f.lumMax = max })
      })
    } else if (adaptiveFilters.length === 0 && lumProbe) {
      lumProbe.destroy()
      lumProbe = null
    }
  }

  function setVisible(v) {
    app.canvas.style.display = v ? '' : 'none'
  }

  function setBlackBg(v) {
    // Clear to opaque 50% gray each frame so the real video can't bleed through
    // filter gaps, without skewing the filter's luminance perception toward black.
    app.renderer.background.color = 0x808080
    app.renderer.background.alpha = v ? 1 : 0
  }

  function destroy() {
    if (lumProbe) { lumProbe.destroy(); lumProbe = null }
    resizeObserver.disconnect()
    window.removeEventListener('scroll', syncCanvas)
    window.removeEventListener('resize', syncCanvas)
    document.removeEventListener('fullscreenchange', syncCanvas)
    document.removeEventListener('webkitfullscreenchange', syncCanvas)
    app.destroy(true)
  }

  return { setFilters, setVisible, setBlackBg, destroy }
}
