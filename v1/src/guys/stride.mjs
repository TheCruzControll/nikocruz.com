// Distances are in model units. A contact is fixed on the world-space trail
// until toe-off. Only the swing foot interpolates between successive contacts.
import { sample, clips } from './motion.mjs'
import { MathUtils } from 'three'
import { smooth, fitHem } from './behavior.mjs'
const { clamp, lerp } = MathUtils
const { abs, atan, atan2, hypot, sin, cos, acos, sqrt, PI } = Math
const upper = 0.185,
  lower = 0.186,
  sole = 0.141
export function bendKnee(forward, down) {
  const d = clamp(hypot(forward, down), 0.03, upper + lower - 0.0001)
  const thigh =
    -atan2(forward, down) - acos(clamp((upper * upper + d * d - lower * lower) / (2 * upper * d), -1, 1))
  const knee = PI - acos(clamp((upper * upper + lower * lower - d * d) / (2 * upper * lower), -1, 1))
  return { thigh, knee }
}
export function runningPose(actor, direction, slope, heightAt, strike) {
  const { rig, size, base, model } = actor
  const x = base.position.x,
    y = base.position.y
  const yaw = direction * 1.44
  model.rotation.y = yaw
  actor.body.rotation.set(0, 0, 0)
  base.rotation.z = 0
  const grade = clamp(direction * slope, -0.94, 0.94)
  const length = (size * (0.73 - 0.12 * grade)) / hypot(1, slope)
  let cycle = actor.cycle
  if (!cycle || cycle.dir !== direction) {
    cycle = actor.cycle = { dir: direction, step: length, origin: x, index: 0, stamps: [null, null] }
  }
  let phase = (direction * (x - cycle.origin)) / cycle.step
  if (phase >= 1) {
    cycle.origin += direction * cycle.step
    cycle.step = length
    cycle.index++
    phase = (direction * (x - cycle.origin)) / length
  }
  const support = cycle.index % 2
  const stridePhase = ((cycle.index + phase) * 0.5 + 0.916) % 1
  const motion = sample(rig, clips.run, stridePhase)
  const stance = 0.58
  const side = (j) => (j ? 0.19 : -0.19) * cos(yaw)
  const root = cycle.origin
  const contact = (start, step, j) => {
    const anchor = start + direction * step * stance * 0.5 + size * side(j)
    const r = 0.105 * size
    const incline = atan((heightAt(anchor + r) - heightAt(anchor - r)) / (2 * r))
    return { x: anchor, y: heightAt(anchor), incline }
  }
  if (cycle.stamps[support]?.index !== cycle.index) {
    const p = contact(root, cycle.step, support)
    cycle.stamps[support] = { ...p, index: cycle.index }
    strike(p.x, p.y, direction)
  }
  const plant = cycle.stamps[support]
  const wave = sin(PI * clamp(phase / stance, 0, 1))
  const flight = sin(PI * clamp((phase - stance) / (1 - stance), 0, 1))
  let hip = 0.445 - 0.058 * wave + 0.063 * flight
  for (let j = 0; j < 2; j++) {
    const t = phase + (j === support ? 0 : 1)
    let p = cycle.stamps[j]
    if (!p) p = contact(root - direction * cycle.step, cycle.step, j)
    const swing = clamp((t - stance) / (2 - stance), 0, 1)
    const lift = sin(swing * PI)
    const next = contact(root + direction * cycle.step * (j === support ? 2 : 1), cycle.step, j)
    // The toe trails at first, then the knee lifts and the foot overtakes the hip.
    const fraction = smooth(swing)
    const px = lerp(p.x, next.x, fraction)
    const py = swing === 0 ? p.y : heightAt(px) + size * lift * (0.185 + 0.05 * cos(swing * PI))
    const pitch =
      -direction * lerp(p.incline, next.incline, fraction) + lift * (0.54 + 0.52 * cos(PI * swing))
    const forward = ((px - x) / size - side(j)) / sin(yaw) + sole * sin(pitch)
    const ankle = (py - y) / size + sole * cos(pitch)
    if (j === support && phase < stance) {
      hip = Math.min(hip, ankle + sqrt(Math.max(0.001, 0.3708 ** 2 - forward ** 2)))
    }
    const { thigh, knee } = bendKnee(forward, hip - ankle)
    rig.legs[j].rotation.set(thigh, 0, 0)
    rig.calves[j].rotation.x = knee
    rig.feet[j].rotation.x = pitch - thigh - knee
    const k = 7 + j * 7
    const sign = j ? 1 : -1
    rig.arms[j].rotation.set(
      0.065 + 0.79 * motion[k] + 0.12 * cos(PI * t),
      0,
      (motion[k + 1] - sign * 0.3) * 0.37,
    )
  }
  fitHem(rig)
  rig.body.position.y = hip - 0.512
  rig.hinge.position.y = rig.neck + rig.body.position.y + 0.017 * flight
  rig.torso.rotation.set(motion[3] * 0.28 + 0.088 * grade, 0.55 * motion[2], motion[4] * 0.92)
  rig.hinge.rotation.y = motion[5] * 0.73 - 0.16 * motion[2]
  rig.hinge.position.z = 0.078 + 0.09 * grade
  rig.hinge.rotation.x = 0.065 + 0.127 * grade + 0.021 * wave
  rig.hinge.rotation.z = 0.034 * sin(PI * (cycle.index + phase))
  actor.dark.rotation.z = plant.incline
  actor.dark.scale.x = 0.96 - 0.14 * flight
  actor.dark.position.y = 0.028
  actor.dark.position.x = 0
  return plant
}
