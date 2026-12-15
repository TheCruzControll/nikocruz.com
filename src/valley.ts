import { view } from './edition.mjs'
import * as T from 'three'
import { hills } from './ridge'
import type { Weather } from './field'
import { changes, seeds, hues } from './garden'
import { pollen } from './pollen'
import { butterfly } from './butterfly'
import { swallow } from './flock'
import { frameBudget } from './frames'
import { meet } from './guys/scene.mjs'
import { covered, paused, onPause, showMotionControl } from './motion'

const { sin, cos, min, max, PI } = Math
const { smoothstep, damp } = T.MathUtils
export function mount(host: HTMLElement) {
  const canvas = host.querySelector('canvas')!
  const hint = host.querySelector<HTMLElement>('.invite')!
  const role = document.querySelector<HTMLButtonElement>('.occupation')!
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, 0, 0.01, 12)
  camera.position.z = 4
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  const budget = frameBudget()
  const weather: Weather = {
    time: { value: 0 },
    trail: { value: false },
    contact: new T.Vector4(0, 0, 0, 0),
    stroke: Array.from({ length: 8 }, () => new T.Vector4()),
  }
  const field = hills(scene, weather)
  const dust = pollen(scene)
  const birds = [0, 2.35, 4.18].map((phase) => swallow(scene, phase))
  const visitors = [butterfly(), butterfly(0xff8023), butterfly(0xffcf26)]
  visitors.forEach((b) => scene.add(b.body))
  let w = 1,
    h = 1,
    scale = 1,
    width = 1,
    height = 1,
    tall = false,
    t = 0.42,
    last = 0,
    frame = 0,
    alive = true,
    lost = false
  const header = document.querySelector('header')!
  let flightLevel = 0
  const point = new T.Vector2()
  const cueAt = () => (tall ? 0.74 : 0.75)
  let inside = false,
    bend = 0,
    cursor = 0,
    cooldown = 0
  const hand = weather.contact
  const flights: {
    u: number
    v: number
    from: T.Vector2
    elapsed: number
    duration: number
    lift: number
    root: ReturnType<typeof field.sow>
  }[] = []
  const tip = new T.Vector2()
  const focus = new T.Vector2()
  let landing = -10
  let cast: Awaited<ReturnType<typeof meet>> | undefined
  let passing = false
  function buffer() {
    const d = budget.ratio(width, height, tall ? 1250000 : 3000000)
    renderer.setSize(width * d, height * d, false)
    field.thinBlades((total) =>
      Math.floor((budget.blades(total) * (view.doc.landscape?.density ?? 100)) / 100),
    )
  }
  function resize() {
    width = host.clientWidth
    height = host.clientHeight
    tall = width / height <= 1
    scale = max(50, min(height / 6, width / 6.8))
    w = width / scale
    h = height / scale
    flightLevel = h * (tall ? 0.66 : 1 - max(0.184, header.offsetHeight / height + 0.053))
    camera.left = -w / 2
    camera.right = w / 2
    camera.top = h
    camera.updateProjectionMatrix()
    field.resize({ width, height, scale, stacked: tall })
    buffer()
    cast?.layout()
    hint.style.left = cueAt() * 100 + '%'
    hint.style.top = height * (1 - field.sky(cueAt())) - (tall ? 15 : 26) + 'px'
    flights.length = 0
    inside = false
    queue()
  }

  const status = document.getElementById('growth')!
  function announce(count: number) {
    const { id, index } = seeds.at(-1)!
    changes.dispatchEvent(new Event('plant'))
    host.dataset.flowers = String(seeds.filter((seed) => seed.source === 'name').length)
    const what = count === 1 ? 'one ' + hues[index] + ' flower' : count + ' wildflowers'
    status.textContent =
      'Planted ' +
      what +
      ' on the hills and in the meadow at Contact. ' +
      id +
      ' planted this visit.'
  }
  function scatter(origin: T.Vector2, count: number) {
    hint.classList.add('spent')
    for (let i = 0; i < count; i++) {
      const u = i === 0 ? 0.58 + Math.random() * 0.366 : 0.054 + Math.random() * 0.891
      const v = field.sky(u) * (i === 0 ? 0.935 : 0.34 + Math.random() * 0.57)
      const duration = 0.43 + Math.random() * 0.21
      const lag = i * 0.065
      const root = field.sow(u, v, paused ? 0 : 2.6 * (duration + lag))
      if (!paused) {
        if (flights.length >= 10) flights.shift()
        flights.push({
          u: root.u,
          v: root.v,
          from: origin.clone(),
          elapsed: -lag,
          duration,
          lift: 0.45 + Math.random() * 1.27,
          root,
        })
      }
    }
    announce(count)
    if (!paused) dust.scatter(origin, 12)
    queue()
  }
  function plant(p: T.Vector2) {
    const root = field.sow(0.5 + p.x / w, p.y / h)
    hint.classList.add('spent')
    announce(1)
    landing = t
    focus.set(root.flower.x, root.flower.y)
    if (!paused) dust.scatter(p, 21)
    queue()
  }
  function travel(dt: number) {
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i]
      f.elapsed += dt
      const j = f.elapsed / f.duration
      if (j <= 0) continue
      const x = (f.u - 0.5) * w,
        y = f.v * h
      if (j >= 1) {
        flights.splice(i, 1)
        tip.set(x, y)
        dust.scatter(tip, 9)
        landing = t
        focus.set(f.root.flower.x, f.root.flower.y)
        continue
      }
      for (let n = 0; n < 10; n++) {
        const a = j - n * 0.014
        if (a < 0) break
        dust.grain(
          f.from.x + (x - f.from.x) * a,
          f.from.y + (y - f.from.y) * a + 4 * a * (1 - a) * f.lift,
          n,
          a * 6 + i,
          true,
          0.87,
        )
      }
    }
  }
  function fly() {
    for (let i = 0; i < visitors.length; i++) {
      const visitor = visitors[i]
      visitor.body.visible = i < (view.doc.landscape?.butterflies ?? 3)
      if (!visitor.body.visible) continue
      const phase = 0.66 * t + i * 4.2
      const u =
        [0.406, 0.91, 0.35][i] + (i === 1 ? 0.047 : 0.103) * cos(phase) + 0.018 * cos(phase * 5.3)
      const x = w * (u - 0.5)
      const y =
        field.sky(u) * h + 0.36 + 0.13 * sin(t * 2 + i * 4) + 0.116 * cos(t * 3.41 + i * 1.57)
      const visit =
        i === 0 ? smoothstep(t - landing, 0, 1.17) * (1 - smoothstep(t - landing, 2.56, 4.13)) : 0
      visitor.body.position.set(
        x + (focus.x - x) * visit,
        y + (focus.y + 0.12 - y) * visit + 0.38 * sin(PI * visit),
        visit > 0.3 ? 0.7 : -3.82,
      )
      visitor.body.scale.setScalar((tall ? 1.13 : 0.92) * (i === 0 ? 1 : 0.76))
      visitor.body.rotation.z = 0.46 * cos(phase * 2.71) + 0.23 * sin(t * 2)
      visitor.flap(0.65 + 0.55 * sin((i % 2 === 1 ? 22 : 27) * t + 5 * i))
    }
    for (const [i, bird] of birds.entries()) {
      const clock = t + 9.28
      const d = Math.floor(clock / 17) % 2 ? -1 : 1
      const s = ((clock % 17) - i * 0.56) / 13
      bird.body.visible = i < (view.doc.landscape?.birds ?? 3) && s >= 0 && s <= 1
      if (!bird.body.visible) continue
      const p = bird.startle(t)
      const lift = 5 * p * Math.exp(-3.9 * p)
      const size = [0.9, 0.58, 0.72][i] * (1 + 0.09 * cos(t * 2 + i)) * (tall ? 1.3 : 1)
      const x = d * (s - 0.5) * (w + 1.4)
      const heightOffset = 0.074 * cos(2.8 * s * PI + i * 0.51) + [0.066, -0.078, 0.008][i]
      bird.body.position.set(x, flightLevel + heightOffset + lift * 0.31, 0.6)
      bird.body.scale.set(size * d, size, size)
      bird.body.rotation.set(0.28 * sin(t + i), 0, d * (0.075 * cos(9 * s + i) + lift))
      bird.bank(t + 0.13 * lift)
    }
  }
  function queue() {
    if (alive && !frame && !lost && !covered && !document.hidden)
      frame = requestAnimationFrame(draw)
  }
  function draw(now: number) {
    frame = 0
    if (!alive || lost || covered || document.hidden) return
    const interval = last ? now - last : 0
    last = now
    if (budget.sample(interval, !paused)) buffer()
    const dt = paused ? 0 : min(0.05, interval / 1000)
    t += dt
    weather.time.value = t * ((view.doc.landscape?.wind ?? 100) / 100)
    hand.z = paused ? 0 : damp(hand.z, inside ? 1 : 0, inside ? 29 : 7.2, dt)
    hand.w = damp(hand.w, bend, 19, dt)
    bend *= Math.exp(-8 * dt)
    weather.trail.value = false
    for (const m of weather.stroke) {
      m.z *= Math.exp(-dt * 4.8)
      if (paused || m.z < 0.006) m.z = 0
      else weather.trail.value = true
    }
    if (!paused) travel(dt)
    fly()
    cast?.step(dt)
    if (cast && !hint.classList.contains('spent')) {
      const near = cast.passingCue(cueAt())
      if (near !== passing) {
        passing = near
        hint.classList.toggle('passing', near)
      }
    }
    field.step(dt, paused)
    dust.step(dt, (scale * canvas.width) / width, paused)
    renderer.render(scene, camera)
    if (!host.classList.contains('live')) {
      host.classList.add('live')
      host.setAttribute('role', 'button')
      host.setAttribute('aria-label', 'Grow flowers in the hills')
      host.tabIndex = 0
      hint.hidden = false
      role.disabled = false
      showMotionControl()
    }
    if (!paused) queue()
  }
  const position = (e: PointerEvent | MouseEvent) =>
    new T.Vector2(e.offsetX / scale - w / 2, h - e.offsetY / scale)
  let down: T.Vector2 | undefined,
    dragged = false
  const plantedAt = new T.Vector2()
  function move(e: PointerEvent) {
    if (!e.isPrimary) return
    const p = position(e)
    const delta = p.distanceTo(point)
    if (!paused && inside && delta > 0.015) {
      bend = Math.tanh((p.x - point.x) * 3)
      weather.stroke[cursor++ % 8].set(point.x, point.y, 1, bend)
      dust.trail(p, delta)
    }
    inside = true
    point.copy(p)
    hand.x = p.x
    hand.y = p.y
    canvas.style.cursor = field.at(p) ? 'crosshair' : 'default'
    if (down && delta > 0) {
      if (
        !dragged &&
        absHorizontal(p, down) > 12 &&
        absHorizontal(p, down) > Math.abs(p.y - down.y) * scale * 1.31
      ) {
        dragged = true
        plant(down)
      }
      if (dragged && field.at(p) && plantedAt.distanceTo(p) * scale > max(38, width * 0.064)) {
        plant(p)
        plantedAt.copy(p)
      }
    }
  }
  function absHorizontal(p: T.Vector2, q: T.Vector2) {
    return Math.abs(p.x - q.x) * scale
  }
  canvas.onpointermove = move
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return
    const p = position(e)
    const bird = birds.find(
      (b) => b.body.visible && Math.hypot(b.body.position.x - p.x, b.body.position.y - p.y) < 0.26,
    )
    if (bird && !paused) {
      bird.shoo(t)
      dust.scatter(p, 6)
      return
    }
    if (!field.at(p)) {
      if (!paused) dust.scatter(p, 6)
      return
    }
    down = p
    dragged = false
    plantedAt.copy(p)
    canvas.setPointerCapture(e.pointerId)
  }
  function leave() {
    inside = false
    down = undefined
    dragged = false
  }
  canvas.onpointercancel = leave
  canvas.onpointerleave = () => {
    if (!down) leave()
  }
  canvas.onpointerup = (e) => {
    if (!e.isPrimary) return
    if (down && !dragged && position(e).distanceTo(down) * scale < 12) plant(down)
    down = undefined
    if (e.pointerType === 'touch') leave()
  }
  hint.onclick = () => {
    const u = cueAt()
    plant(new T.Vector2((u - 0.5) * w, field.sky(u) * h + 0.021))
  }
  const byKey = () => {
    const u = 0.07 + Math.random() * 0.86
    plant(new T.Vector2((u - 0.5) * w, field.sky(u) * h * 0.81))
  }
  host.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (!e.repeat) byKey()
    }
  }
  host.onclick = (e) => {
    if (!e.detail && e.target === host) byKey()
  }
  role.onclick = (e) => {
    const r = role.getBoundingClientRect(),
      box = host.getBoundingClientRect()
    const x = (e.detail ? e.clientX : r.right - 12) - box.left
    const y = (e.detail ? e.clientY : r.top + r.height * 0.5) - box.top
    scatter(new T.Vector2(x / scale - w / 2, h - y / scale), 2 + Math.floor(3 * Math.random()))
    role.classList.add('sending')
    clearTimeout(cooldown)
    cooldown = window.setTimeout(() => role.classList.remove('sending'), 370)
  }
  function settle() {
    clearTimeout(cooldown)
    role.classList.remove('sending')
    for (const f of flights) f.root.age = 1
    flights.length = 0
    last = 0
    leave()
  }
  onPause(() => {
    settle()
    queue()
  })
  new ResizeObserver(() => {
    if (width !== host.clientWidth || height !== host.clientHeight) resize()
  }).observe(host)
  new IntersectionObserver(
    ([entry]) => {
      alive = entry.isIntersecting
      if (alive) queue()
      else settle()
    },
    { rootMargin: '-56px 0px 0px 0px' },
  ).observe(host)
  document.addEventListener('visibilitychange', () => {
    settle()
    queue()
  })
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    lost = true
    host.classList.remove('live')
    host.tabIndex = -1
    role.disabled = true
    hint.hidden = true
  })
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false
    resize()
  })
  resize()
  view.point = (x: number, y: number) => {
    const rect = canvas.getBoundingClientRect()
    const u = Math.max(0.03, Math.min(0.97, (x - rect.left) / width))
    return {
      x: u,
      depth: Math.max(0, Math.min(0.9, 1 - (1 - (y - rect.top) / height) / field.sky(u))),
    }
  }
  view.refresh = (previous: any) => {
    if (
      JSON.stringify(previous.landscape) !== JSON.stringify(view.doc.landscape) ||
      JSON.stringify(previous.flowers) !== JSON.stringify(view.doc.flowers)
    ) {
      field.tune()
      if (previous.landscape?.density !== view.doc.landscape?.density) buffer()
    }
    cast?.refresh()
    queue()
  }
  void meet(
    scene,
    () => ({
      tall,
      width,
      height,
      w,
      h,
      scale,
      sky: field.sky,
      nearCrest: field.nearCrest,
      farCrest: field.farCrest,
      roots: field.roots,
      impact(x: number, y: number, strength: number, direction: number) {
        weather.stroke[cursor++ % 8].set(x, y, strength, direction * 0.51)
        weather.trail.value = true
        field.impact(x, y, strength)
      },
      birds,
      visitors,
    }),
    queue,
  )
    .then((group) => {
      cast = group
      host.dispatchEvent(new Event('castready'))
      queue()
    })
    .catch(() => host.classList.add('no-cast'))
}
