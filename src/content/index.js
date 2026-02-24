import 'pixi.js/unsafe-eval' // patches PixiJS to avoid eval — must be first
console.log('[Streamizer] content script loaded')
import { detectVideos } from './detector.js'
import { createOverlay } from './overlay.js'
import { createUI } from './ui.js'

let overlayInstance = null
let creating = false // prevent concurrent createOverlay calls while async init is pending

detectVideos(async (video) => {
  if (overlayInstance || creating) return
  creating = true

  try {
    overlayInstance = await createOverlay(video)
    createUI((filterConfigs) => {
      overlayInstance.setFilters(filterConfigs)
    })
  } finally {
    creating = false
  }
})
