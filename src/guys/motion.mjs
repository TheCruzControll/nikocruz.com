// Motion is baked in figure space in operations/motion.py. A single sample
// buffer per figure can feed different joints at different weights.
import clips from './motions.json' with { type: 'json' }
import { Quaternion, Vector3 } from 'three'
export { clips }
export const channels = 21
const { PI, abs, min, max } = Math
export function sample(rig, clip, phase) {
  const out = (rig.frame ??= new Float32Array(channels))
  const data = clip.samples
  const count = data.length / channels - 1
  const cursor = min(1, max(0, phase)) * count
  const frame = min(count - 1, Math.floor(cursor))
  const f = cursor - frame
  for (let i = 0; i < channels; i++) {
    const a = data[frame * channels + i] * 0.001
    let diff = data[(frame + 1) * channels + i] * 0.001 - a
    if (abs(diff) > PI) diff -= Math.sign(diff) * 2 * PI
    out[i] = a + f * diff
  }
  return out
}
export function loop(rig, name, t) {
  const clip = clips[name]
  return sample(rig, clip, (t / clip.seconds) % 1)
}
// Raw audition, plus joint corrections for short molded limbs. Preserve the
// sculpted bend of the runner's elbows and the DJ's hand on the ear cup.
export function retarget(rig, m, arms = 1, legs = 1) {
  const { body, hinge, torso, home } = rig
  const lift = m[1] * 0.28 * legs
  const shift = m[0] * 0.22 * legs
  body.position.set(shift, lift, 0)
  torso.rotation.set(m[3] * 0.42 * arms, m[2] * 0.55 * arms, m[4] * 0.45 * arms)
  hinge.position.set(shift - 0.25 * torso.rotation.z, rig.neck + lift, 0.45 * torso.rotation.x)
  hinge.rotation.set(home.x + m[6] * 0.55 * arms, home.y + m[5] * 0.6 * arms, home.z + torso.rotation.z)
  for (let j = 0; j < 2; j++) {
    const k = 7 + j * 7,
      sign = j ? 1 : -1
    const flex = m[k + 2],
      bent = rig.elbows[j]
    const x = m[k] - (bent ? 0 : Math.min(0.55, flex * 0.27))
    const z = m[k + 1] - sign * 0.18
    const w = rig.outfit === 'DJ' && j ? 0.16 * arms : arms
    rig.arms[j].rotation.set(x * w, 0, z * w)
    if (bent) {
      rig.arms[j].rotation.x -= 0.48 * (1 - w)
      rig.arms[j].rotation.z += sign * 0.21 * (1 - w)
      bent.rotation.x = 1.56 * (1 - w) + (PI - flex) * w
      rig.wrists[j].rotation.x = -0.56 + 0.41 * w
    }
    rig.legs[j].rotation.set(m[k + 3] * legs, 0, (m[k + 4] - sign * 0.09) * legs)
    rig.calves[j].rotation.x = m[k + 5] * legs
    rig.feet[j].rotation.x = (m[k + 6] - m[k + 3] - m[k + 5]) * legs
  }
}
// Keep two samples of the moving upper body. Hands and gaze can coast into
// a new action without extrapolating the feet, grip anchor or root position.
function remember(a, dt) {
  const rig = a.rig
  if (!rig?.modern || !a.joints || !dt) return
  const history = a.motionHistory ??= new Map(
    [rig.hinge, rig.torso, ...rig.arms, ...rig.forearms, ...rig.ears, rig.tail]
      .filter(Boolean).map(o => [o, {last:o.quaternion.clone(), previous:o.quaternion.clone()}]),
  )
  for (const [o, q] of history) {
    q.previous.copy(q.last)
    q.last.copy(o.quaternion)
  }
  a.motionInterval = dt
}
export function transition(a, seconds = 0.22) {
  if (!a.joints) return
  a.fade = {
    seconds,
    age: 0,
    from: a.joints.map(o => {
      const past = a.motionHistory?.get(o)
      // A seated glance is layered on the refreshed sitting pose. Read
      // the angle actually displayed before that refresh.
      const seated = a.perch?.settled && !a.play
      const q = (seated && past ? past.last : o.quaternion).clone()
      const coasting = !a.play && (!a.perch || seated) && past && abs(past.last.dot(q)) > .99999
      return [o, o.position.clone(), q, o.scale.clone(), coasting ? past.previous.clone() : null]
    }),
    interval: a.motionInterval,
    facing: a.rig?.modern && !a.play && !a.perch && a.model?.quaternion.clone(),
    footing: a.rig?.footing?.slice(),
  }
}
const sole = new Vector3()
const outgoing = new Quaternion()
export function blend(a, dt) {
  if (a.fade) mix(a, dt)
  remember(a, dt)
}
function mix(a, dt) {
  const fade = a.fade
  // Budget more time for turning away from a walk than for a small nod.
  if (!fade.age && fade.facing) {
    const turn = fade.facing.angleTo(a.model.quaternion)
    fade.seconds = max(fade.seconds, min(.52, .13 + .14 * turn))
  }
  const t = min(1, (fade.age += dt) / fade.seconds)
  if (t >= 1) {
    a.fade = null
    return
  }
  const weight = 1 - t * t * (3 - 2 * t)
  for (const [obj, p, q, s, previous] of fade.from) {
    obj.position.lerp(p, weight)
    if (previous) {
      // Decay the departing angular velocity to zero. Bound the overshoot
      // for a fast gesture interrupted by a tap.
      const speed = previous.angleTo(q) / fade.interval
      const lead = fade.age * (1-t)**2 * min(1, 3.5 / max(speed,.001))
      outgoing.copy(q).slerp(previous, -lead/fade.interval)
      obj.quaternion.slerp(outgoing, weight)
    } else obj.quaternion.slerp(q, weight)
    obj.scale.lerp(s, weight)
  }
  // Blending two valid collar positions follows a chord across the neck.
  // Derive the sockets from the blended joints instead.
  a.rig?.alignSpine?.()
  a.rig?.holdFlower?.()
  if (a.rig?.modern && !a.perch && !a.play && a.base) {
    // Halfway between two bent legs, the interpolated knee is often
    // straighter than either endpoint. Lift just enough to clear the
    // meadow after the turn and camera tilt, leaving airborne poses alone.
    let floor = 0
    for (const [j,foot] of a.rig.feet.entries()) {
      // Finish the outgoing diagonal step before flattening both support
      // heights. Otherwise a low foot pushes the whole figure up at once.
      if (a.rig.footing) {
        a.rig.footing[j] += ((fade.footing?.[j] ?? 0) - a.rig.footing[j]) * weight
      }
      sole.set(0, -.158, 0)
      for (let joint=foot; joint && joint!==a.base; joint=joint.parent)
        sole.multiply(joint.scale).applyQuaternion(joint.quaternion).add(joint.position)
      floor = min(floor, sole.y-(a.rig.footing?.[j]??0))
    }
    a.body.position.y -= floor
  }
}
