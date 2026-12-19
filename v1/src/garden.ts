// The name and the border share one small, in-memory seed bank. Keep their
// limits separate so a long sweep never crowds out gifts from the name.
// The same poppies, buttercups and daisy whites as the ambient meadow.
export const palette = [0xf75431, 0xffac18, 0xff9171, 0xffdfac, 0xff5b0c, 0xfffcdd, 0xffdb40]
export const hues = ['red', 'gold', 'coral', 'peach', 'orange', 'cream', 'yellow']
export type Seed = {
  index: number
  x: number
  id: number
  source: 'name' | 'border'
  instant: boolean
  height?: number
}
export const limits = { name: 40, border: 72 }
export const seeds: Seed[] = []
let serial = 0
export const changes = new EventTarget()
export function plant(
  index: number,
  x: number,
  source: Seed['source'],
  options: {
    instant: boolean
    replaced?: number
    height?: number
    grouped?: boolean
    letter?: string
  },
) {
  const { instant, replaced, height, grouped } = options
  // A resown patch replaces its old flower in both views. An older id
  // might already have left the rolling set of flowers shown at Contact.
  if (replaced !== undefined) {
    const previous = seeds.findIndex((s) => s.id === replaced)
    if (previous >= 0) seeds.splice(previous, 1)
  }
  const limit = limits[source]
  const row = seeds.filter((s) => s.source === source)
  if (row.length >= limit) seeds.splice(seeds.indexOf(row[0]), 1)
  const seed = { index, x, source, id: ++serial, instant, height }
  seeds.push(seed)
  if (!grouped) publishPlanting(options.letter)
  return seed
}

// One press changes the shared arrangement once. Its flights can finish
// out of order without rewriting the count or interrupting an announcement.
export function publishPlanting(letters = '') {
  const { index, source } = seeds.at(-1)!
  changes.dispatchEvent(new Event('plant'))
  if (source === 'name')
    document.getElementById('art')!.dataset.flowers = String(
      seeds.filter((s) => s.source === 'name').length,
    )
  const status = document.querySelector<HTMLElement>('#growth')
  if (!status) return
  const what =
    letters.length > 1
      ? letters.length + ' wildflowers'
      : (index === 4 ? 'an ' : 'a ') + hues[index] + ' flower'
  const places = letters.toUpperCase().split('')
  const location =
    places.length > 1
      ? 'on ' + places.slice(0, -1).join(', ') + ' and ' + places.at(-1)
      : letters
        ? 'on ' + places[0]
        : ''
  status.textContent =
    'Planted ' +
    what +
    (location ? ' ' + location : '') +
    (source === 'name' ? '. ' : ' in the meadow. ') +
    serial +
    ' planted this visit.'
}

// A keyboard planting can precede the very first frame of the second scene.
// Store it here along with pointer plantings so the renderer can catch up.
let nextBorder = 0
export function plantBorder(position?: number, height?: number) {
  const index = (nextBorder * 3 + 2) % hues.length
  const x = position ?? 0.5 + 0.32 * Math.sin(nextBorder * 2.4)
  nextBorder++
  plant(index, x, 'border', { instant: position === undefined, height })
  return hues[index]
}

export function meadowAccess(canvas: HTMLCanvasElement, available: boolean) {
  if (available) {
    canvas.tabIndex = 0
    canvas.removeAttribute('aria-hidden')
  } else {
    canvas.removeAttribute('tabindex')
    canvas.setAttribute('aria-hidden', 'true')
  }
}
