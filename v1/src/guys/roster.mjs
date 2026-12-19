import { catalog } from './kit.mjs'
const cast = catalog.map(([id, name]) => ({ id, role: id, name }))
export const original = cast.filter(c=>c.role!=='Mitzi')
export const featured = cast.filter(c=>!['Runner','DJ'].includes(c.role))
// An existing implicit seven-person arrangement can have saved placements
// without a cast array. Never strand those keys on a fresh default.
export const roster = d => d.cast ?? (d.residents?.Runner || d.residents?.DJ ? original : featured)
export const jointLimits = {
  nod: 60,
  look: 85,
  lean: 38,
  turn: 60,
  rightArm: 155,
  leftArm: 155,
  rightLeg: 75,
  leftLeg: 75,
  lift: 45,
}
export function poseAt(frames, percent) {
  let right = frames.findIndex((f) => f.at >= percent)
  if (right < 0) right = frames.length - 1
  const a = frames[Math.max(0, right - 1)],
    b = frames[right]
  const t = Math.min(1, Math.max(0, (percent - a.at) / (b.at - a.at || 1)))
  const mix = t * t * (3 - 2 * t)
  const pose = {}
  for (const key in jointLimits) pose[key] = (a[key] || 0) * (1 - mix) + (b[key] || 0) * mix
  return pose
}
