import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { Vector3, Quaternion, AnimationMixer, LoadingManager, LoopOnce } from 'three'

// Match operations/motion.py in Three's Y-up coordinate system. Never upload
// the source, textures, external references, meshes or original skeleton.
export function loadTrack(buffer) {
  const manager = new LoadingManager()
  manager.setURLModifier(() => {
    throw Error('External assets are unsupported')
  })
  const group = new FBXLoader(manager).parse(buffer, '')
  const clip = group.animations[0]
  if (!clip || clip.duration < 0.1 || clip.duration > 30) throw Error('Invalid length')
  const bones = new Map()
  group.traverse((o) => {
    if (o.isBone) bones.set(o.name.replace(/^mixamorig[0-9_:]*/i, ''), o)
  })
  const point = (name) => bones.get(name).getWorldPosition(new Vector3())
  const side = point('LeftUpLeg').sub(point('RightUpLeg')).setY(0).normalize()
  const front = side.clone().cross(new Vector3(0, 1, 0))
  const scale = point('Head').distanceTo(point('Hips'))
  const original = bones.get('Head').getWorldQuaternion(new Quaternion()).invert()
  const mixer = new AnimationMixer(group)
  const action = mixer.clipAction(clip)
  action.clampWhenFinished = true
  action.setLoop(LoopOnce, 1).play()
  const count = Math.max(2, Math.round(clip.duration * 24)),
    samples = []
  const local = (v) => new Vector3(side.dot(v), v.y, front.dot(v))
  const between = (a, b) => local(point(b).sub(point(a))).normalize()
  const angle = Math.atan2,
    asin = (x) => Math.asin(Math.max(-1, Math.min(1, x)))
  for (let i = 0; i <= count; i++) {
    mixer.setTime((clip.duration * i) / count)
    const hip = local(point('Hips')).divideScalar(scale)
    const torso = between('Hips', 'Neck'),
      across = between('RightArm', 'LeftArm')
    const gaze = local(
      front
        .clone()
        .applyQuaternion(bones.get('Head').getWorldQuaternion(new Quaternion()).multiply(original)),
    )
    samples.push(
      hip.x,
      hip.y,
      angle(-across.z, across.x),
      angle(torso.z, torso.y),
      angle(-torso.x, torso.y),
      angle(gaze.x, gaze.z),
      -asin(gaze.y),
    )
    for (const s of ['Right', 'Left']) {
      const arm = between(s + 'Arm', s + 'ForeArm'),
        fore = between(s + 'ForeArm', s + 'Hand')
      const thigh = between(s + 'UpLeg', s + 'Leg'),
        shin = between(s + 'Leg', s + 'Foot'),
        toe = between(s + 'Foot', s + 'ToeBase')
      samples.push(
        angle(-arm.z, -arm.y),
        asin(arm.x),
        arm.angleTo(fore),
        angle(-thigh.z, -thigh.y),
        asin(thigh.x),
        thigh.angleTo(shin),
        angle(-toe.y, toe.z) - 0.6,
      )
    }
  }
  mixer.stopAllAction()
  for (const axis of [0, 1]) {
    const travel = axis ? 0 : (samples[21 * count] - samples[0]) / count
    let sum = 0
    for (let i = 0; i <= count; i++) sum += samples[21 * i + axis] -= i * travel
    for (let i = 0; i <= count; i++) samples[21 * i + axis] -= sum / (count + 1)
  }
  return { seconds: clip.duration, samples: samples.map((x) => Math.round(x * 1000)) }
}
