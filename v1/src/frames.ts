// Always follow the browser clock for visible movement. Lower rendering
// cost only after repeated slow frames, ignoring pauses and isolated hitches.
export function frameBudget() {
  let frames = 0,
    late = 0,
    atThirty = 0,
    steady = 0,
    level = 0
  function sample(interval: number, running: boolean) {
    if (!running || interval <= 0 || interval > 150) {
      frames = late = atThirty = steady = 0
      return false
    }
    if (interval > 22) late++
    if (interval >= 31 && interval <= 35.5) atThirty++
    if (++frames < 72) return false
    // A browser can schedule every frame at 30 Hz, even on a blank page.
    // Count misses against that cadence only when it dominates a window.
    // A mix of 16 and 33 ms frames still signals real dropped refreshes.
    const misses = atThirty >= 59 ? late - atThirty : late
    frames = late = atThirty = 0
    const previous = level
    steady = misses < 4 && level > 0 ? steady + 1 : 0
    if (misses >= 14) level = Math.min(2, level + 1)
    else if (steady === 4) {
      level--
      steady = 0
    }
    return level !== previous
  }
  function ratio(width: number, height: number, limit: number, maxDensity = 2) {
    const full = Math.min(maxDensity, devicePixelRatio, Math.sqrt(limit / (width * height)))
    // Thin the field first. If it still struggles, reduce supersampling
    // without upscaling a sub-CSS-pixel image on ordinary displays.
    return level < 2 ? full : Math.max(Math.min(full, 1), full * 0.8)
  }
  // Pixel count mainly saves fragment work. The denser grass can also
  // run out of vertex time on a smaller GPU. Reduce both on sustained misses.
  function blades(full: number) {
    return Math.ceil(full * 0.82 ** level)
  }
  return { sample, ratio, blades }
}
