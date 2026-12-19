import { compose, phrase, burstTargets, letterAt } from './layout'
import { kineticType } from './kinetic'
import { paused, showMotionControl } from './motion'

type Action =
  | { kind: 'name'; index: number }
  | { kind: 'poppy' }
  | { kind: 'scatter'; fraction: number; targets: number[] }

type Deliver = (input: Action, animate: boolean) => void

// Set up one set of controls before loading Three. The DOM and focus stay in
// place when the poster gives way to the first rendered frame.
export function heroControls(host: HTMLElement) {
  const role = document.querySelector<HTMLButtonElement>('.profession')!
  const bud = document.querySelector<HTMLButtonElement>('.hotspot')!
  const hint = host.querySelector<HTMLElement>('.invite')!
  const feedback = document.querySelector<HTMLElement>('#growth')!
  const pulse = kineticType(role)
  // These are the two viewport sizes used for the static posters.
  const wide = compose(1960, 980, false),
    tall = compose(560, 792, true)
  const pending: Action[] = []
  let deliver: Deliver | undefined
  let letter = 0,
    sequence = 0,
    tint = 0,
    count = 0

  function markLetter(layout: ReturnType<typeof compose>) {
    const { x, y, width } = layout.positions[letter]
    const stem = letter === 2 ? 0.39 : 0
    const style = host.style
    style.setProperty('--key-x', layout.width / 2 + layout.scale * x + 'px')
    style.setProperty('--key-y', layout.centerY - layout.scale * (y + stem / 2) + 'px')
    style.setProperty('--key-width', layout.scale * (width + 0.16) + 'px')
    style.setProperty('--key-height', layout.scale * (1.35 + stem) + 'px')
    host.dataset.letter = phrase[letter]
  }
  function arrange() {
    const w = host.clientWidth,
      h = host.clientHeight
    const layout = compose(w, h, getComputedStyle(host).getPropertyValue('--stacked') === '1')
    const { scale, centerY, positions, stacked } = layout
    const cover = stacked ? tall : wide
    host.style.setProperty('--poster-center', centerY + 'px')
    host.style.setProperty('--poster-width', (scale * cover.width) / cover.scale + 'px')
    host.parentElement!.style.setProperty(
      '--name-bottom',
      h - centerY - scale * (stacked ? 1.5 : 0.85) + 'px',
    )
    markLetter(layout)
    // The upper row ends at O on a stacked name, and at Z on one line.
    const i = positions[1]
    const target = stacked ? 3 : 7
    const end = positions[target]
    hint.style.left = w / 2 + scale * (end.x + 0.04) + 'px'
    hint.style.top = centerY - scale * (end.y + 0.686) + 'px'
    const poppy = { x: i.x + 0.046, y: i.y + 0.893 }
    bud.style.left = w / 2 + scale * poppy.x + 'px'
    bud.style.top = centerY - scale * poppy.y + 'px'
    bud.style.width = bud.style.height = Math.max(44, scale * 0.61) + 'px'
    poster = { layout, poppy, target }
    return poster
  }
  let poster: {
    layout: ReturnType<typeof compose>
    poppy: { x: number; y: number }
    target: number
  }
  arrange()
  const sizing = new ResizeObserver(arrange)
  sizing.observe(host)
  function enable(available: boolean) {
    role.disabled = !available
    role.setAttribute(
      'aria-label',
      'Scatter seeds across the name',
    )
    role.classList.toggle('prompt', available && !role.classList.contains('tried'))
    bud.hidden = !available
    hint.hidden = !available
    host.tabIndex = available ? 0 : -1
    host.setAttribute('role', available ? 'button' : 'img')
    if (available) host.setAttribute('aria-describedby', 'letter-tip')
    else host.removeAttribute('aria-describedby')
    host.setAttribute(
      'aria-label',
      available
        ? 'Niko Cruz in meadow grass. Grow wildflowers in the letters.'
        : 'Niko Cruz in meadow grass, with a flower above the i.',
    )
    if (!available) {
      sizing.disconnect()
      if (pending.length) feedback.textContent = 'The meadow could not load.'
      pending.length = 0
      host.removeAttribute('data-sowing')
    }
    showMotionControl()
  }
  function send(action: Action) {
    if (role.disabled) return
    hint.classList.add('spent')
    if (deliver) {
      deliver(action, !paused)
      return
    }
    // Keep only the most recent arrangements during a very long connection
    // stall. Older flowers would have fallen outside the visible garden.
    if (pending.length === 32) pending.shift()
    pending.push(action)
    count += action.kind === 'scatter' ? action.targets.length : 1
    const message = count === 1 ? 'Sowing a flower…' : 'Sowing ' + count + ' flowers…'
    feedback.textContent = message
    host.dataset.sowing = message
  }
  function grow() {
    send({ kind: 'name', index: letter })
  }
  host.onkeydown = (e) => {
    if (role.disabled || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
    let selected = e.key.length === 1 ? phrase.indexOf(e.key.toLowerCase()) : -1
    if (e.key === 'Home') selected = 0
    if (e.key === 'End') selected = phrase.length - 1
    if (e.key === 'ArrowLeft') selected = (letter + phrase.length - 1) % phrase.length
    if (e.key === 'ArrowRight') selected = (letter + 1) % phrase.length
    if (selected >= 0) {
      e.preventDefault()
      letter = selected
      markLetter(poster.layout)
      feedback.textContent =
        phrase[letter].toUpperCase() + ', letter ' + (letter + 1) + ' of ' + phrase.length
      return
    }
    if (e.key !== ' ' && e.key !== 'Enter') return
    e.preventDefault()
    if (!e.repeat) grow()
  }
  // Let the browser hit-test the rotated text and stroke. The same
  // activation works on the loading poster and the rendered name.
  host.onclick = (e) => {
    if (hint.contains(e.target as Node)) return send({ kind: 'name', index: poster.target })
    if (!e.detail && e.target === host) return grow()
    if (deliver || !e.detail) return
    // Accept an early press on the poster without installing a second
    // pointer handler over the live canvas.
    const { layout, poppy } = poster
    const box = host.getBoundingClientRect()
    const x = (e.clientX - box.left - layout.width / 2) / layout.scale
    const y = (layout.centerY - e.clientY + box.top) / layout.scale
    if (Math.hypot(x - poppy.x, y - poppy.y) < 0.31) send({ kind: 'poppy' })
    else {
      const index = letterAt(layout, x, y)
      if (index >= 0) send({ kind: 'name', index })
    }
  }
  // Once live, the captured pointer releases the flower through the same
  // spring as a pull. Keep native activation for keyboard and AT, plus
  // every kind of press while only the poster is visible.
  bud.onclick = (e) => {
    if (!deliver || !e.detail) send({ kind: 'poppy' })
  }
  role.setAttribute('aria-describedby', 'burst-help')
  function launch(fraction: number, targets: number[]) {
    role.classList.remove('prompt')
    role.classList.add('sending', 'tried')
    clearTimeout(tint)
    tint = window.setTimeout(() => role.classList.remove('sending'), 720)
    if (!paused) pulse(fraction)
    send({ kind: 'scatter', fraction, targets })
  }
  const fractionAt = (x: number, box: DOMRect) =>
    Math.max(0, Math.min(0.999, (x - box.left) / box.width))
  const lane = (u: number) => Math.floor(u * phrase.length)
  // A horizontal sweep plays the letters in order. Fill gaps between sparse
  // pointer samples and let each letter catch one seed per stroke.
  let stroke:
    { id: number; x: number; y: number; box: DOMRect; last: number; drawn: number } | undefined
  let swept = false
  role.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    const box = role.getBoundingClientRect()
    swept = false
    stroke = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      box,
      last: lane(fractionAt(e.clientX, box)),
      drawn: 0,
    }
  }
  function slide(e: PointerEvent) {
    const s = stroke
    if (!s || s.id !== e.pointerId) return
    if (e.type === 'pointermove' && !(e.buttons & 1)) {
      stroke = undefined
      return
    }
    if (!swept) {
      const dx = Math.abs(e.clientX - s.x)
      const dy = Math.abs(e.clientY - s.y)
      if (dy > 9 && dy > dx) {
        stroke = undefined
        return
      }
      if (dx < 12 || dx < 1.4 * dy) return
      swept = true
      if (e.type === 'pointermove') role.setPointerCapture(s.id)
    }
    const dest = lane(fractionAt(e.clientX, s.box))
    const crossed: number[] = []
    for (let i = s.last; ; i += Math.sign(dest - i)) {
      if (!(s.drawn & (1 << i))) {
        crossed.push(i)
        s.drawn |= 1 << i
      }
      if (i === dest) break
    }
    s.last = dest
    if (crossed.length) launch((dest + 0.5) / phrase.length, crossed)
  }
  role.addEventListener('pointermove', slide)
  role.onpointerup = (e) => {
    if (stroke?.id !== e.pointerId) return
    slide(e)
    stroke = undefined
  }
  role.addEventListener('pointercancel', () => {
    stroke = undefined
  })
  role.onlostpointercapture = () => {
    stroke = undefined
  }
  role.onclick = (e) => {
    if (e.detail && swept) {
      swept = false
      return
    }
    const fraction = e.detail
      ? fractionAt(e.clientX, role.getBoundingClientRect())
      : (((sequence++ * 3 + 3) % phrase.length) + 0.5) / phrase.length
    const targets = burstTargets(lane(fraction), phrase.length)
    if (!e.detail) role.dataset.burst = targets.length + ' flowers · Enter for more'
    launch(fraction, targets)
  }
  role.onblur = () => delete role.dataset.burst
  function connect(render: Deliver) {
    sizing.disconnect()
    deliver = render
    host.removeAttribute('data-sowing')
    for (const action of pending) render(action, false)
    pending.length = 0
  }
  enable(true)
  return { role, bud, hint, enable, arrange, connect }
}
