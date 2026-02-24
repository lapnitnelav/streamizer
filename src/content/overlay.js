import * as PIXI from 'pixi.js'
import {
  AsciiFilter,
  BulgePinchFilter,
  CrossHatchFilter,
  DropShadowFilter,
  TiltShiftFilter
} from 'pixi-filters'
import { CrossHatchBlendFilter } from './crosshatch-blend.js'

/**
 * Builds a PIXI filter instance from a config object.
 * { id, enabled, params }
 */
function buildFilter(config) {
  const p = config.params || {}
  switch (config.id) {
    case 'ascii':
      return new AsciiFilter({ size: p.size ?? 8 })
    case 'bulge':
      return new BulgePinchFilter({
        radius: p.radius ?? 300,
        strength: p.strength ?? 0.5
      })
    case 'crosshatch':
      return new CrossHatchBlendFilter({ lineBlend: p.lineBlend ?? 1.0, bgBlend: p.bgBlend ?? 0.0 })
    case 'crosshatch-orig':
      return new CrossHatchFilter()
    case 'dropshadow':
      return new DropShadowFilter({
        blur: p.blur ?? 4,
        distance: p.distance ?? 10
      })
    case 'tiltshift':
      return new TiltShiftFilter({ gradientBlur: p.gradientBlur ?? 300 })
    case 'blur':
      return new PIXI.BlurFilter({ strength: p.strength ?? 8 })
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

  // --- Public API ---
  function setFilters(filterConfigs) {
    const active = filterConfigs
      .filter((c) => c.enabled)
      .map((c) => buildFilter(c))
      .filter(Boolean)
    sprite.filters = active.length ? active : []
  }

  function destroy() {
    resizeObserver.disconnect()
    window.removeEventListener('scroll', syncCanvas)
    window.removeEventListener('resize', syncCanvas)
    document.removeEventListener('fullscreenchange', syncCanvas)
    document.removeEventListener('webkitfullscreenchange', syncCanvas)
    app.destroy(true)
  }

  return { setFilters, destroy }
}
