// Traits stay constant. Fatigue, goal persistence and memory change the scores.
export function decide(r, event = 'quiet', needs = {}) {
  const c = r.curiosity / 100,
    s = r.sociability / 100,
    e = r.energy / 100,
    b = r.bravery / 100
  const { tired = 0, active, avoid = [] } = needs
  const scores = {
    rest: 0.36 + tired * 0.84 + (1 - e) * 0.22,
    walk: 0.16 + e * 0.52 + c * 0.15 - tired * 0.22,
  }
  if (event === 'catch') scores.catch = 0.12 + 0.61 * s + 0.33 * e + 0.12 * b - 0.45 * tired
  if (event === 'butterfly') {
    scores.watch = 0.25 + c * 0.58 + (1 - b) * 0.18
    scores.jump =
      0.06 + c * 0.2 + b * 0.45 + e * 0.51 + (r.quirk === 'Chase butterflies' ? 0.2 : 0) - tired * 0.3
  }
  if (event === 'flower') scores.sniff = 0.19 + c * 0.91 + 0.13 * (1 - e)
  if (event === 'bird') {
    scores.duck = 0.16 + (1 - b) * 0.83
    scores.follow = 0.04 + b * 0.47 + e * 0.49
  }
  if (event === 'neighbor') {
    scores.copy = 0.18 + s * 0.86 + (r.quirk === 'Imitate' ? 0.18 : 0)
    scores.watch = 0.14 + 0.31 * c
  }
  if (r.quirk === 'Daydream' && event === 'quiet') scores.rest += 0.13
  if (active in scores) scores[active] += 0.09
  for (const k of avoid) if (k in scores && k !== 'rest') scores[k] -= 0.34
  return Object.keys(scores).reduce((a, k) => (scores[k] > scores[a] ? k : a))
}
export const response = {
  rest: 'settles into the grass',
  walk: 'keeps wandering',
  watch: 'watches it drift by',
  jump: 'jumps after it',
  sniff: 'leans in for a sniff',
  duck: 'ducks and peeks out',
  follow: 'runs after it',
  copy: 'copies a neighbor',
}
export const smooth = (x) => ((x = Math.min(1, Math.max(0, x))), x * x * (3 - 2 * x))
export const hold = (t, start, end, ease = 0.22) => smooth((t - start) / ease) * smooth((end - t) / ease)
const { sin, cos, PI, abs } = Math
// Pleats open along the travel axis as the knees separate.
export function fitHem(rig) {
  if (!rig.skirt) return
  const span = abs(sin(rig.legs[0].rotation.x) - sin(rig.legs[1].rotation.x))
  rig.skirt.scale.z = 1 + Math.min(0.36, 0.35 * span)
}
export function stride(rig, phase, weight = 1) {
  const { arms, legs, calves, feet } = rig
  for (let j = 0; j < 2; j++) {
    const a = phase + j * PI
    const leg = sin(a)
    legs[j].rotation.x = weight * (leg * 0.82 - 0.2)
    calves[j].rotation.x = weight * (0.13 + 0.97 * Math.max(0, cos(a) + 0.2))
    feet[j].rotation.x = -0.21 * weight * leg
    arms[j].rotation.x = weight * (0.21 - leg * 0.7)
  }
  fitHem(rig)
  rig.body.position.y = (0.06 * (1 - abs(cos(phase))) + 0.017) * weight
  rig.hinge.position.y = rig.neck + rig.body.position.y
}
// Joined hands, kneeling, three distinct prostrations and a slow rise.
export function waiKru(rig, time) {
  const { hinge, home, arms, legs, body, base } = rig
  const t = time % 28
  const prayer = hold(t, 0.65, 12.75, 1.14)
  const knees = hold(t, 2.05, 12.35, 1.36)
  const bow = [3.7, 6.02, 8.34].reduce((v, start) => v + hold(t, start, start + 1.99, 0.79), 0)
  const flow = hold(t, 12.05, 18.4, 1.53)
  const arc = (t - 12.05) * 1.12
  const sway = sin(arc) * flow
  const shift = 0.1 * sway
  const lower = 0.315 * knees + 0.117 * bow
  const lean = 0.087 * prayer + 0.67 * bow
  base.rotation.y = rig.yaw - 0.47 * knees + 0.32 * sway
  body.scale.y = rig.height * (1 - 0.21 * knees)
  body.position.set(shift, -lower * 0.56, 0)
  rig.torso.rotation.x = lean * 0.46
  hinge.position.set(shift * 1.45, rig.neck - lower - 0.26 * bow, 0.065 * prayer + 0.285 * bow)
  hinge.rotation.set(home.x + lean, home.y + 0.29 * sway, home.z - 0.087 * sway)
  for (let j = 0; j < 2; j++) {
    const sign = j ? 1 : -1
    legs[j].rotation.x = knees * 1.24 - (j ? 0.28 : 0) * flow
    legs[j].rotation.z = sign * (0.12 * knees + 0.16 * flow)
    // The molded gloves start in front of the chest. Turn them inwards,
    // lifting both wrists to the face before lowering them with the bow.
    arms[j].rotation.set(
      -0.35 * prayer + 0.8 * bow - flow * (0.44 + sign * 0.38 * cos(arc)),
      -sign * (0.405 * prayer - 0.32 * flow),
      -sign * 0.12 * prayer + sign * 0.24 * flow,
    )
    arms[j].position.y = 0.964 + prayer * (j ? 0.09 : -0.014) + 0.175 * flow
    arms[j].position.z = 0.02 + 0.116 * prayer + 0.07 * flow
  }
  return bow
}
export function idle(rig, t, kind, phase = 0) {
  const { base, hinge, home, arms, legs, body } = rig
  const waveTime = t < 4 ? t - 0.32 : (t - 24) % 31
  const wave = kind === 'Fashion' ? hold(waveTime, 0, 1.83, 0.36) : 0
  if (kind === 'Fashion') {
    arms[0].rotation.set(-0.44 * wave, 0.18 * wave, -wave * (2.23 + 0.261 * sin(10.6 * waveTime)))
    hinge.rotation.z = home.z + 0.042 * wave
  }
  if (kind === 'DJ') {
    const beat = 2 * PI * (t - 0.66) * 1.48
    hinge.rotation.x = home.x + (0.073 - 0.087 * cos(beat)) * (0.45 + 0.55 * hold(t % 8, 1, 7, 1))
    hinge.rotation.z = home.z + 0.022 * sin(beat * 0.5)
  }
  if (kind === 'Boh Boh') {
    const a = (t + 14) % 22
    const grooming = hold(a, 0, 2.91, 0.46)
    if (grooming > 0.6) rig.crouchedAt = t
    const rub = grooming * (0.5 + 0.5 * sin(6.3 * a))
    const paw = arms[1]
    paw.rotation.set(-grooming * 0.84 + rub * 0.22, 0.13 * grooming, 0.11 * grooming)
    paw.position.z = 0.02 + grooming * 0.204
    paw.position.y = 0.605 + 0.1 * grooming + 0.038 * rub
    hinge.rotation.x = home.x + 0.061 * grooming + 0.081 * rub
    hinge.rotation.z = home.z - 0.26 * grooming + 0.043 * rub
  }
  if (kind === 'Yuzu') hinge.position.y = rig.neck + 0.009 * sin(t * 1.24)
  if (kind === 'Tech') {
    const a = t % 9.7
    const dx =
      0.014 *
      (smooth((a - 2.6) / 0.098) - 1.85 * smooth((a - 5.88) / 0.09) + 0.85 * smooth((a - 9.41) / 0.11))
    for (const eye of rig.eyes) eye.position.x = eye.userData.x + dx
    hinge.rotation.y = home.y + (0.025 * dx) / 0.014
    arms[0].rotation.x = 0.04 * sin(t * 11) * hold(a, 0.8, 2.1)
  }
  if (kind === 'Muay Thai') waiKru(rig, t)
  const blink = hold((t + phase * 3.41) % 5.7, 2.05, 2.21, 0.078)
  for (const eye of rig.eyes) eye.scale.y = eye.userData.s * (1 - blink * 0.93)
}
// No two browsers need to agree on an actor's exact footfall.
export function perform(rig, action, t, phase = 0) {
  const { body, hinge, home, base } = rig
  const f = hold(t, 0, 1, 0.17)
  const jumping = action === 'jump'
  const crouch = jumping
    ? hold(t, 0.025, 0.29, 0.105) * 0.82 + hold(t, 0.565, 0.83, 0.112) * 0.59
    : action === 'duck' || action === 'copy'
      ? hold(t, 0.1, 0.83, 0.15)
      : 0
  const flight = Math.max(0, Math.min(1, (t - 0.208) / 0.42))
  const lift = jumping ? 4 * flight * (1 - flight) : 0
  const lean = action === 'sniff' ? f : 0,
    look = action === 'watch' ? f : 0
  const move = action === 'walk' || action === 'follow'
  const stand = rig.sitting && (move || jumping || action === 'copy') ? f : 0
  const up = 0.316 * stand
  for (const obj of rig.rest) if (obj) obj.visible = stand < 0.38
  for (const obj of rig.standing) obj.visible = stand >= 0.38
  const hop = rig.pose === 'Hop' ? 0.135 * (action === 'rest' ? 1 : 1 - f) : 0
  base.position.y = 0.534 * lift + hop
  base.rotation.z = hop * 0.867
  body.position.y = 0
  body.rotation.x = 0.18 * crouch + 0.27 * lean
  body.scale.y = rig.height * (1 - 0.255 * crouch + 0.041 * lift)
  hinge.rotation.x = home.x + 0.21 * crouch - 0.17 * look + 0.21 * lean - 0.245 * lift
  hinge.rotation.y = home.y + 0.18 * look - 0.19 * lean
  hinge.rotation.z = home.z + 0.18 * look - 0.094 * crouch
  for (let j = 0; j < 2; j++) {
    rig.legs[j].rotation.set(-0.34 * crouch, 0, (j ? 1 : -1) * 0.16 * crouch)
    rig.calves[j].rotation.x = 0.61 * crouch
    rig.arms[j].rotation.set(-0.32 * crouch, 0, (j ? 1 : -1) * 1.06 * lift)
  }
  if (move) stride(rig, phase, f * 0.72)
  else fitHem(rig)
  if (rig.outfit === 'Runner' && !rig.personal) {
    const pose = action === 'rest' ? 1 : 1 - f
    rig.legs[0].rotation.x += 0.37 * pose
    rig.calves[0].rotation.x += 0.81 * pose
    rig.legs[1].rotation.x -= 0.4 * pose
    rig.arms[0].rotation.x -= 0.53 * pose
    rig.arms[1].rotation.x += 0.99 * pose
  }
  if (action === 'copy') {
    const wait = hold(t, 0.63, 0.99, 0.095)
    hinge.rotation.z += 0.17 * wait
    rig.arms[0].rotation.z -= 0.84 * wait
    rig.arms[1].rotation.z += 0.84 * wait
  }
  if (action === 'duck') hinge.rotation.y += 0.39 * hold(t, 0.49, 0.94, 0.14)
  if (jumping) hinge.rotation.x -= 0.18 * hold(t, 0.72, 1, 0.1)
  body.position.y += up
  for (const obj of rig.standing) obj.position.y = 0.512 - up / rig.height
  hinge.position.y = rig.neck + body.position.y - 0.228 * crouch + 0.03 * lift - 0.046 * lean
  hinge.position.z = 0.21 * lean + 0.13 * crouch
  for (const eye of rig.eyes) eye.scale.y = eye.userData.s * (1 - 0.87 * hold(t, 0.61, 0.68, 0.033))
  return lift
}
