// Motion is baked in figure space in operations/motion.py. A single sample
// buffer per figure can feed different joints at different weights.
import clips from './motions.json' with { type: 'json' }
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
// Freeze only the outgoing pose at a transition. A moving target (the next
// clip, contact solution or spring) is evaluated normally, including on re-grab.
export function transition(a, seconds = 0.22) {
  if (!a.joints) return
  a.fade = {
    seconds,
    age: 0,
    from: a.joints.map((o) => [o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]),
  }
}
export function blend(a, dt) {
  const fade = a.fade
  if (!fade) return
  const t = min(1, (fade.age += dt) / fade.seconds)
  if (t >= 1) {
    a.fade = null
    return
  }
  const weight = 1 - t * t * (3 - 2 * t)
  for (const [obj, p, q, s] of fade.from) {
    obj.position.lerp(p, weight)
    obj.quaternion.slerp(q, weight)
    obj.scale.lerp(s, weight)
  }
}
