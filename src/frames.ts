// Always follow the browser clock for visible movement. Lower rendering
// cost only after repeated slow frames, ignoring pauses and isolated hitches.
export function frameBudget() {
  let frames = 0,
    late = 0,
    level = 0
  function sample(interval: number, running: boolean) {
    if (!running || interval <= 0 || interval > 150) {
      frames = late = 0
      return false
    }
    if (level === 2) return false
    if (interval > 22) late++
    if (++frames < 72) return false
    const reduce = late >= 14
    frames = late = 0
    if (reduce) level++
    return reduce
  }
  function ratio(width: number, height: number, limit: number) {
    const full = Math.min(2, devicePixelRatio, Math.sqrt(limit / (width * height)))
    return Math.max(Math.min(full, 0.8), full * 0.82 ** level)
  }
  // Pixel count mainly saves fragment work. The denser grass can also
  // run out of vertex time on a smaller GPU. Reduce both on sustained misses.
  function blades(full: number) {
    return Math.ceil(full * 0.82 ** level)
  }
  return { sample, ratio, blades }
}
