import { restAt, villagePose, seconds } from './village-motion.mjs'
import { poseAt } from './roster.mjs'
import { clips, sample, loop, retarget, transition } from './motion.mjs'
import { idle, fitHem } from './behavior.mjs'

const length = {
  Fashion: 27,
  'Boh Boh': 22,
  Yuzu: 29,
  DJ: 14,
  'Muay Thai': 17,
  Tech: 13.8,
  Runner: 5,
}
function duration(actor, move) {
  return (
    actor.directionSettings.motions?.[move]?.seconds ??
    (move === 'original'
      ? length[actor.role]
      : ({ groom: 22, stretch: 29, wave: 4, groove: 14 }[move] ?? clips[move].seconds))
  )
}
// Keep the original distance-based stride when the runner is travelling.
// The same take can be sampled in place while the owner arranges the hill.
export function performSequence(actor, elapsed, preview) {
  const { name, directionSettings: spec } = actor
  const order = spec.sequence || ['original']
  const gap = spec.pause || 0
  let t = (elapsed * (spec.speed ?? 100)) / 100
  let move = order[0]
  if (preview?.name === name) {
    move = preview.move
    t = preview.phase * duration(actor, move)
  } else if (order.length > 1 || gap) {
    const cycle = order.reduce((sum, m) => sum + duration(actor, m) + gap, 0)
    t %= cycle
    for (const clip of order) {
      const seconds = duration(actor, clip)
      if (t < seconds + gap) {
        move = t >= seconds ? 'quiet' : clip
        break
      }
      t -= seconds + gap
    }
  }
  if (actor.take !== move) {
    if (actor.take && !preview) transition(actor, 0.2)
    actor.take = move
  }
  actor.neutral()
  const custom = spec.motions?.[move]
  if (!custom) return pose(actor, move, t)
  const phase = preview?.name === name ? preview.phase : (t / custom.seconds) % 1
  if (custom.track)
    retarget(actor.rig, sample(actor.rig, custom.track, phase), 1, actor.rig.sitting ? 0 : 1)
  else if (custom.base !== 'still') pose(actor, custom.base, phase * duration(actor, custom.base))
  const offset = poseAt(custom.frames, phase * 100)
  const { hinge, base, arms, legs } = actor.rig
  const deg = Math.PI / 180
  hinge.rotation.x += offset.nod * deg
  hinge.rotation.y += offset.look * deg
  base.rotation.z += offset.lean * deg
  base.rotation.y += offset.turn * deg
  base.position.y += offset.lift / 100
  arms[0].rotation.z -= offset.rightArm * deg
  arms[1].rotation.z += offset.leftArm * deg
  legs[0].rotation.x += offset.rightLeg * deg
  legs[1].rotation.x += offset.leftLeg * deg
  fitHem(actor.rig)
}
function pose(actor, move, t) {
  const { role: name, rig } = actor
  if (move === 'quiet') return
  if (rig.modern) {
    if(move==='original')return restAt(rig,t,actor.index)
    const action=({wave:'wave',groove:'dance',walk:'walk',groom:'doze',stretch:'joy',run:'follow',agree:'wave'})[move] || 'rest'
    return villagePose(rig,action,(t/seconds[action])%1)
  }
  if (move === 'original') {
    if (name === 'Runner') move = 'run'
    else if (name === 'Muay Thai' && !rig.elbows.length) move = 'idle'
    else return idle(rig, t, name, actor.index)
  }
  if (move === 'groom' || move === 'stretch' || move === 'wave' || move === 'groove') {
    return idle(
      rig,
      move === 'wave' ? t % 4 : t,
      { groom: 'Boh Boh', stretch: 'Yuzu', wave: 'Fashion', groove: 'DJ' }[move],
      actor.index,
    )
  }
  if (rig.cat) {
    rig.hinge.rotation.z += 0.075 * Math.sin(t * 1.7)
    return
  }
  retarget(rig, loop(rig, move, t), 1, rig.sitting ? 0 : 1)
  fitHem(rig)
}
