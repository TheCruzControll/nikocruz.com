import * as T from 'three'
import { frameBudget } from './frames'
import type { Weather } from './field'
import { nursery, ridge, verge } from './border'
import { butterfly } from './butterfly'
import { pollen } from './pollen'
import { changes, plantBorder, meadowAccess, seeds, limits, type Seed } from './garden'
import { generator } from './layout'
import { onPause, covered, paused, reduceMotion, showMotionControl } from './motion'

const { clamp, damp, smoothstep } = T.MathUtils
const { sin, cos, abs, min, max } = Math
// Separate context creation, flowers, ground cover and shader setup so the
// browser can paint the sticky navigation and scroll between these tasks.
function nextFrame() {
  return new Promise<number>((resolve) => requestAnimationFrame(resolve))
}
export async function mount(host: HTMLElement) {
  const canvas = host.querySelector('canvas')!
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, 0, 0.01, 12)
  camera.position.z = 4
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  const weather: Weather = {
    time: { value: 0 },
    trail: { value: false },
    contact: new T.Vector4(),
    stroke: Array.from({ length: 8 }, () => new T.Vector4()),
  }
  await nextFrame()
  const batch = nursery(weather, scene)
  const { sprig } = batch
  const budget = frameBudget()
  const target = new T.Vector3(),
    bloom = new T.Vector2()
  type Flower = ReturnType<typeof sprig>
  const plants: Flower[] = [],
    planted = new Map<number, Flower>()
  const dust = pollen(scene),
    b = butterfly(),
    amber = butterfly(0xf87610)
  scene.add(b.body, amber.body)
  let grass: ReturnType<typeof verge> | undefined
  let w = 0,
    h = 0,
    scale = 1,
    frame = 0,
    last = 0,
    active = false,
    lost = false,
    first = true,
    t = 0,
    age = 0,
    focus = -1,
    release = -5
  let prevWidth = 0,
    prevHeight = 0
  const hand = weather.contact
  let inside = false,
    next = 0,
    slant = 0
  // On the first visit the sulphur butterfly brushes the meadow once.
  // It uses the visitor's stroke buffer, without adding a planted flower
  // or taking ownership of a held pointer.
  let inView = false,
    meadowVisible = false,
    crossing = -0.65,
    wingX = Infinity
  const tip = new T.Vector2()
  function pollinate(dt: number) {
    if (!paused && inView && crossing < 2.8) crossing += dt
    const restX = 0.335 * w + 0.31 * sin(t * 1.43)
    const restY = ridge(0.835, h) + 1.16 + 0.16 * sin(3 * t) + 0.09 * cos(5.2 * t)
    const glide = smoothstep(crossing, 0, 1.66) - smoothstep(crossing, 1.66, 2.8)
    const brush = smoothstep(crossing, 0.08, 0.63) - smoothstep(crossing, 1.42, 2.21)
    const x = restX - glide * (restX + min(0.176 * w, 1.6))
    const edge = ridge(x / w + 0.5, h)
    const skim = edge + 0.124 + 0.082 * cos(crossing * 12)
    const y = restY + (skim - restY) * brush
    amber.body.position.set(x, y, 0.81)
    amber.body.rotation.z = -0.59 + 0.41 * sin(2.5 * t) + 1.32 * brush
    amber.body.scale.setScalar(0.73)
    amber.flap(0.7 + 0.48 * sin(t * 26))
    if (!paused && brush > 0.75 && !inside && abs(wingX - x) > 0.085) {
      weather.stroke[next++ % 8].set(x, edge, brush * 0.94, -0.84)
      dust.trail(tip.set(x, y), abs(wingX - x))
      wingX = x
    }
    return brush
  }
  const clampY = (u: number, y: number) => {
    const side = smoothstep(abs(u - 0.5), w < 6 ? 0.26 : 0.16, w < 6 ? 0.42 : 0.31)
    return min(
      y,
      h *
        (0.421 +
          0.059 * smoothstep(h, 5.5, 8.8) +
          0.07 * smoothstep(h, 7.3, 9.3) +
          side * (w < 6 ? 0.105 : 0.241)),
    )
  }
  function place(seed: Seed, delay: number, animate = true) {
    const fromName = seed.source === 'name'
    const rnd = generator(seed.id * 8107)
    let x = clamp(seed.x, 0.06, 0.94)
    // Find the nearest open patch in two dimensions. Keep the new shoot
    // close to the brush even when several strokes have crossed this spot.
    const radius = (fromName ? 0.083 : 0.067) + rnd() * (fromName ? 0.063 : 0.054)
    const rise = (fromName ? 0.085 : -0.065) + rnd() * (fromName ? 0.445 : 0.395)
    // Vary the length of each new stem, even through a horizontal sweep.
    // Keep the same variation through resize and orientation changes.
    const tipOffset = 0.078 + (rnd() - 0.5) * min(0.33, 28 / scale)
    // Keep a brush stroke near the fingertip, including below the skyline.
    // Save normalized height so a flower survives a phone rotation.
    const level = (at: number) => {
      const top = ridge(at, h) + rise
      return seed.height === undefined
        ? top
        : clamp(seed.height * h + tipOffset, h * 0.195, Math.max(h * 0.21, top))
    }
    let y = clampY(x, level(x))
    const center = x
    const direction = rnd() > 0.5 ? 1 : -1
    let best = -Infinity
    // Start at the gesture, then search progressively wider on both sides.
    // Prefer a little air with the existing daisies as well as other visitors.
    const clearance = (flower: Flower, u: number, top: number) => {
      const dx = (u - 0.5) * w - flower.x
      const dy = top - flower.y
      return (dx * dx + dy * dy) / (radius + flower.radius) ** 2
    }
    for (let j = 0; j < 37; j++) {
      const offset = Math.ceil(j / 2) * (j % 2 ? -1 : 1) * direction * 0.147
      const at = center + offset / w
      if (at < 0.043 || at > 0.957) continue
      const top = j === 0 ? y : clampY(at, level(at) + (rnd() - 0.46) * 0.53)
      let score = 2.25
      for (const other of planted.values()) score = min(score, clearance(other, at, top))
      for (const native of plants) {
        if (!native.head) continue
        score = min(score, clearance(native, at, top) + (native.radius < 0.12 ? 0.79 : 0.15))
      }
      score -= Math.abs(offset) * 0.45
      if (score > best) {
        best = score
        x = at
        y = top
      }
      if (best >= 1.72) break
    }
    const f = sprig(
      2 + seed.index,
      (x - 0.5) * w,
      y,
      (seed.height === undefined ? 0.36 : 0.42) + rnd() * 0.052,
      1.04 + rnd() * 0.41,
      radius,
      (rnd() - 0.5) * 0.53,
      rnd() * 6.28,
    )
    if (f.head) f.head.rotation.x *= 0.58 + 0.4 * rnd()
    // Keep arrivals below zero until the grass, rather than just the
    // heading, enters the viewport. Direct input never waits for this.
    f.age = animate && !paused ? (fromName ? -0.47 - delay : 0) : 1
    f.root.visible = f.age >= 0
    planted.set(seed.id, f)
  }
  function sync() {
    for (const id of planted.keys())
      if (!seeds.some((s) => s.id === id)) {
        planted.delete(id)
      }
    let step = 0
    for (const seed of seeds) if (!planted.has(seed.id)) place(seed, 0.071 * step++, !seed.instant)
  }
  // A short falling arc repeats the seed shape from the subtitle. All ten
  // trails fit in the existing pollen buffer, without another draw call.
  function arrive(f: Flower) {
    const fall = 1 + f.age / 0.47
    if (fall < 0) return
    const drift = 0.45 * cos(f.phase)
    const landing = f.y - 0.28
    const height = min(1.24, max(0.52, 0.58 * h - landing))
    for (let i = 0; i < 6; i++) {
      const u = fall - i * 0.043
      if (u < 0) break
      const x = f.x + drift * (1 - u) + 0.08 * sin(u * 4 - 4)
      dust.grain(
        x,
        landing + (1 - u * u) * height,
        i,
        f.phase + u * 4,
        true,
        0.94 * smoothstep(u, 0, 0.18),
      )
    }
  }
  function buffer() {
    const d = budget.ratio(prevWidth, prevHeight, 2400000)
    renderer.setSize(Math.round(d * prevWidth), Math.round(d * prevHeight), false)
    if (grass)
      grass.geometry.instanceCount = budget.blades(grass.geometry.getAttribute('root').count)
  }
  function resize() {
    const width = host.clientWidth,
      height = host.clientHeight
    if (!width || !height || (prevWidth === width && prevHeight === height)) return
    prevWidth = width
    prevHeight = height
    scale = min(height / 5, width / 4.7)
    w = width / scale
    h = height / scale
    camera.left = -w / 2
    camera.right = w / 2
    camera.top = h
    camera.updateProjectionMatrix()
    if (grass) {
      grass.removeFromParent()
      grass.geometry.dispose()
      grass.material.dispose()
    }
    grass = verge(w, h, weather)
    scene.add(grass)
    buffer()
    plants.length = 0
    planted.clear()
    const rand = generator(1120)
    const add = (type: number, u: number, y: number, r: number, z: number, tilt: number) => {
      const f = sprig(
        type,
        (u - 0.5) * w,
        clampY(u, y),
        z,
        (0.68 + rand() * 0.41 + y * 0.26) * (type < 0 ? 0.87 : 1),
        r,
        tilt,
        rand() * 6.28,
      )
      plants.push(f)
    }
    // Long poppies lean into the clearing. Their white neighbours grow in drifts.
    for (const [u, rise, r, lean] of [
      [0.042, 0.61, 0.16, 0.23],
      [0.119, 0.871, 0.235, -0.15],
      [0.168, 0.52, 0.108, 0.03],
      [0.264, 0.1, 0.112, 0.32],
      [0.673, 0.19, 0.121, -0.18],
      [0.813, 0.521, 0.185, 0.32],
      [0.917, 0.954, 0.24, 0.15],
      [0.972, 0.245, 0.112, -0.13],
    ]) {
      const crest = rise * (1 - 0.44 * smoothstep(h, 5.55, 8.65))
      add(0, u, ridge(u, h) + crest, r, 0.047, lean)
    }
    const clusters = Math.round(w * 1.76)
    for (let i = 0; i < clusters; i++) {
      const u = (i + rand()) / clusters
      const y = ridge(u, h) + rand() * 0.52 - 0.25
      const orange = rand() < 0.29
      for (let j = 0; j < 3 + rand() * 2; j++) {
        const v = u + ((rand() - 0.5) * 0.65) / w
        add(
          orange ? 0 : 1,
          v,
          y + 0.47 * (rand() - 0.5),
          0.044 + 0.068 * rand(),
          -0.135 + rand() * 0.445,
          (rand() - 0.5) * 0.88,
        )
      }
    }
    for (let i = 0; i < w * 2.19; i++) {
      const u = rand(),
        rise = rand() * (0.22 + abs(u - 0.5) * 1.57)
      for (let j = 0; j < 2 + rand() * 2; j++)
        add(
          -1,
          u + ((rand() - 0.5) * 0.43) / w,
          ridge(u, h) + rise + 0.51 * rand() - 0.145,
          0,
          -0.29,
          (rand() - 0.5) * 0.96,
        )
    }
    if (w < 6) {
      // A few open daisies and short California poppies nearer the viewer.
      // Shifting the depth through each group lets real blades cross the stems.
      for (const [u, down, radius] of [
        [0.068, 0.141, 0.146],
        [0.255, 0.095, 0.099],
        [0.625, 0.074, 0.09],
        [0.848, 0.142, 0.164],
      ]) {
        const y = Math.max(0.211 * h, ridge(u, h) - h * down)
        const z = 0.08 + 0.11 * rand()
        add(radius > 0.14 ? 0 : 1, u, y, radius, z, 0.32 * (rand() - 0.5))
        for (let j = 0; j < 4; j++) {
          const offset = (rand() - 0.5) * 0.23
          add(
            1,
            u + offset,
            y - 0.17 + 0.33 * Math.sin(j * 4.2 + u) + offset * 2,
            0.038 + 0.041 * rand(),
            z + 0.044,
            0.54 * (rand() - 0.5),
          )
        }
      }
    }
    batch.prepare(plants.length + limits.name + limits.border)
    if (!first) for (const seed of seeds) place(seed, 0, false)
    queue()
  }
  function queue() {
    if (active && !lost && !frame && !covered && !document.hidden) frame = requestAnimationFrame(draw)
  }
  function draw(now: number) {
    frame = 0
    if (!active || lost || covered || document.hidden) return
    const interval = last ? now - last : 0
    if (budget.sample(interval, !paused)) buffer()
    const dt = interval <= 0 || interval > 150 ? 1 / 60 : clamp(interval * 0.001, 0.001, 0.064)
    last = now
    age += dt
    if (!paused) t += dt
    weather.time.value = t
    const force = inside && !reduceMotion ? 1 : 0
    hand.z = damp(hand.z, force, force ? 32 : 8, dt)
    hand.w = damp(hand.w, slant, 21, dt)
    slant *= Math.exp(-dt * 9)
    if (abs(force - hand.z) < 0.002) hand.z = force
    let busy = abs(force - hand.z) + abs(hand.w) > 0.003
    weather.trail.value = false
    const skim = pollinate(dt)
    const decay = Math.exp(-dt * 4.98)
    for (const trail of weather.stroke) {
      trail.z *= decay
      if (reduceMotion || trail.z < 0.01) trail.z = 0
      else {
        busy = true
        weather.trail.value = true
      }
    }
    const current = planted.get(focus)
    let aim = plants[1]
    batch.start()
    function update(f: Flower) {
      if (f.age < 1) {
        if (f.age < 0 && !meadowVisible && !paused) return
        const before = f.age
        f.age = paused ? 1 : min(1, f.age + dt / 0.73)
        busy = true
        if (f.age < 0) return arrive(f)
        f.root.visible = true
        if (!paused && before < 0.49 && f.age >= 0.49) dust.scatter(bloom.set(f.x, f.y), 15)
      }
      const lift = 1 - (1 - f.age) ** 3
      const dx = f.x - hand.x,
        dy = f.y - hand.y
      const near = (1 - smoothstep(dx * dx + dy * dy, 0.018, 0.41)) * hand.z
      let angle = near * (clamp(dx * 1.7, -0.48, 0.48) + hand.w * 0.48)
      if (skim && !inside && !paused) {
        const x = f.x - amber.body.position.x,
          y = f.y - amber.body.position.y
        angle -= 0.23 * skim * (1 - smoothstep(x * x + y * y, 0.014, 0.25))
      }
      f.angle = reduceMotion ? 0 : damp(f.angle, angle, near ? 15 : 6, dt)
      if (abs(f.angle - angle) > 0.002) busy = true
      const air = 0.048 * sin(1.43 * t + 2.34 * f.x + f.y) + 0.018 * sin(2.94 * t + f.phase)
      f.root.rotation.z = f.lean + air - f.angle
      const length = lift * f.length
      f.stalk.scale.set(min(1, lift) * min(f.length, 1.32), length, 1)
      if (f.head) {
        f.head.position.set(0.001, length, 0.01)
        f.head.scale.setScalar(
          f.radius *
            (smoothstep(f.age, 0.18, 0.73) + 0.16 * sin(3.14 * smoothstep(f.age, 0.53, 1))),
        )
        f.head.rotation.z = f.phase + 0.11 * sin(2 * t + f.x) + 0.4 * f.angle
      }
      batch.submit(f)
    }
    plants.forEach(update)
    planted.forEach(update)
    batch.finish()
    if (current && current.age > 0.56) aim = current
    target.setFromMatrixPosition(aim.head!.matrixWorld)
    const start = age - release
    const fly = paused ? 0 : smoothstep(start, 0.06, 0.52) * (1 - smoothstep(start, 0.6, 1.27))
    const lap = 0.5 - 0.5 * cos(t * 0.65)
    const air = smoothstep(lap, 0.1, 0.45)
    const bx = target.x + air * w * 0.167 * sin(t * 0.82) + 0.26 * fly
    const by = target.y + aim.radius + 0.033 + air * (0.39 + 0.18 * sin(t * 4.75)) + 0.5 * fly
    b.body.position.set(
      first || paused ? bx : damp(b.body.position.x, bx, 5.8, dt),
      first || paused ? by : damp(b.body.position.y, by, 6.4, dt),
      0.76,
    )
    b.body.rotation.z = 0.44 + 0.56 * sin(t * 2.1)
    b.body.scale.setScalar(0.86)
    b.flap(0.56 + 0.24 * sin(t * 3) + 0.36 * air * sin(t * 28))
    if (dust.step(dt, (scale * canvas.width) / prevWidth, paused)) busy = true
    renderer.render(scene, camera)
    if (first || !canvas.hasAttribute('tabindex')) {
      first = false
      host.classList.add('live')
      meadowAccess(canvas, true)
      showMotionControl()
    }
    if (!paused || busy) queue()
  }
  function feedback() {
    const last = seeds.at(-1)!
    if (!last.instant) {
      focus = last.id
      release = age
    }
    host.dataset.flowers = String(seeds.length)
    if (active) {
      sync()
      queue()
    }
  }
  changes.addEventListener('plant', feedback)
  changes.addEventListener('copy', () => {
    if (paused) return
    release = age
    for (const x of [-0.28, 0.28]) dust.scatter(new T.Vector2(x * w, ridge(x + 0.5, h) + 0.4), 23)
    queue()
  })
  const origin = new T.Vector2(),
    prev = new T.Vector2()
  let down = false,
    drag = false,
    lastX = 0
  const projected = new T.Vector2()
  function point(e: PointerEvent) {
    return projected.set((e.offsetX - prevWidth / 2) / scale, (prevHeight - e.offsetY) / scale)
  }
  function touch(p: T.Vector2) {
    if (!reduceMotion && inside && p.distanceTo(prev) > 0.014) {
      slant = clamp((p.x - prev.x) * 5, -1, 1)
      weather.stroke[next++ % 8].set(prev.x, prev.y, 0.84, slant)
      dust.trail(p, prev.distanceTo(p))
    }
    if (reduceMotion) return
    hand.set(p.x, p.y, hand.z, hand.w)
    prev.copy(p)
    inside = true
    queue()
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || lost) return
    origin.copy(point(e))
    lastX = origin.x
    down = true
    drag = false
    canvas.setPointerCapture(e.pointerId)
    touch(origin)
  }
  canvas.onpointermove = (e) => {
    if (lost || !e.isPrimary) return
    const p = point(e)
    touch(p)
    if (!down) return
    const dx = abs(p.x - origin.x),
      dy = abs(p.y - origin.y)
    if (!drag) {
      if (max(dx, dy) * scale < 10) return
      if (e.pointerType === 'touch' && dy > dx) {
        down = false
        return
      }
      drag = true
      plantBorder(0.5 + origin.x / w, origin.y / h)
    }
    const spacing = max(0.32, w / 19)
    while (abs(p.x - lastX) >= spacing) {
      lastX += Math.sign(p.x - lastX) * spacing
      plantBorder(0.5 + lastX / w, p.y / h)
    }
  }
  function leave() {
    down = drag = inside = false
    queue()
  }
  canvas.onpointercancel = leave
  canvas.onlostpointercapture = () => {
    if (down) leave()
  }
  canvas.onpointerleave = () => {
    if (!down) leave()
  }
  canvas.onpointerup = (e) => {
    if (!e.isPrimary) return
    const p = point(e)
    if (down && !drag && p.distanceTo(origin) * scale < 10) plantBorder(0.5 + p.x / w, p.y / h)
    down = drag = false
    if (e.pointerType !== 'mouse') leave()
  }
  window.addEventListener('blur', leave)
  onPause(() => {
    if (paused) {
      leave()
      hand.set(0, 0, 0, 0)
      slant = 0
      for (const stroke of weather.stroke) stroke.z = 0
      for (const f of [...plants, ...planted.values()]) f.angle = 0
    }
    queue()
  })
  document.addEventListener('visibilitychange', () => {
    last = 0
    queue()
  })
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    lost = true
    host.classList.remove('live')
    meadowAccess(canvas, false)
    showMotionControl()
    leave()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false
    sync()
    queue()
  })
  await nextFrame()
  resize()
  if (grass && !lost) await renderer.compileAsync(scene, camera)
  let pending = 0
  new ResizeObserver(() => {
    clearTimeout(pending)
    pending = window.setTimeout(resize, 90)
  }).observe(host)
  new IntersectionObserver(
    ([entry]) => {
      inView = entry.intersectionRatio >= 0.42
      meadowVisible = entry.intersectionRatio >= 0.6
      const showing = entry.isIntersecting && entry.intersectionRatio >= 0.001
      if (showing === active) return
      last = 0
      active = showing
      if (active) {
        resize()
        sync()
        focus = seeds.at(-1)?.id ?? -1
        host.dataset.flowers = String(seeds.length)
        queue()
      } else leave()
    },
    { threshold: [0.001, 0.42, 0.6] },
  ).observe(host)
}
