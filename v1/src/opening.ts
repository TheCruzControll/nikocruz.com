import { frameBudget } from './frames'
import { landingSites } from './landing'
import type { heroControls } from './hero-controls'
import { reduceMotion, onMotionChange, paused, onPause, showMotionControl } from './motion'
import * as T from 'three'
import { meadow } from './planting'
import { publishPlanting, limits, palette, seeds } from './garden'
import { readLetters } from './letters'
import { field, type Weather } from './field'
import { flora } from './flora'
import { phrase, letterAt, type Layout } from './layout'
import { wildlife } from './flock'
import { pollen } from './pollen'
import { poppyStem } from './stem'
import { shadow } from './butterfly'

export async function mount(
  host: HTMLElement,
  controls: ReturnType<typeof heroControls>,
  mesh: Response,
) {
  const canvas = host.querySelector('canvas')!
  const { role, bud, hint } = controls
  const perch = new T.Vector2()
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 12)
  camera.position.z = 4
  const simple = innerWidth < 740 || navigator.hardwareConcurrency <= 4
  const budget = frameBudget()
  const cap = simple ? 1280000 : 3200000
  const weather: Weather = {
    time: { value: 0 },
    trail: { value: false },
    contact: new T.Vector4(0, 0, 0, 0),
    stroke: Array.from({ length: 8 }, () => new T.Vector4()),
  }
  const glyphs = await readLetters(mesh)
  let flower!: T.Mesh
  const letters: {
    pivot: T.Group
    blades: T.InstancedBufferGeometry
    rest: T.Object3D
    nextSite: ReturnType<typeof landingSites>
    displacement: T.Vector2
    velocity: T.Vector2
    compression: number
  }[] = []
  for (let i = 0; i < phrase.length; i++) {
    const { grass, heart, seeds } = field(glyphs[i], weather, i, simple)
    const pivot = new T.Group(),
      surface = new T.Group()
    pivot.name = phrase[i]
    pivot.scale.y = 1.115
    surface.position.y = -0.51
    const buds = flora(i, seeds, weather)
    surface.add(heart, grass, buds)
    if (i === 1) {
      flower = flora(1, seeds, weather, true)
      flower.scale.y = 1.115
      scene.add(flower)
    }
    pivot.add(surface)
    scene.add(pivot)
    letters.push({
      pivot,
      blades: grass.geometry,
      nextSite: landingSites(i, seeds),
      rest: new T.Object3D(),
      displacement: new T.Vector2(),
      velocity: new T.Vector2(),
      compression: 0,
    })
    // Let the browser process input and paint the poster between groups.
    if (i % 2 === 1 && i < phrase.length - 1) await new Promise<void>((done) => setTimeout(done, 0))
  }
  const flock = wildlife(scene, simple),
    dust = pollen(scene),
    stem = poppyStem(scene),
    garden = meadow(weather, scene)
  const pivots = letters.map((l) => l.pivot)
  const contact = letters.map((_, i) => shadow(i === 1 ? 0.49 : 1))
  scene.add(...contact)
  // Include the pollen material before its first, brief appearance.
  await renderer.compileAsync(scene, camera)
  const DOT = letters.length
  const flowerRest = new T.Vector2(),
    flowerOffset = new T.Vector2(),
    flowerVelocity = new T.Vector2()
  let spin = 0,
    roll = 0,
    offer = true
  let inside = false,
    bend = 0,
    skyPress = false
  const contactTip = weather.contact
  function stepFlower(dt: number) {
    const focus = pressed === DOT,
      hoverDot = hover === DOT
    const grasp = focus && !paused ? 1 - T.MathUtils.smoothstep(pull.length(), 0, 0.32) : 0
    const x = reduceMotion || !focus ? 0 : pull.x,
      y = reduceMotion ? 0 : focus ? pull.y + 0.21 * grasp : hoverDot ? 0.115 : 0
    // A paused scene follows the hand directly, without a release animation.
    if (paused) {
      flowerOffset.set(x, y)
      flowerVelocity.set(0, 0)
      spin = 0
      if (reduceMotion) roll = 0
    }
    const n = Math.ceil(dt * 140)
    for (let i = 0; i < n; i++) {
      const h = dt / n,
        k = focus ? 370 : 165,
        drag = focus ? 30 : 16
      flowerVelocity.x += ((x - flowerOffset.x) * k - drag * flowerVelocity.x) * h
      flowerVelocity.y += ((y - flowerOffset.y) * k - drag * flowerVelocity.y) * h
      flowerOffset.addScaledVector(flowerVelocity, h)
    }
    spin *= Math.exp(-dt * 3.6)
    roll += spin * dt
    flower.position.set(flowerRest.x + flowerOffset.x, flowerRest.y + flowerOffset.y, 0.37)
    stem(pivots[1].position, flower.position, flowerOffset.length())
    flower.rotation.z = roll + 0.044 * Math.sin(age * 1.8) - flowerOffset.x * 0.88
    flower.rotation.y = 0.085 * Math.sin(age * 1.44) + flowerOffset.x * 0.7
    return (
      Math.abs(spin) > 0.005 ||
      flowerVelocity.lengthSq() > 1e-5 ||
      Math.abs(y - flowerOffset.y) + Math.abs(x - flowerOffset.x) > 0.0004
    )
  }
  let layout: Layout
  let frame = 0,
    last = 0,
    active = true,
    lost = false
  let pressed = -1,
    hover = -1,
    age = 0,
    next = 0
  const origin = new T.Vector2(),
    pull = new T.Vector2(),
    lastMove = new T.Vector2()
  let lastStamp = 0
  // A tap or release sends an impulse to nearby letters. Keeping a single
  // queue lets a new gesture interrupt the old one without stacking tweens.
  const wave = letters.map(() => ({ due: 0, force: 0 }))
  function ripple(center: number, strength: number, all = false) {
    if (paused) return
    const release = performance.now()
    wave.forEach((kick, i) => {
      const hop = Math.abs(i - center)
      kick.due = release + hop * (all ? 74 : 62)
      kick.force = all ? strength : strength * Math.exp(-0.53 * hop)
    })
    queue()
  }
  function dismiss() {
    hint.classList.add('spent')
  }
  const seed = new T.Vector3()
  const flowerCenter = new T.Vector3()
  function sow(index: number, site: T.Vector3, animate: boolean, grouped = false) {
    pivots[index].localToWorld(flowerCenter.copy(site))
    return garden.sow(
      pivots[index],
      site,
      0.5 + (flowerCenter.x * layout.scale) / layout.width,
      animate,
      grouped,
    )
  }
  function grow(index: number, position: T.Vector2) {
    letters[index].rest.worldToLocal(seed.set(position.x, position.y, 0.19))
    seed.y -= 0.51
    dismiss()
    const site = letters[index].nextSite(seed)
    const dye = sow(index, site, !paused)
    if (!paused) {
      burst.set(flowerCenter.x, flowerCenter.y)
      dust.scatter(burst, 12)
      flock.release(burst, dye.color)
    }
    offer = false
    queue()
  }
  function dot(animate = !paused) {
    offer = false
    dismiss()
    const { color } = sow(1, letters[1].nextSite(seed.set(0, 0.5, 0)), animate)
    if (animate) {
      flock.release(flowerRest, color)
      spin = 7
    }
    queue()
  }
  // Position is stored in the letter's local coordinates through the full flight.
  type Flight = {
    index: number
    origin: T.Vector2
    bloom: ReturnType<typeof sow>
    time: number
    duration: number
    curve: number
    rise: number
    twist: number
    lead: boolean
  }
  const flights: Flight[] = []
  function scatter(fraction: number, targets: number[], animate: boolean) {
    offer = false
    previewAt = -1
    guide = -1
    const origin = new T.Vector2(
      ((fraction - 0.5) * roleWidth) / layout.scale,
      (layout.centerY - roleY) / layout.scale,
    )
    const side = Math.random() < 0.5 ? -1 : 1
    if (animate) dust.scatter(origin, 9)
    for (const [order, i] of targets.entries()) {
      const bloom = sow(i, letters[i].nextSite(), animate, true)
      if (!animate) continue
      const lead = order === 0
      const flight: Flight = {
        index: i,
        origin,
        bloom,
        lead,
        time: lead ? 0 : -order * (0.023 + 0.032 * Math.random()),
        duration: (lead ? 0.28 : 0.38) + Math.random() * (lead ? 0.07 : 0.18),
        curve: side * (order % 2 ? -1 : 1) * (0.21 + 0.54 * Math.random()),
        rise: 0.33 + 0.79 * Math.random(),
        twist: Math.random() * Math.PI * 2,
      }
      if (lead) flock.follow(i, bloom.site)
      if (flights.length === 12) land(flights.shift()!, false)
      flights.push(flight)
    }
    publishPlanting(targets.map((i) => phrase[i]).join(''))
    queue()
  }
  const flightPoint = new T.Vector3()
  const burst = new T.Vector2()
  function destination({ index, bloom }: Flight) {
    return pivots[index].localToWorld(flightPoint.copy(bloom.site))
  }
  function land(flight: Flight, animate: boolean) {
    const { index, bloom } = flight
    if (!bloom.airborne) return
    bloom.airborne = false
    if (!animate) {
      bloom.age = 1
      bloom.plant.scale.setScalar(bloom.scale)
      return
    }
    const tip = destination(flight)
    burst.set(tip.x, tip.y)
    dust.scatter(burst, flight.lead ? 18 : 7)
    if (flight.lead) ripple(index, 3.3)
    else letters[index].velocity.y += 0.86
  }
  function finishFlights() {
    for (const flight of flights) land(flight, false)
    flights.length = 0
  }
  function relay(dt: number) {
    if (paused) finishFlights()
    for (let j = flights.length - 1; j >= 0; j--) {
      const f = flights[j]
      const progress = (f.time += dt) / f.duration
      if (progress < 0) continue
      if (progress >= 1 || !f.bloom.airborne) {
        flights.splice(j, 1)
        land(f, true)
        continue
      }
      const end = destination(f)
      // Sample the arc by time, so each trail has the same length at 60 or 120 Hz.
      for (let i = 0; i < 10; i++) {
        const u = progress - i * 0.017
        if (u < 0) break
        const arc = 4 * u * (1 - u)
        const x = T.MathUtils.lerp(f.origin.x, end.x, u) + arc * f.curve
        const y = T.MathUtils.lerp(f.origin.y, end.y, u) + arc * f.rise
        dust.grain(x, y, i, f.twist + u * 6, f.lead)
      }
    }
    return flights.length > 0
  }
  const strokes = weather.stroke
  function buffer() {
    const { width: w, height: h } = layout
    const d = budget.ratio(w, h, cap)
    renderer.setSize(w * d, h * d, false)
    for (const { blades } of letters)
      blades.instanceCount = budget.blades(blades.getAttribute('root').count)
  }
  // Moving across the title lifts the letter that would catch the first
  // seed. Use its existing spring, so a resting pointer stays steady.
  let roleWidth = 0,
    roleY = 0,
    aim = -1,
    cueOffered = false,
    previewAt = -1
  // Let the butterfly shake three seeds from the role once. The same
  // particle pool handles actual flights. Only a visitor can plant one.
  function invite() {
    if (!cueOffered) {
      if (pressed >= 0 || (age < 2.94 && !hint.classList.contains('spent'))) return
      cueOffered = true
      if (role.classList.contains('prompt') && aim < 0) previewAt = age + 0.23
    }
    if (previewAt < 0 || age < previewAt) return
    if (age > previewAt + 0.8 || !role.classList.contains('prompt') || pressed >= 0) {
      previewAt = -1
      return
    }
    for (let j = 0; j < 3; j++) {
      const t = (age - previewAt - j * 0.08) / 0.61
      if (t < 0 || t > 1) continue
      const x = perch.x - 0.14 + (j - 1.55) * 0.55 * t
      const y = perch.y + (0.57 + j * 0.1) * t * (2 - t)
      dust.grain(x, y, 0, j * 0.57 + t * 4, true, 0.72 * Math.sin(t * Math.PI))
    }
  }
  // Trace a path to the lifted letter without reserving a flower there.
  // The same particles get recycled on click. A steady hand holds the arc.
  let guide = -1,
    guideX = 0,
    guideY = 0,
    guideStart = 0
  const targetTip = new T.Vector2()
  function showAim(dt: number) {
    const target = pivots[guide].position
    const k = 1 - Math.exp(-dt * 24)
    targetTip.x += (target.x - targetTip.x) * k
    targetTip.y += (target.y - 0.48 - targetTip.y) * k
    const span = targetTip.x - guideX
    const rise = targetTip.y - guideY
    const distance = Math.hypot(span, rise)
    const count = T.MathUtils.clamp(Math.ceil(distance * 5.8), 5, 15)
    const travel = T.MathUtils.smoothstep(age - guideStart, 0, 0.19)
    const bow = Math.min(0.36, distance * 0.165) * Math.tanh(span * 2.8)
    for (let j = 0; j < count; j++) {
      const u = (j + 0.48 + 0.13 * Math.sin(j * 9.8)) / count
      const f = 4 * u * (1 - u)
      const weight = T.MathUtils.smoothstep(travel, u - 0.25, u)
      if (!weight) break
      dust.grain(
        guideX + span * u - bow * f,
        guideY + rise * u + f * 0.18,
        j % 3,
        Math.atan2(rise, span) - 0.44 + (j % 2) * 0.94,
        true,
        weight * (0.26 + 0.23 * f),
      )
    }
  }
  function aimAt(e: PointerEvent) {
    if (!e.isPrimary || !roleWidth || paused || lost) return
    aim = Math.max(
      0,
      Math.min(phrase.length - 1, Math.floor((e.offsetX * phrase.length) / roleWidth)),
    )
    if (guide < 0) {
      guideStart = age
      targetTip.set(pivots[aim].position.x, pivots[aim].position.y - 0.48)
    }
    guide = aim
    previewAt = -1
    guideX = (Math.max(0, Math.min(e.offsetX, roleWidth)) - 0.5 * roleWidth) / layout.scale
    guideY = (layout.centerY - roleY + roleHeight * 0.47) / layout.scale
  }
  function releaseAim() {
    aim = -1
    guide = -1
  }
  role.addEventListener('pointerenter', aimAt)
  role.addEventListener('pointermove', aimAt)
  role.addEventListener('pointerleave', releaseAim)
  role.addEventListener('pointercancel', releaseAim)
  role.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') releaseAim()
  })
  let roleHeight = 0
  function updatePerch() {
    if (!layout) return
    const box = role.getBoundingClientRect()
    roleWidth = box.width
    roleHeight = box.height
    releaseAim()
    roleY = box.top + box.height * 0.5 - host.getBoundingClientRect().top
    perch.set(
      (box.width * 0.5 - box.height * 0.145) / layout.scale,
      (layout.centerY - roleY + box.height * 0.175) / layout.scale + 0.084,
    )
  }
  new ResizeObserver(updatePerch).observe(role)
  function resize() {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    const measured = controls.arrange()
    layout = measured.layout
    const { scale, centerY } = layout
    updatePerch()
    camera.left = (-w * 0.5) / scale
    camera.right = -camera.left
    camera.top = centerY / scale
    camera.bottom = (centerY - h) / scale
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    layout.positions.forEach(({ x, y, angle }, i) => {
      if (!last) pivots[i].position.set(x, y, i * 0.009)
      const target = letters[i].rest
      target.position.set(x, y, i * 0.009)
      target.scale.y = 1.115
      target.rotation.set(-0.035, 0.035 * Math.cos(i * 4), angle)
      target.translateY(-0.51 * 1.115)
      target.updateMatrixWorld()
    })
    flowerRest.copy(measured.poppy)
    if (!last) flower.position.set(flowerRest.x, flowerRest.y, 0.37)
    inside = false
    hover = -1
    contactTip.z = 0
    buffer()
    strokes.forEach((s) => (s.z = 0))
    queue()
  }
  function queue() {
    if (!frame && active && !lost && !document.hidden) frame = requestAnimationFrame(draw)
  }
  function draw(now: number) {
    frame = 0
    if (!active || lost || document.hidden) return
    const breeze = !paused && !reduceMotion
    const interval = last ? now - last : 0
    if (budget.sample(interval, breeze)) buffer()
    const dt = interval <= 0 || interval > 150 ? 1 / 60 : Math.min(0.065, interval / 1000)
    last = now
    const { time } = weather
    if (breeze) age += dt
    time.value = age
    if (breeze && (!cueOffered || previewAt >= 0)) invite()
    let unsettled = false
    const pressure = inside && !reduceMotion && hover !== DOT ? (pressed >= 0 ? 1.24 : 0.89) : 0
    if (!breeze) {
      contactTip.z = pressure
      contactTip.w = bend = 0
    }
    contactTip.z = T.MathUtils.damp(contactTip.z, pressure, pressure ? 24 : 7.5, dt)
    if (Math.abs(contactTip.z - pressure) < 0.002) contactTip.z = pressure
    else unsettled = true
    contactTip.w = T.MathUtils.damp(contactTip.w, bend, 19, dt)
    bend *= Math.exp(-dt * 8)
    if (Math.abs(contactTip.w) > 0.001 && contactTip.z > 0) unsettled = true
    else contactTip.w = 0
    weather.trail.value = false
    const decay = Math.exp(-dt * 4.8)
    for (const mark of strokes) {
      mark.z *= decay
      if (mark.z < 0.007 || !breeze) mark.z = 0
      else {
        unsettled = true
        weather.trail.value = true
      }
    }
    // A tug stretches the tuft near the pointer but the roots resist.
    // Share sideways pressure with the rest of the row. Vertical pulls
    // have more clearance on desktop than between the two mobile rows.
    const pulling = pressed >= 0 && pressed !== DOT
    const side = pulling ? 0.12 * Math.tanh(pull.x / 0.12) : 0
    const reach = layout.stacked ? 0.128 : 0.235
    const vertical = pulling ? reach * Math.tanh(pull.y / reach) : 0
    for (let i = 0; i < letters.length; i++) {
      const { pivot, displacement: p, velocity: v } = letters[i]
      const resting = layout.positions[i]
      const kick = wave[i]
      if (!breeze) kick.force = 0
      if (kick.force !== 0) {
        if (now >= kick.due) {
          v.y += kick.force
          if (i === 1 && kick.force > 2.2 && pressed !== DOT) spin += kick.force * 0.92
          kick.force = 0
        } else unsettled = true
      }
      // Simulate each tufted letter as a spring in units of letter height.
      const sameRow = !layout.stacked || pressed < 4 === i < 4
      const distance = Math.abs(pressed - i)
      const tx = side && sameRow ? side * Math.exp(-distance * 0.57) : 0
      const lift = i === aim && breeze ? 0.093 : i === hover ? 0.066 : 0
      // Give a planted finger some resistance. Ease off the compression
      // as the letter is stretched away from the ground.
      const weight =
        i === pressed && breeze ? 1 - T.MathUtils.smoothstep(pull.length(), 0.02, 0.22) : 0
      const ty =
        (vertical && sameRow ? vertical * Math.exp(-distance * 1.25) : 0) +
        (pressed < 0 ? lift : 0) -
        0.045 * weight
      if (!breeze) {
        p.set(tx, ty)
        v.set(0, 0)
      } else {
        const steps = Math.ceil(dt * 140),
          h = dt / steps
        for (let t = 0; t < steps; t++) {
          const k = i === pressed ? 350 : 135
          const drag = i === pressed ? 27 : i === hover ? 23 : 15
          v.x += (k * (tx - p.x) - drag * v.x) * h
          v.y += (k * (ty - p.y) - drag * v.y) * h
          p.addScaledVector(v, h)
        }
        if (v.lengthSq() > 0.00001 || Math.abs(tx - p.x) + Math.abs(ty - p.y) > 0.00035)
          unsettled = true
        else {
          p.set(tx, ty)
          v.set(0, 0)
        }
      }
      const pool = contact[i]
      pool.visible = !layout.stacked || i >= 4
      pool.position.set(resting.x + p.x * 0.66 + 0.075, layout.stacked ? -1.445 : -0.81, -0.74)
      pool.scale.setScalar(Math.max(0.52, 1 - p.y * 0.64))
      pivot.position.set(resting.x + p.x, resting.y + p.y, (i === pressed ? 0.31 : 0) + i * 0.009)
      // Slight squash on landing. The footprint stays fixed in the layout.
      const seat = letters[i].compression
      if (weight !== seat) {
        const next = T.MathUtils.damp(seat, weight, 28, dt)
        letters[i].compression = !breeze || Math.abs(weight - next) < 0.001 ? weight : next
      }
      const squash = T.MathUtils.clamp(
        p.y * 0.19 + v.y * 0.032 - letters[i].compression * 0.067,
        -0.1,
        0.115,
      )
      pivot.scale.set(1 - squash * 0.56, 1.115 * (1 + squash), 1 - squash * 0.38)
      pivot.rotation.set(
        -0.035 + p.y * 0.33,
        0.035 * Math.cos(i * 4) + p.x * 0.45,
        resting.angle - p.x * 0.31 + v.y * 0.019,
      )
    }
    if (relay(dt)) unsettled = true
    if (breeze && guide >= 0) showAim(dt)
    if (stepFlower(dt)) unsettled = true
    if (garden.step(breeze ? dt : 1)) unsettled = true
    flock.step(
      layout,
      pivots,
      breeze ? dt : 0,
      inside ? lastMove : null,
      breeze,
      offer ? flower.position : null,
      perch,
    )
    if (dust.step(dt, (layout.scale * canvas.width) / layout.width, paused)) unsettled = true
    renderer.render(scene, camera)
    if (!host.classList.contains('live')) {
      host.classList.add('live')
      showMotionControl()
    }
    if (breeze || unsettled) queue()
  }
  const projected = new T.Vector2()
  function point(e: PointerEvent) {
    // Start from the actual press on the HTML poppy. Subsequent movement
    // is captured by the canvas, including drags far outside the target.
    if (e.target === bud) {
      const rect = host.getBoundingClientRect()
      return projected.set(
        (e.clientX - rect.left - layout.width * 0.5) / layout.scale,
        (layout.centerY + rect.top - e.clientY) / layout.scale,
      )
    }
    return projected.set(
      (e.offsetX - layout.width * 0.5) / layout.scale,
      (layout.centerY - e.offsetY) / layout.scale,
    )
  }
  function pick(p: T.Vector2) {
    const tipSize = Math.max(0.246, Math.min(0.29, 18 / layout.scale))
    const petal = Math.hypot(p.x - flower.position.x, p.y - flower.position.y)
    if (petal < tipSize || p.distanceTo(flowerRest) < tipSize + (hover === DOT ? 0.045 : 0))
      return DOT
    return letterAt(layout, p.x, p.y)
  }
  function move(e: PointerEvent) {
    if (!layout || lost || !e.isPrimary || reduceMotion) return
    const p = point(e)
    const distance = p.distanceTo(lastMove)
    const duration = Math.max(6, e.timeStamp - lastStamp)
    if (pressed < 0) {
      const base = e.target === bud ? DOT : pick(p)
      const animal = base < 0 && flock.hit(p)
      const which = animal ? -1 : base
      if (which === DOT && hover !== DOT) {
        spin = 2.32
        offer = false
      }
      hover = which
      canvas.style.cursor = hover >= 0 ? 'grab' : animal ? 'pointer' : 'default'
    } else {
      pull
        .copy(p)
        .sub(origin)
        .clampLength(0, pressed === DOT ? 0.72 : 0.43)
      canvas.style.cursor = 'grabbing'
    }
    if (
      inside &&
      distance > 0.0001 &&
      duration < 180 &&
      Math.abs(p.y) < (layout.stacked ? 1.98 : 1.19)
    )
      dust.trail(p, distance)
    if (inside && duration < 120 && distance > 0.0001) {
      bend = T.MathUtils.clamp(((p.x - lastMove.x) * 56) / duration, -0.84, 0.84)
      const prev = strokes[(next + strokes.length - 1) % strokes.length]
      if (hover !== DOT && (prev.z === 0 || Math.hypot(prev.x - p.x, prev.y - p.y) > 0.098)) {
        strokes[next].set(
          lastMove.x,
          lastMove.y,
          0.64 + Math.min(0.39, (distance * 7) / duration),
          bend,
        )
        next = (next + 1) % strokes.length
      }
    } else if (!inside || duration >= 120) bend = 0
    contactTip.x = p.x
    contactTip.y = p.y
    inside = true
    lastMove.copy(p)
    lastStamp = e.timeStamp
    queue()
  }
  canvas.onpointermove = bud.onpointermove = move
  canvas.onpointerdown = bud.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || lost || !layout) return
    skyPress = false
    offer = false
    if (reduceMotion) {
      origin.copy(point(e))
      pressed = e.target === bud ? DOT : pick(origin)
      if (pressed === DOT) canvas.setPointerCapture(e.pointerId)
      return
    }
    move(e)
    if (hover !== DOT && flock.touch(lastMove)) {
      dust.scatter(lastMove, 8)
      if (hover < 0) return
    }
    if (hover < 0) {
      origin.copy(lastMove)
      skyPress = true
      dust.scatter(lastMove, 9)
      return
    }
    pressed = hover
    origin.copy(lastMove)
    pull.set(0, 0)
    if (pressed === DOT) spin = 3
    else letters[pressed].velocity.y = -0.93
    canvas.setPointerCapture(e.pointerId)
    canvas.style.cursor = 'grabbing'
  }
  function leave() {
    skyPress = false
    pressed = hover = -1
    inside = false
    bend = 0
    canvas.style.cursor = 'default'
    queue()
  }
  canvas.onpointerup = bud.onpointerup = (e) => {
    if (!e.isPrimary || lost) return
    if (reduceMotion) {
      const tip = point(e)
      // The poppy owns the whole tug, including release outside its box.
      // A vertical touch scroll receives pointercancel instead.
      if (pressed === DOT) dot(false)
      else if (pressed >= 0 && tip.distanceTo(origin) < 0.12) grow(pressed, tip)
      pressed = -1
      return
    }
    if (skyPress && !paused && point(e).distanceTo(origin) < 0.097) flock.release(origin)
    skyPress = false
    if (pressed >= 0) {
      point(e)
    }
    if (!paused && pressed >= 0)
      dust.scatter(lastMove, pressed === DOT ? 23 : pull.length() < 0.065 ? 25 : 9)
    if (pressed === DOT) {
      dot()
      if (!paused) {
        spin = 7.5 + pull.x * 4
        flowerVelocity.y += 2.5
      }
    } else if (pressed >= 0) {
      if (pull.length() < 0.065) grow(pressed, lastMove)
      ripple(pressed, pull.length() < 0.065 ? 3.4 : 1.7 + pull.length() * 2.7)
    }
    pressed = -1
    if (e.pointerType === 'touch' || !canvas.matches(':hover')) leave()
    else move(e)
  }
  canvas.onpointercancel = bud.onpointercancel = leave
  canvas.onlostpointercapture = () => {
    if (pressed >= 0) leave()
  }
  canvas.onpointerleave = bud.onpointerleave = () => {
    if (pressed < 0 && !reduceMotion) leave()
  }
  window.addEventListener('blur', leave)
  window.addEventListener('blur', releaseAim)
  onPause(() => {
    if (paused) {
      releaseAim()
      finishFlights()
      previewAt = -1
    }
    last = 0
    queue()
  })
  onMotionChange(() => {
    controls.enable(!lost)
    leave()
  })
  let resizeTimer = 0
  new ResizeObserver(() => {
    if (layout?.width === host.clientWidth && layout?.height === host.clientHeight) return
    clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(resize, 65)
  }).observe(host)
  new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting
    if (active) queue()
    else {
      finishFlights()
      last = 0
      strokes.forEach((s) => (s.z = 0))
      leave()
    }
  }).observe(host)
  document.addEventListener('visibilitychange', () => {
    last = 0
    if (document.hidden) finishFlights()
    else queue()
  })
  function fallback() {
    lost = true
    finishFlights()
    controls.enable(!lost)
    host.classList.remove('live')
    showMotionControl()
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    fallback()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false
    controls.enable(!lost)
    queue()
  })
  renderer.debug.onShaderError = (_, program, vert, frag) => {
    console.error(_.getProgramInfoLog(program), _.getShaderInfoLog(vert), _.getShaderInfoLog(frag))
    fallback()
    throw Error('Cannot render letters')
  }
  resize()
  try {
    const saved = JSON.parse(sessionStorage.getItem('letters-blooms') ?? '[]')
    if (Array.isArray(saved)) for (const record of saved.slice(-limits.name)) {
      if (!Array.isArray(record) || !record.every(Number.isFinite)) continue
      const [letter, x, y, color] = record
      if (!letters[letter] || !Number.isInteger(color) || color < 0 || color >= palette.length) continue
      const site = letters[letter].nextSite(seed.set(x, y, .2))
      garden.sow(pivots[letter],site,.5,false,true,color)
      host.dataset.flowers = String(seeds.length)
      dismiss()
    }
  } catch {}
  controls.connect((action, animate) => {
    if (lost) return
    if (action.kind === 'poppy') dot(animate)
    else if (action.kind === 'scatter') scatter(action.fraction, action.targets, animate && active)
    else {
      const i = action.index
      const dye = sow(i, letters[i].nextSite(), animate)
      if (animate && active) {
        burst.set(flowerCenter.x, flowerCenter.y)
        dust.scatter(burst, 16)
        flock.release(burst, dye.color)
        ripple(i, 2.8)
      }
      queue()
    }
  })
  if (!paused) ripple(0, 2.37, true)
}
