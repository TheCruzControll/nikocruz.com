import * as T from 'three'
import { doll, light, loadFigures, shadow, desktop, portrait, names } from './pose.mjs'
import { decide, idle, perform, stride, hold, smooth } from './behavior.mjs'
import { events, guestList, start } from './client.mjs'
import { dialogue } from './dialogue.mjs'
import { paused } from '../motion'

const clamp = T.MathUtils.clamp
const spots = [
  [0.22, 0.79],
  [0.56, 0.62],
  [0.861, 0.658],
  [0.38, 0.79],
]
const small = [
  [0.365, 0.704],
  [0.716, 0.833],
  [0.911, 0.721],
  [0.122, 0.785],
]
const { sin, cos, PI } = Math
export async function meet(scene, dimensions, queue) {
  const people = new Map()
  const figures = await loadFigures()
  light(scene)
  const talk = dialogue(people, dimensions, queue)
  let dims,
    clock = 0,
    away = 0,
    direction = 1,
    travelled = 0,
    nearby = 0
  function add(name, guest = null, spot = -1) {
    const model = doll(figures, guest?.recipe || { head: name, outfit: name })
    const base = new T.Group(),
      body = new T.Group(),
      dark = shadow()
    body.add(model)
    base.add(body, dark)
    scene.add(base)
    const actor = {
      name,
      spot,
      model,
      base,
      body,
      dark,
      guest,
      rig: model.userData.rig,
      offset: 0,
      current: 'rest',
      age: 0,
      duration: 1.7 + spot * 1.09,
      fatigue: 0.16,
      avoid: [],
      lastSeed: 0,
      phase: 0,
      dir: spot % 2 ? -1 : 1,
    }
    people.set(name, actor)
    talk.attach(actor)
  }
  for (const name of names) add(name)
  function sync() {
    const guests = guestList()
    let changed = false
    for (const [name, a] of people) {
      if (
        a.guest &&
        !guests.some(
          (g, i) =>
            g.id === name && a.spot === i && JSON.stringify(a.guest.recipe) === JSON.stringify(g.recipe),
        )
      ) {
        scene.remove(a.base)
        a.model.userData.dispose()
        people.delete(name)
        talk.detach(a)
        changed = true
      }
    }
    guests.forEach((g, i) => {
      if (!people.has(g.id)) {
        add(g.id, g, i)
        changed = true
      }
    })
    if (changed) {
      layout()
      queue()
    }
    talk.welcome()
  }
  function layout() {
    dims = dimensions()
    const { tall, width, height, w, h, scale } = dims
    for (const a of people.values()) {
      const { name, base, body, model, spot } = a
      let [u, d, size, turn] = (tall ? portrait : desktop)[a.guest ? 'Guest' : name]
      if (a.guest) {
        ;[u, d] = (tall ? small : spots)[spot]
        size = tall ? 26 : 48
      }
      if (!tall && width < 1180 && name === 'DJ') d = 0.35
      if (!tall && height < 610) {
        if (name === 'Boh Boh') {
          u = 0.28
          d = 0.51
        }
        if (name === 'DJ') {
          u = 0.461
          d = 0.45
        }
        if (name === 'Fashion') d = 0.15
      }
      if (name === 'Runner' && travelled) u = a.u
      const fit = tall ? Math.min(width / 390, height / 810) : Math.min(width / 1440, height / 900)
      const unit = (size / scale) * clamp(fit, tall ? 0.76 : 0.418, tall ? 1.55 : 1.48)
      a.size = unit
      a.u = u
      a.d = d
      a.seedU = u
      base.scale.set(unit, unit, unit * 0.26)
      body.rotation.set(0.099, turn, 0, 'YXZ')
      if (name === 'Runner' && travelled) placeRunner(a)
      else seat(a, u, d)
      base.updateMatrixWorld()
      const b = new T.Box3().setFromObject(model)
      const y = (h - b.max.y) * scale
      const x = (0.5 * w + (b.min.x + b.max.x) * 0.5) * scale
      const bw = Math.max(42, Math.min((b.max.x - b.min.x) * scale, unit * scale * 1.78))
      const bh = Math.max(44, (b.max.y - b.min.y) * scale)
      a.box = { x, y, width: bw, height: bh }
      a.x = x
      a.y = y
      a.sx = base.position.x
      a.sy = base.position.y
      Object.assign(a.button.style, {
        left: x - bw / 2 + 'px',
        top: y + 'px',
        width: bw + 'px',
        height: bh + 'px',
        transform: '',
      })
    }
    talk.position()
  }
  function seat(a, u, d) {
    const { sky, w, h, tall } = dims
    const far = u > 0.49 && !a.guest && !(tall && a.name === 'Tech')
    const angle = Math.atan2((sky(u + 0.014) - sky(u - 0.014)) * h * (1 - d), 0.028 * w)
    a.base.rotation.z = a.name === 'Fashion' ? 0 : clamp(angle * 0.26, -0.115, 0.115)
    const lift =
      a.guest || (a.name === 'Tech' && tall)
        ? 0.39
        : far
          ? 0.036
          : (tall ? 0.132 : 0.047) + d * (tall ? 0.28 : 0.19)
    a.base.position.set(
      (u - 0.5) * w,
      h * sky(u) * (1 - d) + (far ? -0.011 : 0.017),
      (far ? -3.98 : -2.19) + d * 1.18 + lift,
    )
  }
  function follow(a) {
    const dx = (a.base.position.x - a.sx) * dims.scale
    const dy = (a.sy - a.base.position.y) * dims.scale
    if (a.box.x === a.x + dx && a.box.y === a.y + dy) return
    a.box.x = a.x + dx
    a.box.y = a.y + dy
    a.button.style.transform = 'translate3d(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px,0)'
  }
  function trail(u) {
    const { tall, farCrest } = dims
    const descent = tall ? 0.46 * smooth((0.63 - u) / 0.21) : 0.7 * smooth((0.61 - u) / 0.13)
    return farCrest(u) * (0.982 - 0.008 * sin(u * 8) - descent)
  }
  function placeRunner(a) {
    const { w, h, nearCrest, farCrest } = dims
    const u = a.u
    const crest = farCrest(u)
    const y = T.MathUtils.lerp(crest * (1 - a.d), trail(u), smooth(travelled / 1.62))
    const passInFrontOfPoppies = 0.95 * smooth((u - 0.64) / 0.11)
    a.base.position.set((u - 0.5) * w, h * y - 0.011, -3.91 + (1 - y / crest) * 1.18 + passInFrontOfPoppies)
    const obscured = (nearCrest(u) - y) * h > a.size * 0.2
    if (a.obscured !== obscured) {
      a.obscured = obscured
      a.button.style.pointerEvents = obscured ? 'none' : ''
    }
  }
  function runner(a, dt) {
    if (talk.holds(a) || clock < 1.95) return
    const { w, h, tall } = dims
    const outside = 0.103
    if (away > 0) {
      away -= dt
      if (away <= 0) direction *= -1
      return
    }
    const slope = ((trail(a.u + 0.01) - trail(a.u - 0.01)) * h) / (0.02 * w)
    const dist = (dt * a.size * 2.34) / (1 + 0.23 * direction * clamp(slope, -1, 1))
    travelled += dist / a.size
    a.u += (dist * direction) / w / Math.hypot(1, slope)
    if (direction > 0 ? a.u > 1 + outside : a.u < (tall ? 0.4 : 0.464)) away = 1.9
    placeRunner(a)
    a.body.rotation.y = 0
    const yaw = direction * 1.22
    a.model.rotation.y = T.MathUtils.damp(a.model.rotation.y, yaw, 12, dt)
    a.base.rotation.z = clamp(Math.atan(slope) * 0.4, -0.2, 0.2)
    const phase = (travelled * PI) / 1.07
    stride(a.rig, phase)
    a.rig.hinge.rotation.z = 0.044 * sin(phase)
    a.rig.hinge.rotation.x = 0.11 + 0.035 * sin(2 * phase)
    follow(a)
  }
  function returnRunner() {
    const a = people.get('Runner')
    if (a.obscured || a.box.x < a.box.width * 0.5 || a.box.x > dims.width - a.box.width * 0.5) {
      a.u = (dims.tall ? portrait : desktop).Runner[0]
      away = 0
      direction = 1
      placeRunner(a)
      follow(a)
      queue()
    }
  }
  function live(a, dt) {
    if (talk.holds(a)) return
    const { w, h, sky, birds, visitors, roots } = dims
    const recipe = a.guest.recipe
    a.age += dt
    if (a.age >= a.duration) {
      const close = roots.findLast((b) => b.age > 0 && b.seed > a.lastSeed && Math.abs(a.u - b.u) < 0.128)
      const flying = birds.find(
        (b) => b.body.visible && Math.abs(b.body.position.x / w + 0.5 - a.u) < 0.19,
      )
      const twin = [...people.values()].find(
        (b) =>
          b !== a &&
          Math.abs(b.u - a.u) < 0.34 &&
          clock - b.rig.crouchedAt < 3 &&
          b.rig.crouchedAt > (a.copiedAt ?? 0),
      )
      const wing = visitors.find(
        (b) => !(clock < b.busyUntil) && Math.abs(b.body.position.x / w + 0.5 - a.u) < 0.23,
      )
      const signal = close ? 'flower' : twin ? 'neighbor' : flying ? 'bird' : wing ? 'butterfly' : 'quiet'
      const next = decide(recipe, signal, { active: a.current, avoid: a.avoid, tired: a.fatigue })
      a.age = 0
      a.phase++
      a.duration =
        next === 'rest'
          ? 2.9
          : next === 'walk'
            ? 2.32
            : next === 'follow'
              ? 1.32
              : next === 'jump'
                ? 1.64
                : 1.89
      a.avoid = [a.current, ...a.avoid].slice(0, 2)
      a.current = next
      a.fatigue = clamp(a.fatigue + (next === 'rest' ? -0.53 : 0.22), 0, 1)
      if (close) {
        a.lastSeed = close.seed
        a.bloom = close
      }
      if (twin && signal === 'neighbor') a.copiedAt = clock
      a.dst = 0
      if (next === 'walk' || next === 'follow') {
        if (next === 'follow') a.dir = Math.sign(flying.body.scale.x)
        else if (Math.abs(a.offset) > 0.055) a.dir = -Math.sign(a.offset)
        if (a.u < 0.12 || a.u > 0.88) a.dir = a.u < 0.5 ? 1 : -1
        a.dst = a.dir * 0.078
      }
      if (next === 'sniff') a.dst = clamp(close.u - a.u, -0.052, 0.052)
      if (next === 'jump') {
        a.wing = wing
        wing.busyUntil = clock + a.duration
      }
    }
    const t = a.age / a.duration
    const walk = a.current === 'walk' || a.current === 'follow'
    const rest = recipe.quirk === 'Sit halfway' && walk && a.current !== 'follow'
    const distance = rest && t > 0.47 ? 0 : (((a.dst || 0) * dt) / a.duration) * hold(t, 0, 1, 0.12)
    a.offset = clamp(a.offset + distance, -0.097, 0.097)
    a.u = clamp(a.seedU + a.offset, 0.064, 0.939)
    const step = rest ? Math.min(1, t * 2) : t
    const jumping = perform(a.rig, a.current, step, a.current === 'follow' ? step * PI * 3 : a.age * 9.4)
    if ((a.current === 'jump' && t < 0.23) || (a.current === 'duck' && t < 0.46)) a.rig.crouchedAt = clock
    if (rest && t > 0.48) {
      const sit = hold(t, 0.48, 1, 0.14)
      a.rig.body.scale.y *= 1 - 0.23 * sit
      a.rig.hinge.position.y -= 0.223 * sit
    }
    a.model.rotation.y = T.MathUtils.damp(
      a.model.rotation.y,
      walk && step < 0.95 ? a.dir * 0.78 : a.rig.yaw,
      9,
      dt,
    )
    a.dark.scale.x = 1 - 0.31 * jumping
    if (a.current === 'sniff' && a.bloom) {
      const f = a.bloom.flower
      const reach = hold(t, 0.2, 0.95, 0.24)
      f.angle += 4.44 * dt * reach * clamp(((a.u - a.bloom.u) * w) / 0.42, -1, 1)
      f.angle = clamp(f.angle, -0.65, 0.65)
    }
    if (a.current === 'jump' && a.wing) {
      const land = hold(t, 0.36, 1, 0.2)
      const crown = a.size * (a.rig.neck + (1.29 * recipe.headSize) / 100)
      const reach = hold(t, 0, 0.61, 0.25)
      a.wing.body.position.lerp(
        nearby.set(
          (a.u - 0.5) * w + a.size * (0.23 + 0.72 * reach),
          sky(a.u) * h * (1 - a.d) + crown + a.size * reach,
          -0.1,
        ),
        land,
      )
    }
    seat(a, a.u, a.d)
    follow(a)
  }
  nearby = new T.Vector3()
  function step(dt) {
    if (!dt || paused) return
    clock += dt
    let i = 0
    for (const a of people.values()) {
      if (a.guest) live(a, dt)
      else if (a.name === 'Runner') runner(a, dt)
      else idle(a.rig, clock, a.name, i++)
    }
  }
  layout()
  talk.ready(returnRunner)
  events.addEventListener('change', sync)
  start()
  queue()
  const runnerBody = people.get('Runner')
  return {
    layout,
    step,
    passingCue(u) {
      const gap = runnerBody.u - u
      return clock > 1.69 && gap > -(dims.tall ? 0.305 : 0.12) && gap < (dims.tall ? 0.085 : 0.074)
    },
  }
}
