// The unit is the height of a lowercase letter before grooming.
const widths = [0.94, 0.31, 0.945, 0.99, 0.916, 0.71, 0.949, 0.92]
const angles = [3, -3, 2, -7, -6, 3, -5, -4]
const rise = [0.01, 0.075, 0.045, -0.01, 0.085, 0.025, -0.04, 0.035]
export const phrase = 'nikocruz'
function line(start: number, end: number, spacing: number) {
  const row: number[] = []
  let x = 0
  for (let i = start; i < end; i++) {
    if (i > start) x += i === 4 ? 0.57 : spacing
    row.push(x + widths[i] / 2)
    x += widths[i]
  }
  return { width: x, row: row.map((c) => c - x * 0.5) }
}
export function compose(width: number, height: number, stacked: boolean) {
  const a = line(0, stacked ? 4 : 8, 0.174)
  const b = line(4, 8, 0.18)
  const units = stacked ? Math.max(a.width, b.width) : a.width
  const scale = Math.min(
    (width * (stacked ? 0.887 : 0.888)) / units,
    height * (stacked ? 0.212 : 0.215),
    // Clear the sticky header on short 4:5 displays.
    stacked ? Math.max(40, (height * 0.444 - 74) / 1.98) : Infinity,
  )
  const centerY = height * (stacked ? 0.444 : height < 510 ? 0.454 : 0.425)
  const positions = widths.map((w, i) => {
    const lower = stacked && i >= 4
    const baseline = rise[i] + (stacked ? (lower ? -1.32 : 0.122) : -0.65)
    return {
      x: lower ? b.row[i - 4] : a.row[i],
      y: baseline + 0.51,
      angle: (angles[i] * Math.PI) / 180,
      width: w,
    }
  })
  return { positions, scale, centerY, stacked, width, height }
}
export type Layout = ReturnType<typeof compose>

// The straight-on camera has no perspective. Test the resting outlines in
// the same units as the lettering, including the open counters of n, o and u.
// The padding covers their rotation and leaves the gaps between letters free.
export function letterAt(layout: Layout, x: number, y: number) {
  for (let i = 0; i < layout.positions.length; i++) {
    const home = layout.positions[i]
    const dx = x - home.x
    const dy = y - home.y
    const padding = i === 1 ? 0.074 : 0.035
    if (Math.abs(dx) > home.width * 0.5 + padding) continue
    if (dy >= -0.606 && dy <= 0.625) return i
    // The k is the sole ascender. Keep the space above its arm open.
    if (i === 2 && dx < -0.12 && dy > 0.625 && dy <= 1.014) return i
  }
  return -1
}

export function generator(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

// A click keeps one aimed seed. Companions fan out to distinct letters.
// Slightly favor neighboring letters, with a chance to cross the whole name.
export function burstTargets(aim: number, count: number) {
  const choices = Array.from({ length: count }, (_, i) => i).filter((i) => i !== aim)
  const targets = [aim]
  const n = 1 + Math.floor(Math.random() * 3)
  for (let i = 0; i < n; i++) {
    const local = choices.filter((k) => Math.abs(k - aim) <= 2)
    const group = local.length && Math.random() < 0.52 ? local : choices
    const picked = group[Math.floor(Math.random() * group.length)]
    targets.push(picked)
    choices.splice(choices.indexOf(picked), 1)
  }
  return targets
}
