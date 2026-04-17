import 'pixi.js/unsafe-eval' // patches PixiJS to avoid eval — must be first
console.log('[Streamizer] content script loaded')
import { detectVideos } from './detector.js'
import { createOverlay } from './overlay.js'
import { createUI } from './ui.js'
import { loadDomainExcluded } from './storage.js'

const ENABLED_KEY = 'streamizer:enabled'
const DOMAIN_KEY = 'streamizer:exclude:' + location.origin

let overlayInstance = null
let uiInstance = null
let creating = false // prevent concurrent createOverlay calls while async init is pending

let globalEnabled = true
let domainExcluded = false

detectVideos(async (video) => {
  if (overlayInstance || creating) return
  creating = true

  try {
    overlayInstance = await createOverlay(video)
    uiInstance = await createUI(
      (filterConfigs) => {
        overlayInstance.setFilters(filterConfigs)
      },
      (excluded) => {
        domainExcluded = excluded
        applyState()
      },
      (blackBg) => {
        overlayInstance.setBlackBg(blackBg)
      },
      (durationSec, direction) => {
        if (durationSec === null) overlayInstance.resetReveal()
        else overlayInstance.animateReveal(durationSec, direction)
      },
      (sec) => {
        overlayInstance.setTimelapse(sec)
      },
      (duration, direction) => {
        overlayInstance.setTimelapseReveal(duration, direction)
      }
    )

    // Apply initial state
    const [stored, initialExcluded] = await Promise.all([
      chrome.storage.local.get(ENABLED_KEY),
      loadDomainExcluded()
    ])
    globalEnabled = stored[ENABLED_KEY] !== false
    domainExcluded = initialExcluded
    applyState()

    // React to popup toggles in real time
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return
      if (ENABLED_KEY in changes) {
        globalEnabled = changes[ENABLED_KEY].newValue !== false
        applyState()
      }
      if (DOMAIN_KEY in changes) {
        domainExcluded = changes[DOMAIN_KEY].newValue === true
        applyState()
      }
    })
  } finally {
    creating = false
  }
})

function applyState() {
  const active = globalEnabled && !domainExcluded
  overlayInstance?.setVisible(active)
  uiInstance?.setVisible(active)
}
