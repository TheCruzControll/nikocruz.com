import { transition } from './motion.mjs'
import { MathUtils } from 'three'
import { paused, covered, onPause } from '../motion'
import { hold, smooth, fitHem } from './behavior.mjs'
const { clamp, damp } = MathUtils
const { sin, cos, abs, exp, max, min } = Math
import { reaction, spring } from './physics.mjs'
export function restPose(a) {
  const r = a.rig
  const joints = [
    r.base,
    r.hinge,
    r.body,
    r.torso,
    ...(r.skirt ? [r.skirt] : []),
    ...r.legs,
    ...r.calves,
    ...r.feet,
    ...r.arms,
    ...r.elbows,
    ...r.wrists,
    ...r.ears,
    ...(r.tail ? [r.tail] : []),
    ...r.eyes,
    a.body,
    a.dark,
  ]
  a.joints = joints.filter((joint) => joint !== a.body && joint !== a.dark)
  const transforms = joints.map((obj) => [
    obj,
    obj.position.clone(),
    obj.rotation.clone(),
    obj.scale.clone(),
  ])
  return () => {
    for (const [obj, p, q, s] of transforms) {
      obj.position.copy(p)
      obj.rotation.copy(q)
      obj.scale.copy(s)
    }
    for (const obj of r.rest) if (obj) obj.visible = true
    for (const obj of r.standing) obj.visible = false
  }
}
function dangle(a, p, dt) {
  const r = a.rig,
    time = p.age
  const speed =
    a.name === 'Yuzu'
      ? 0.25
      : a.guest
        ? (a.guest.recipe.energy + 40) / 115
        : a.name === 'Runner'
          ? 1.45
          : 1
  const phase = time * (5.6 + 3.7 * speed) + a.index
  const wiggle = sin(phase)
  const weight = smooth(time / 0.16)
  spring(p, clamp(-p.vx / (a.size * 11), -0.74, 0.74) + 0.044 * wiggle, dt)
  p.head = damp(p.head, -p.tilt * 0.69 + sin(phase - 0.72) * 0.075, 7.8, dt)
  r.hinge.rotation.z = r.home.z + p.head * weight
  r.hinge.rotation.x = r.home.x + (0.09 + 0.05 * cos(phase * 0.68)) * weight
  r.hinge.position.y = r.neck + weight * (0.043 + 0.023 * wiggle)
  for (let j = 0; j < 2; j++) {
    const sign = j ? 1 : -1
    const wave = sin(phase + sign * 1.12)
    r.arms[j].rotation.set(
      weight * (0.22 * wave - 0.13),
      0,
      weight * (sign * (0.3 + 0.24 * speed * wave) - p.tilt * 0.68),
    )
    if (r.elbows[j]) {
      r.elbows[j].rotation.x = 1.56 + weight * (0.82 + 0.31 * wave)
      r.wrists[j].rotation.x = -0.56 + weight * (0.8 + 0.21 * sin(phase - 0.9 + sign))
    }
    if (r.ears[j]) r.ears[j].rotation.z = sign * (0.23 + 0.11 * wave) * weight
    if (r.tail) r.tail.rotation.x = 0.52 * weight * sin(phase * 0.6 - 0.82)
    r.legs[j].rotation.set(
      -0.27 * weight * wave,
      0,
      weight * (sign * (0.155 + 0.126 * wave) - p.tilt * 0.44),
    )
    r.calves[j].rotation.x = weight * (0.26 + 0.24 * wiggle * sign)
    r.feet[j].rotation.x = weight * (0.22 + 0.17 * wave * sign)
    if (r.sitting && r.rest.length) r.rest.at(j - 2).rotation.z = sign * weight * (0.18 + 0.13 * wave)
  }
  fitHem(r)
}
function recover(a, p) {
  const r = a.rig,
    sit = p.kind === 'sit',
    stumble = p.kind === 'stumble',
    cat = p.kind === 'paws'
  const t = p.age
  const recoil = hold(t, 0, cat ? 0.36 : 0.44, 0.127)
  const down = sit ? hold(t, 0.02, 1.72, 0.28) : 0
  const wobble = stumble ? sin(t * 13) * hold(t, 0, 0.92, 0.21) * 0.22 : 0
  const compress = recoil * (cat ? 0.19 : stumble ? 0.23 : 0.14)
  const tuck = down * (r.sitting ? 0.08 : 0.36)
  r.body.scale.y = r.height * (1 - compress)
  r.body.position.y = -tuck * r.height
  r.hinge.position.y = r.neck - (compress + tuck) * r.height
  r.hinge.rotation.z = r.home.z + wobble + 0.12 * down
  r.hinge.rotation.x = r.home.x + compress * 0.76 - 0.1 * down
  r.hinge.rotation.y =
    r.home.y + down * (0.34 * hold(t, 0.45, 0.92, 0.16) - 0.43 * hold(t, 0.91, 1.41, 0.16))
  r.base.rotation.z = -wobble * 0.65
  r.torso.rotation.x = -0.12 * down
  if (r.skirt) r.skirt.rotation.x = -1.21 * down
  for (let j = 0; j < 2; j++) {
    const s = j ? 1 : -1
    r.legs[j].rotation.x = -1.48 * down - 0.74 * compress
    r.calves[j].rotation.x = 1.25 * compress
    r.feet[j].rotation.x = 0.16 * down - compress * 0.5
    r.arms[j].rotation.z = s * (0.51 * down + compress + abs(wobble) * 3.6)
    r.arms[j].rotation.x = 0.59 * down
    if (r.ears[j]) r.ears[j].rotation.z = s * recoil * 0.51
    if (r.tail) r.tail.rotation.y = s * 0.48 * hold(t, 0.08, 0.46, 0.18)
    if (r.elbows[j]) r.elbows[j].rotation.x = 1.56 + 0.45 * down + 0.28 * recoil
  }
  for (const eye of r.eyes)
    eye.scale.y = eye.userData.s * (1 - 0.96 * hold(t, 0.035, cat ? 0.32 : 0.25, 0.081))
  return t > (sit ? 1.78 : stumble ? 0.97 : 0.48)
}
export function pickups(people, getDims, talk, seat, follow, queue, interrupt) {
  const host = document.querySelector('#top')
  const note = document.createElement('span')
  note.className = 'placement-note'
  note.setAttribute('role', 'status')
  host.append(note)
  let current = null
  function ground(a) {
    seat(a, a.u, a.d)
    a.base.rotation.z = 0
  }
  function space(a) {
    const d = getDims()
    const pad = (a.box.width * 0.5) / d.width
    const u = a.u,
      depth = a.d
    // Try a clear patch at the same depth first. Only shift a blocked release.
    for (let row = 0; row < 5; row++)
      for (let i = 0; i < 13; i++) {
        const candidate = u + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * pad * 0.63
        if (candidate < pad || candidate > 1 - pad) continue
        const v = clamp(depth + (row % 2 ? 1 : -1) * Math.ceil(row / 2) * 0.22, 0.025, 0.87)
        const bottom = (1 - d.sky(candidate) * (1 - v)) * d.height
        let ok = true
        for (const b of people.values()) {
          if (b === a || !b.box || b.obscured || b.play?.state === 'held') continue
          const dx = abs(b.box.x - candidate * d.width)
          const dy = abs(b.box.y + b.box.height * 0.5 - bottom + a.box.height * 0.5)
          if (dx < (a.box.width + b.box.width) * 0.44 && dy < (a.box.height + b.box.height) * 0.43) {
            ok = false
            break
          }
        }
        if (ok) {
          a.u = candidate
          a.d = v
          return
        }
      }
  }
  function restore(a) {
    if (!paused) transition(a, 0.32)
    a.neutral()
    if (a.rig.sitting) for (const obj of a.rig.rest) if (obj) obj.rotation.z = 0
    a.play = null
    a.cycle = null
    a.seedU = a.u
    a.offset = a.age = a.dst = 0
    a.duration = 1.45
    a.current = 'rest'
    a.moved = true
    a.button.removeAttribute('data-motion')
    a.button.removeAttribute('data-landing')
    seat(a, a.u, a.d)
    follow(a)
    queue()
  }
  function land(a, direct = false) {
    const p = a.play
    space(a)
    ground(a)
    if (!direct && !paused) transition(a, 0.103)
    a.neutral()
    if (!p || direct || paused) {
      restore(a)
      return
    }
    p.state = 'recover'
    p.age = 0
    p.kind = reaction(p.distance / a.height, a.rig.cat)
    a.button.dataset.motion = p.state
    a.button.dataset.landing = p.kind
    const pos = a.base.position
    getDims().impact(pos.x, pos.y, clamp(0.48 + p.distance / a.height, 0.46, 1.24), Math.sign(p.vx) || 1)
    for (const b of people.values()) {
      if (a !== b && abs(b.u - a.u) < 0.22 && !b.play) b.notice = { u: a.u, age: 0 }
    }
    follow(a)
  }
  function place(a, p) {
    const dims = getDims()
    const margin = max(a.box.width / 2, 18) / dims.scale
    const turn = paused ? 0 : p.tilt
    const gx = p.gripX * cos(turn) - p.gripY * sin(turn)
    const gy = p.gripX * sin(turn) + p.gripY * cos(turn)
    const x = clamp(p.x - gx, margin - dims.w / 2, dims.w / 2 - margin)
    a.u = x / dims.w + 0.5
    const summit = dims.h * dims.sky(a.u)
    const y = clamp(p.y - gy, 0.09, dims.h - 0.41 * a.height)
    // When dragged below the contour, the new depth is also the landing surface.
    a.d = clamp(max(p.depth, 1 - y / summit), 0.023, 0.89)
    ground(a)
    p.bottom = max(y, a.base.position.y)
    const lift = paused ? 0 : p.bottom - a.base.position.y
    a.body.position.y = lift / a.size
    a.body.rotation.z = turn
    a.body.position.z = lift > 0 ? 3.6 / (a.size * 0.26) : 0
    a.dark.scale.x = 1 - 0.53 * clamp(lift / a.height, 0, 1)
    follow(a)
  }
  function coordinates(e) {
    const rect = host.getBoundingClientRect(),
      dims = getDims()
    return [
      (e.clientX - rect.left) / dims.scale - dims.w / 2,
      dims.h - (e.clientY - rect.top) / dims.scale,
    ]
  }
  function lift(hand) {
    const { a } = hand
    if (current !== hand || hand.lifted || covered) return
    hand.lifted = true
    clearTimeout(hand.timer)
    if (document.activeElement === a.button) a.button.blur()
    talk.hush()
    interrupt(a)
    const old = a.play
    const pos = a.base.position
    const altitude = pos.y + a.size * a.body.position.y
    const p = (a.play = {
      state: 'held',
      age: 0,
      x: hand.x,
      y: hand.y,
      gripX: hand.x - pos.x,
      gripY: hand.y - altitude,
      tilt: old?.tilt || 0,
      spin: old?.spin || 0,
      head: old?.head || 0,
      vx: 0,
      vy: 0,
      depth: clamp(1 - pos.y / (getDims().sky(a.u) * getDims().h), 0.023, 0.89),
      bottom: altitude,
      distance: 0,
    })
    a.moved = true
    if (!paused) transition(a, 0.19)
    a.neutral()
    a.button.dataset.motion = 'held'
    place(a, p)
    queue()
  }
  function move(e) {
    const hand = current
    if (!hand || hand.id !== e.pointerId) return
    const dx = e.clientX - hand.cx,
      dy = e.clientY - hand.cy
    if (!hand.lifted && Math.hypot(dx, dy) > 6) {
      if (hand.touch && abs(dy) > abs(dx)) {
        end(e, true)
        return
      }
      lift(hand)
    }
    if (!hand.lifted) return
    const [x, y] = coordinates(e)
    const a = hand.a,
      p = a.play
    const dt = clamp((e.timeStamp - hand.last) / 1000, 0.008, 0.07)
    hand.last = e.timeStamp
    p.vx = damp(p.vx, clamp((x - p.x) / dt, -16, 16), 33, dt)
    p.vy = damp(p.vy, clamp((y - p.y) / dt, -16, 16), 33, dt)
    p.x = x
    p.y = y
    place(a, p)
    queue()
  }
  function end(e, cancel = false) {
    const hand = current
    if (!hand || (e && hand.id !== e.pointerId)) return
    current = null
    clearTimeout(hand.timer)
    const { a, id } = hand
    if (a.button.hasPointerCapture(id)) a.button.releasePointerCapture(id)
    if (!hand.lifted) return
    a.ignoreClick = performance.now() + 420
    const p = a.play
    if (cancel || paused || covered) {
      land(a, true)
      return
    }
    p.state = 'falling'
    a.button.dataset.motion = p.state
    p.vx = clamp(p.vx * 0.22, -3 * a.size, 3 * a.size)
    p.vy = clamp(p.vy * 0.18, -4 * a.size, 2.25 * a.size)
    p.peak = p.bottom
    p.age = 0
    queue()
  }
  function attach(a) {
    const button = a.button
    button.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown')
    button.setAttribute('aria-description', 'Use arrow keys to move on the hill. Enter opens the story.')
    button.onpointerdown = (e) => {
      if (e.button !== 0 || !e.isPrimary || current || covered) return
      a.ignoreClick = 0
      const [x, y] = coordinates(e)
      const hand = (current = {
        a,
        x,
        y,
        cx: e.clientX,
        cy: e.clientY,
        id: e.pointerId,
        touch: e.pointerType === 'touch',
        last: e.timeStamp,
      })
      button.setPointerCapture(e.pointerId)
      if (a.play?.state === 'falling') lift(hand)
      else hand.timer = setTimeout(() => lift(hand), hand.touch ? 310 : 205)
    }
    button.addEventListener('pointermove', move)
    button.addEventListener(
      'touchmove',
      (e) => {
        if (current?.a === a && current.lifted && e.cancelable) e.preventDefault()
      },
      { passive: false },
    )
    button.onpointerup = (e) => end(e)
    button.onpointercancel = button.onlostpointercapture = (e) => end(e, true)
    button.oncontextmenu = (e) => {
      if (current) e.preventDefault()
    }
    button.addEventListener(
      'click',
      (e) => {
        if (e.detail && a.ignoreClick > performance.now()) {
          e.preventDefault()
          e.stopImmediatePropagation()
        }
      },
      true,
    )
    button.onkeydown = (e) => {
      if (e.key === 'Escape' && current) {
        end(null, true)
        return
      }
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
      if (!dir || covered || current) return
      e.preventDefault()
      interrupt(a)
      a.u = clamp(a.u + dir[0] * (e.shiftKey ? 0.013 : 0.057), 0.057, 0.943)
      a.d = clamp(a.d + dir[1] * (e.shiftKey ? 0.035 : 0.135), 0.025, 0.85)
      a.moved = true
      land(a, true)
      talk.position()
      note.textContent =
        button.getAttribute('aria-label').slice(5) +
        ' moved to ' +
        Math.round(a.u * 100) +
        '% across, ' +
        Math.round(a.d * 100) +
        '% down the hill.'
    }
  }
  function step(a, dt) {
    const p = a.play
    if (!p) return false
    p.age += dt
    if (p.state === 'recover') {
      a.neutral()
      if (recover(a, p)) restore(a)
      return true
    }
    if (p.state === 'held') {
      p.vx *= exp(-dt * 10)
      p.vy *= exp(-dt * 10)
      a.neutral()
      dangle(a, p, dt)
      place(a, p)
      return true
    }
    const dims = getDims()
    const pad = (a.box.width * 0.5) / dims.width
    // Integrate in seconds under constant gravity, in character heights.
    const g = a.height * 6.9
    p.bottom += p.vy * dt - 0.5 * g * dt * dt
    p.vy -= g * dt
    p.peak = max(p.peak, p.bottom)
    a.u = clamp(a.u + (dt * p.vx) / dims.w, pad, 1 - pad)
    ground(a)
    const lift = p.bottom - a.base.position.y
    if (lift <= 0) {
      p.distance = max(0, p.peak - a.base.position.y)
      land(a)
    } else {
      spring(p, 0, dt)
      a.body.position.y = lift / a.size
      a.body.rotation.z = p.tilt * clamp(lift / a.height, 0, 1)
      a.dark.scale.x = 1 - 0.53 * clamp(lift / a.height, 0, 1)
      for (const [j, arm] of a.rig.arms.entries())
        arm.rotation.z = damp(arm.rotation.z, (j ? 1 : -1) * (a.rig.cat ? 0.2 : 1.13), 12, dt)
      follow(a)
    }
    return true
  }
  function settle() {
    end(null, true)
    for (const a of people.values()) if (a.play) land(a, true)
  }
  onPause(() => {
    if (paused || covered) settle()
  })
  window.addEventListener('blur', settle)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) settle()
  })
  return {
    attach,
    step,
    settle,
    detach(a) {
      if (current?.a === a) end(null, true)
    },
  }
}
