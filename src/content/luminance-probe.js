/**
 * Samples a video element at low resolution once per `interval` ms,
 * computes the 5th/95th percentile luminance (matching GLSL length(rgb)),
 * and calls onUpdate(min, max) when the range is meaningful.
 *
 * Returns { destroy() }.
 */
export function createLuminanceProbe(video, interval, onUpdate) {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 36
  const ctx = canvas.getContext('2d', { willReadFrequently: true })

  function sample() {
    if (video.readyState < 2 || video.videoWidth === 0) return
    try {
      ctx.drawImage(video, 0, 0, 64, 36)
    } catch {
      return // tainted canvas (CORS-restricted video) — skip silently
    }

    const { data } = ctx.getImageData(0, 0, 64, 36)
    const lums = new Float32Array(data.length / 4)
    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      const r = data[i]     / 255
      const g = data[i + 1] / 255
      const b = data[i + 2] / 255
      // Match GLSL length(rgb): ranges 0 → √3 ≈ 1.732
      lums[j] = Math.sqrt(r * r + g * g + b * b)
    }

    lums.sort() // Float32Array sorts numerically by default
    const n = lums.length
    const min = lums[Math.floor(n * 0.05)] // 5th percentile — ignore extreme darks
    const max = lums[Math.floor(n * 0.95)] // 95th percentile — ignore blown highlights

    // Only update if there's a meaningful luminance range (avoid degenerate flat frames)
    if (max - min > 0.05) {
      onUpdate(min, max)
    }
  }

  sample() // fire immediately so first render isn't waiting a full interval
  const timer = setInterval(sample, interval)

  return {
    destroy() { clearInterval(timer) }
  }
}
