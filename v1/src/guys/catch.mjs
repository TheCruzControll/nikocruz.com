import { transition } from './motion.mjs'
import * as T from 'three'
import { decide, hold, smooth } from './behavior.mjs'
import { shadow } from './pose.mjs'
const { clamp, lerp } = T.MathUtils
const { min, max, abs, sign, sin } = Math
import { integrate, toss } from './physics.mjs'
export function stripe() {
  const geo = new T.SphereGeometry(1, 24, 14)
  geo.clearGroups()
  for (let row = 0; row < 14; row++) {
    const start = row ? 72 + 144 * (row - 1) : 0
    // Consecutive latitude bands with one material share a draw call.
    const index = row === 5 || row === 6 ? 1 : 0
    const count = row === 0 || row === 13 ? 72 : 144
    if (geo.groups.at(-1)?.materialIndex === index) geo.groups.at(-1).count += count
    else geo.addGroup(start, count, index)
  }
  return new T.Mesh(
    geo,
    [0xfa4e18, 0xfff6c8].map((color) => new T.MeshStandardMaterial({ color, roughness: 0.64 })),
  )
}
export function playCatch(scene, people, dimensions, talk) {
  const ball = stripe(),
    shade = shadow(),
    target = new T.Vector3()
  const pos = ball.position
  scene.add(ball, shade)
  ball.visible = shade.visible = false
  const host = document.getElementById('top')
  let stage = 'wait',
    age = 0,
    delay = 5.4,
    from,
    to,
    radius,
    flight,
    motion,
    floor,
    pass = 0,
    round = 0
  function setStage(value) {
    stage = value
    host.dataset.ball = value
  }
  const free = (a) => !!a && a.directionSettings?.react !== false && !a.play && !a.perch && !a.encounter && people.has(a.name)
  const wants = (a) =>
    !a.guest || decide(a.guest.recipe, 'catch', { tired: a.fatigue, avoid: a.avoid }) === 'catch'
  function reset(wait = 13) {
    for (const a of [from, to])
      if (a && a.catching && !a.play) {
        transition(a, 0.28)
        a.neutral()
        a.catching = false
        if (a.rig.prop) a.rig.prop.visible = true
        if (a.guest) a.fatigue = min(1, a.fatigue + 0.35)
      }
    setStage('wait')
    from = to = null
    age = pass = 0
    delay = wait
    ball.visible = shade.visible = false
  }
  function start() {
    const niko = people.get('Fashion'),
      dj = people.get('DJ')
    if (!niko || !dj) {
      reset(5)
      return
    }
    const guest = [...people.values()].find(
      (a) =>
        a.guest &&
        free(a) &&
        !a.rig.sitting &&
        wants(a) &&
        !talk.holds(a) &&
        abs(a.u - niko.u) > 0.12,
    )
    from = round % 2 ? dj : niko
    to = round % 2 ? guest || niko : dj
    if (!free(from) || !free(to) || abs(from.u - to.u) < 0.113) {
      reset(3)
      return
    }
    round++
    radius = (from.size + to.size) * 0.086
    ball.scale.setScalar(radius)
    ball.visible = shade.visible = true
    for (const a of [from, to]) {
      a.fade = null
      a.neutral()
      a.response = null
      a.catching = true
      if (a.rig.prop) a.rig.prop.visible = false
    }
    setStage('wind')
    age = 0
  }
  // Pose the throwing arm, then take the ball center from the same shoulder
  // hierarchy that renders the hand. An authored raised DJ hand needs a different pivot.
  function reach(a, other, amount, wind = 0, absorb = 0) {
    const r = a.rig,
      dir = sign(other.u - a.u) || 1
    const raised = r.outfit === 'DJ'
    const j = raised ? 0 : dir > 0 ? 1 : 0
    const arm = r.arms[j]
    const side = j ? 1 : -1
    r.base.rotation.y = lerp(r.yaw, dir * 0.51, amount) - dir * 0.28 * wind
    arm.rotation.set(-0.31 * amount + 0.37 * wind, 0, side * (1.38 * amount + 0.82 * wind))
    r.hinge.rotation.y = r.home.y + dir * 0.31 * amount
    r.hinge.rotation.x = r.home.x - 0.19 * amount + 0.18 * wind
    r.hinge.rotation.z = r.home.z + dir * wind * 0.11
    r.body.scale.y = r.height * (1 - 0.09 * wind - 0.067 * absorb)
    r.torso.rotation.y = dir * (0.13 * amount - 0.24 * wind - 0.1 * absorb)
    r.torso.rotation.z = dir * (0.074 * wind + 0.055 * absorb)
    r.arms[1 - j].rotation.x = (raised ? 0.08 : 0.37) * (wind - 0.38 * amount)
    r.hinge.position.y = r.neck - 0.1 * wind - 0.075 * absorb
    // Track the center of the actual palm or leather pad, including
    // proportions, forearm rotation, hip compression and the catch recoil.
    r.hands[j].getWorldPosition(target)
    target.y += radius * 0.92
    return target
  }
  function launch() {
    const { w, h } = dimensions()
    const end = reach(to, from, 1)
    const miss = pass === 2
    if (miss) end.x += sign(to.u - from.u) * min(to.size * 0.96, w * 0.068)
    flight = clamp(0.72 + abs(end.x - pos.x) / w, 0.81, 1.37)
    motion = toss(pos, end, flight, min(h * 0.168, 1.55 * max(from.size, to.size)))
    floor = to.base.position.y
    setStage('flight')
    age = 0
  }
  function interrupt(a) {
    if (a !== from && a !== to) return
    if (a.rig.prop) a.rig.prop.visible = true
    a.catching = false
    if (stage === 'wind' && a === from) {
      motion = { vx: sign(to.u - from.u) * 0.37, vy: 0, gravity: 6.5 }
      floor = from.base.position.y
      setStage('loose')
      age = 0
    } else if (stage === 'flight' && a === to) {
      setStage('loose')
      age = 0
    } else if (stage === 'wind' && a === to) {
      // Thrower still has the ball and lets go after losing their partner.
      motion = { vx: 0, vy: 0, gravity: 6.5 }
      floor = from.base.position.y
      setStage('loose')
      age = 0
    }
  }
  function step(dt) {
    age += dt
    if (stage === 'wait') {
      if (age < delay) return
      start()
      if (stage === 'wait') return
    }
    const d = dimensions()
    if (stage === 'wind') {
      const t = age / 1.16
      const stretch = smooth(t / 0.32)
      const wind = hold(t, 0.3, 0.98, 0.26)
      const absorb = pass ? hold(age, 0.35, 0.68, 0.14) : 0
      pos.copy(reach(from, to, stretch - 0.26 * absorb, wind, absorb))
      reach(to, from, stretch * 0.64)
      to.rig.hinge.rotation.y += sign(from.u - to.u) * 0.17 * hold(t, 0.02, 0.61, 0.15)
      floor = from.base.position.y
      if (t >= 1) launch()
    } else {
      const travel = stage === 'flight' ? min(dt, flight - (age - dt)) : dt
      integrate(pos, motion, max(0, travel))
      if (stage === 'flight') {
        const t = clamp(age / flight, 0, 1)
        if (from.catching) reach(from, to, 1 - 0.56 * smooth(t / 0.49))
        const aim = reach(to, from, 0.64 + 0.36 * smooth(t / 0.71))
        to.rig.hinge.rotation.x -= 0.15 * sin(Math.PI * t)
        if (t >= 1) {
          if (
            abs(pos.x - aim.x) < radius * 2.1 &&
            abs(pos.y - aim.y) < radius * 2.1 &&
            from.catching
          ) {
            ;[from, to] = [to, from]
            setStage('wind')
            age = 0.35
            pass++
          } else {
            setStage('loose')
            age = 0
          }
        }
      }
      if (stage === 'loose') {
        const u = pos.x / d.w + 0.5
        const ground = min(floor,d.sky(u)*d.h)+radius
        if (pos.y < ground) {
          pos.y = ground
          if (motion.vy < -0.61) {
            d.impact(pos.x, pos.y - radius, 0.59, sign(motion.vx))
            motion.vy *= -0.54
            motion.vx *= 0.66
          } else {
            motion.vy = 0
            motion.vx *= Math.exp(-dt * 1.35)
          }
        }
        for (const a of [from, to])
          if (a.catching) {
            reach(a, a === from ? to : from, 0.63 * (1 - smooth(age / 1.24)))
            a.rig.hinge.rotation.y =
              a.rig.home.y + clamp((u - a.u) * 2.9, -0.46, 0.46) * hold(age, 0, 3.7, 0.36)
            a.rig.hinge.rotation.x = a.rig.home.x + 0.23 * hold(age, 0, 3.7, 0.36)
          }
        if (age > 3.7 || u < -0.05 || u > 1.05) {
          reset()
          return
        }
        ball.scale.setScalar(radius * (1 - smooth((age - 3.39) / 0.31)))
      }
    }
    pos.z = -0.33
    ball.rotation.z -= dt * (motion?.vx || 1) * 1.97
    const h = min(floor,d.h*d.sky(pos.x/d.w+.5))
    shade.position.set(pos.x, h, -0.52)
    const s = ball.scale.x * (1.5 - 0.98 * clamp((pos.y - h) / 1.27, 0, 1))
    shade.scale.set(s, s * 0.88, s)
  }
  return { step, interrupt, reset }
}
