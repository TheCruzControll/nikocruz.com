import { reduceMotion, onMotionChange } from './motion'

const fine = matchMedia('(hover: hover) and (pointer: fine)')

// The button keeps its natural width and italic bearings. Measure after a
// resize/font swap. During play each letter only moves along its own column.
export function kineticType(address: HTMLAnchorElement | HTMLButtonElement) {
  const label = address.textContent!.trim()
  const isRole = address instanceof HTMLButtonElement
  const letters = Array.from(label, (letter) => {
    const span = document.createElement('span')
    span.textContent = letter
    span.setAttribute('aria-hidden', 'true')
    return { span, center: 0, lift: 0 }
  })
  address.setAttribute('aria-label', label)
  address.replaceChildren(...letters.map((l) => l.span))

  let target = -1,
    origin = 0.5,
    start = -Infinity,
    width = 1,
    raf = 0,
    prev = 0
  function measure() {
    width = Math.max(1, address.offsetWidth)
    for (const l of letters) l.center = (l.span.offsetLeft + l.span.offsetWidth * 0.5) / width
  }
  new ResizeObserver(measure).observe(address)
  document.fonts.ready.then(measure)

  function tick(now: number) {
    const dt = Math.max(0, Math.min(0.05, (now - prev) / 1000))
    prev = now
    let busy = false
    for (const l of letters) {
      const d = l.center - target
      // Keep a shallow continuous arc under a resting pointer. Reserve the
      // stronger lift for a seed leaving the type.
      const hover = target < 0 ? 0 : isRole ? 0.39 * Math.exp(-d * d * 79) : Math.exp(-d * d * 185)
      const distance = Math.abs(l.center - origin)
      const u = (now - start - distance * 120) / 160
      const pulse = u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) * (1 - distance * 0.72)
      const aim = Math.max(hover, pulse)
      const next = aim + (l.lift - aim) * Math.exp(-dt * (aim > l.lift ? 34 : 27))
      const settled = Math.abs(aim - next) < 0.002
      const y = settled ? aim : next
      if (!settled || u < 1) busy = true
      if (Math.abs(y - l.lift) < 0.0001 && !(settled && y !== l.lift)) continue
      l.lift = y
      l.span.style.transform =
        y < 0.0001 ? '' : 'translateY(' + -y * (isRole ? 0.155 : 0.16) + 'em)'
    }
    raf = busy ? requestAnimationFrame(tick) : 0
  }
  function request() {
    if (!raf && !reduceMotion) {
      prev = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }
  function move(e: PointerEvent) {
    if (!fine.matches || e.pointerType === 'touch' || reduceMotion) return
    target = e.offsetX / width
    request()
  }
  function reset() {
    cancelAnimationFrame(raf)
    raf = 0
    target = -1
    start = -Infinity
    for (const l of letters) {
      l.lift = 0
      l.span.style.transform = ''
    }
  }
  address.onpointerenter = address.onpointermove = move
  address.onpointercancel = address.onpointerleave = () => {
    if (target >= 0) {
      target = -1
      request()
    }
  }
  onMotionChange(reset)
  new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) reset()
  }).observe(address)
  return function wave(from = 0.5) {
    if (reduceMotion) return
    start = performance.now()
    origin = from
    request()
  }
}
