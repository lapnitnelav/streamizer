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
import { RevealFilter } from './reveal-filter.js'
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

  // Background sprite — same texture, no filters, only shown in timelapse mode.
  // Sits below sprite (index 0) so it covers the live video through any
  // transparent pixels that filters (e.g. revealFilter) would otherwise expose.
  const bgSprite = new PIXI.Sprite(texture)
  bgSprite.width = app.screen.width
  bgSprite.height = app.screen.height
  bgSprite.visible = false
  app.stage.addChildAt(bgSprite, 0) // sprite shifts to index 1

  console.log('[Streamizer] overlay ready, canvas appended to body')

  // --- Reveal animation ---
  const revealFilter = new RevealFilter()
  let revealSpeed = 0   // progress units per second; 0 = not animating

  // --- Timelapse capture canvases (A/B double-buffer) ---
  // VideoSource auto-uploads the video element to GPU on every render regardless
  // of texture.source.update() calls, so we can't freeze it that way.
  // Instead, we draw frames into plain 2D canvases and swap sprite.texture.
  //
  // Two slots so that in reveal mode the OLD frame (bgSprite) and NEW frame
  // (sprite, with filters + reveal animation) are distinct textures.
  const capW = video.videoWidth || rect.width || 640
  const capH = video.videoHeight || rect.height || 360
  const capCanvas = [document.createElement('canvas'), document.createElement('canvas')]
  capCanvas.forEach(c => { c.width = capW; c.height = capH })
  const capCtx = capCanvas.map(c => c.getContext('2d'))
  let capTex = [null, null]   // PIXI textures, created lazily per slot
  let capCurrent = 0          // which slot is currently displayed on sprite
  let timelapseTimer = null
  let tlRevealDuration = null // null = instant swap; number = reveal over that many seconds
  let tlRevealDirection = 0

  // PIXI 8: use texture.source.update() to push new video frames to GPU each tick
  app.ticker.add((ticker) => {
    texture.source.update()
    sprite.width = app.screen.width
    sprite.height = app.screen.height
    bgSprite.width = app.screen.width
    bgSprite.height = app.screen.height
    if (revealSpeed > 0) {
      const next = revealFilter.progress + revealSpeed * (ticker.deltaMS / 1000)
      revealFilter.progress = Math.min(1, next)
      if (revealFilter.progress >= 1) revealSpeed = 0
    }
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
    // Always append revealFilter last so it clips the composed output
    sprite.filters = active.length ? [...active, revealFilter] : []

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

  function captureFrame() {
    const next = 1 - capCurrent
    capCtx[next].drawImage(video, 0, 0, capW, capH)
    if (!capTex[next]) {
      capTex[next] = PIXI.Texture.from(capCanvas[next])
    } else {
      capTex[next].source.update()
    }

    if (tlRevealDuration !== null && capTex[capCurrent] !== null) {
      // Cross-fade: old frame stays on bgSprite, new frame revealed on top via sprite
      bgSprite.texture = capTex[capCurrent]
      bgSprite.visible = true
      sprite.texture = capTex[next]
      animateReveal(tlRevealDuration, tlRevealDirection)
    } else {
      // Instant swap — both sprites show the new frame
      sprite.texture = capTex[next]
      bgSprite.texture = capTex[next]
    }

    capCurrent = next
  }

  function setTimelapseReveal(duration, direction) {
    tlRevealDuration  = duration ?? null   // null = instant swap
    tlRevealDirection = direction ?? 0
  }

  function setTimelapse(sec) {
    if (timelapseTimer !== null) {
      clearInterval(timelapseTimer)
      timelapseTimer = null
    }
    if (sec === null) {
      sprite.texture = texture
      bgSprite.texture = texture
      bgSprite.visible = false
      capCurrent = 0  // reset buffer index for next activation
      return
    }
    captureFrame()  // freeze on current frame immediately
    timelapseTimer = setInterval(captureFrame, sec * 1000)
  }

  function destroy() {
    if (timelapseTimer !== null) { clearInterval(timelapseTimer); timelapseTimer = null }
    capTex.forEach((t, i) => { if (t) { t.destroy(); capTex[i] = null } })
    if (lumProbe) { lumProbe.destroy(); lumProbe = null }
    resizeObserver.disconnect()
    window.removeEventListener('scroll', syncCanvas)
    window.removeEventListener('resize', syncCanvas)
    document.removeEventListener('fullscreenchange', syncCanvas)
    document.removeEventListener('webkitfullscreenchange', syncCanvas)
    app.destroy(true)
  }

  function animateReveal(durationSec, direction = 0) {
    revealFilter.progress = 0
    revealFilter.direction = direction
    revealSpeed = 1 / Math.max(durationSec, 0.1)
  }

  function resetReveal() {
    revealSpeed = 0
    revealFilter.progress = 1
  }

  return { setFilters, setVisible, setBlackBg, animateReveal, resetReveal, setTimelapse, setTimelapseReveal, destroy }
}
