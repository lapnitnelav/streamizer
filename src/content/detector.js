const PROCESSED_ATTR = 'data-streamizer'

function isEligible(video) {
  return (
    video instanceof HTMLVideoElement &&
    !video.hasAttribute(PROCESSED_ATTR)
  )
}

function markAndEmit(video, callback) {
  video.setAttribute(PROCESSED_ATTR, '1')
  callback(video)
}

/**
 * Finds existing and future <video> elements on the page.
 * Calls callback(videoEl) once per video found.
 */
export function detectVideos(callback) {
  console.log('[Streamizer] detectVideos started')

  // Scan what's already in the DOM
  const existing = document.querySelectorAll('video')
  console.log(`[Streamizer] initial scan: found ${existing.length} video element(s)`)
  existing.forEach((video) => {
    if (isEligible(video)) {
      console.log('[Streamizer] emitting existing video', video)
      markAndEmit(video, callback)
    }
  })

  // Watch for dynamically added videos (SPAs, lazy loaders, etc.)
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue
        if (node.matches('video') && isEligible(node)) {
          console.log('[Streamizer] MutationObserver: new video node added', node)
          markAndEmit(node, callback)
        }
        node.querySelectorAll?.('video').forEach((video) => {
          if (isEligible(video)) {
            console.log('[Streamizer] MutationObserver: video found inside added node', video)
            markAndEmit(video, callback)
          }
        })
      }
    }
  })

  observer.observe(document.body, { childList: true, subtree: true })
  console.log('[Streamizer] MutationObserver watching for new videos')
}
