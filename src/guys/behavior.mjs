import { choose } from './interests.mjs'
import { loop, retarget, clips, sample } from './motion.mjs'
import { canPerform, pastime, seconds, villagePose, supportsVillageMoves } from './village-motion.mjs'
// Traits stay constant. Fatigue, goal persistence and memory change the scores.
export function decide(r, event = 'quiet', needs = {}) {
  if (r.version===3) return choose(r,event,needs)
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
  if (supportsVillageMoves(r)) {
    if (event === 'quiet') {
      const favorite = pastime(r)
      // Idle interests yield to fatigue and recent history.
      scores[favorite] = Math.max(scores[favorite] ?? 0, .83 - .66*tired - (active === favorite ? .52 : 0))
    }
    if(event === 'neighbor') scores.wave = .22+s*1.04
    if(event === 'bird') scores.surprise = .8 - Math.abs(b-.48)
  }
  if (active in scores) scores[active] += 0.09
  for (const k of avoid) if (k in scores && k !== 'rest') scores[k] -= 0.34
  return Object.keys(scores).reduce((a, k) => (scores[k] > scores[a] ? k : a))
}
export const response = {
  nod:'finishes up and nods', flourish:'tips their head and waves', check:'offers a hand', peek:'opens one eye',
  warm:'warms up', sleeve:'checks a sleeve', study:'looks closer', listen:'keeps time', sit:'takes a seat',
  nudge:'gives the ball one nudge', catch:'joins the game',
  wave: 'waves hello',
  joy: 'jumps for joy',
  surprise: 'looks startled',
  dance: 'dances a little',
  doze: 'nods off',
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
  const m = loop(rig, 'walk', (phase / (2 * PI) + 0.35) * clips.walk.seconds)
  retarget(rig, m, weight, weight)
  fitHem(rig)
}
// Three short phrases separated by long resets. Keys mark anticipation,
// extension and recoil, in seconds. Resume in guard after an interruption.
const phrases = [
  [0.95, 0.16, 0.14, 0.28, 0],
  [1.48, 0.12, 0.18, 0.32, 1],
  [3.81, 0.34, 0.24, 0.48, 2],
  [7.32, 0.17, 0.12, 0.23, 0],
  [7.75, 0.1, 0.12, 0.29, 0],
  [8.38, 0.21, 0.15, 0.38, 1],
  [10.44, 0.38, 0.26, 0.5, 3],
  [14.78, 0.19, 0.18, 0.3, 1],
]
export function shadowbox(rig, time) {
  const { hinge, home, arms, legs, body, base } = rig
  const t = time % 17
  let side = -1,
    load = 0,
    reach = 0,
    recoil = 0
  for (const [at, wind, out, back, index] of phrases) {
    const dt = t - at
    if (dt < -wind || dt >= out + back) continue
    side = index
    load = smooth(1 + dt / wind) * (1 - smooth(dt / out))
    reach = smooth(dt / out) * (1 - smooth((dt - out) / back))
    recoil = hold(dt, out, out + back, back * 0.42)
    break
  }
  // Project the captured roundhouse into the figure's much smaller reach.
  // Keep the guard independent of the source's long sweeping arms.
  const round = hold(t, 3.08, 5.58, 0.38)
  const m = round ? sample(rig, clips.roundhouse, (t - 3.08) / 2.5) : loop(rig, 'rest', time * 0.72)
  const s = round ? -1 : side % 2 ? 1 : -1
  const kick = round ? round * smooth((-m[10] + 0.08) / 1.73) : side >= 2 ? reach : 0
  const punch = side < 2 ? reach : 0
  const shift = sin(3.24 * time) * 0.026 + 0.23 * m[0]
  const settle = -0.032 + 0.009 * sin(time * 6.48) + (0.012 + 0.09 * round) * m[1] - 0.036 * load
  const turn = -s * (0.48 * punch - 0.27 * load - 0.12 * recoil) + round * (m[2] + 0.92) * 0.32
  base.rotation.y = rig.yaw - 1.14 + 0.105 * sin(time * 0.78) + 0.16 * kick * s
  body.position.set(-s * (kick * 0.115 + load * 0.028) + shift, settle, 0)
  // Advance the striking shoulder with the fist. Counter-rotation here
  // shortens the silhouette to almost nothing from the hillside camera.
  rig.torso.position.z = 0.075 * punch - 0.042 * load
  rig.torso.rotation.set(0.03 + 0.067 * punch - 0.136 * kick, turn, -s * 0.055 * load)
  hinge.position.set(
    body.position.x,
    rig.neck + settle + 0.025 * kick,
    0.127 * punch - 0.142 * kick - 0.042 * load,
  )
  hinge.rotation.set(
    home.x + 0.05 + load * 0.094 - 0.075 * kick,
    home.y + 0.24 - 0.38 * turn,
    home.z + s * (0.082 * load - 0.102 * kick) + m[4] * 0.36,
  )
  for (let j = 0; j < 2; j++) {
    const sign = j ? 1 : -1
    const leading = j === side
    const extend = leading ? punch : 0
    const prep = leading ? load : 0
    const lift = round ? (j ? 0 : kick) : j + 2 === side ? kick : 0
    const tuck = j + 2 === side ? load + 0.65 * recoil : 0
    const shoulder =
      -0.51 - 0.96 * extend + 0.32 * prep + 0.24 * kick * sign * s + 0.042 * sin(time * 4.1 + j)
    arms[j].rotation.set(
      shoulder,
      -sign * (0.065 - 0.32 * extend),
      sign * (0.22 - 0.14 * extend + 0.08 * kick),
    )
    const forearm = 1.035 + 0.48 * extend - 0.29 * prep + 0.14 * sign + 0.12 * kick
    rig.elbows[j].rotation.x = forearm - shoulder
    rig.wrists[j].rotation.set(-0.62 + 0.6 * extend + 0.08 * prep, sign * 0.13, sign * 0.06)
    // Solve the support foot in place, preserving the vertical sole through
    // every transfer. The free knee follows the captured attack and recoil.
    const lateral = sign * 0.04 - body.position.x
    const span = Math.hypot(0.371 + settle, lateral)
    const planted = 2 * Math.acos(Math.min(1, span / 0.371))
    const free = round && !j ? round * hold(t, 3.49, 5.08, 0.36) : Math.min(1, lift + tuck)
    const knee = round ? Math.max(0.045, m[12] * 0.78) : 0.11 + 0.62 * tuck
    const swing = round ? m[10] * 1.01 : -1.78 * lift - 0.89 * tuck
    const bend = planted * (1 - free) + knee * free
    legs[j].rotation.set(
      -planted * 0.5 * (1 - free) + swing * free,
      0,
      Math.atan2(lateral, 0.371 + settle) * (1 - free) + sign * 0.29 * free,
      'ZXY',
    )
    rig.calves[j].rotation.x = bend
    rig.feet[j].rotation.set((-swing - knee - 1.25 * lift) * free, 0, -legs[j].rotation.z * (1 - free))
  }
  return { side, reach }
}
export function idle(rig, t, kind, phase = 0) {
  const { hinge, home, arms, body, torso } = rig
  const time = t + phase * 0.754
  const breathe = sin(time * 2.46)
  if (kind === 'Fashion' && canPerform(rig)) {
    const cycle = t % 24
    const action = cycle < seconds.wave ? 'wave' : cycle >= 12 && cycle < 12+seconds.dance ? 'dance' : 'rest'
    const start = action === 'dance' ? 12 : 0
    villagePose(rig,action,((cycle-start)/seconds[action])%1)
    fitHem(rig)
    return
  }
  if (kind === 'Fashion') {
    const m = loop(rig, 'idle', t * 0.84)
    const waveTime = t < 4 ? t - 0.22 : (t - 24) % 31
    const wave = hold(waveTime, 0, 2.39, 0.52)
    const pulse = sin((waveTime - 0.45) * 8.78) * hold(waveTime, 0.35, 2.08, 0.24)
    const lean = hold(t % 16, 8, 13.7, 1.43)
    const glance = hold(t % 16, 9.5, 11.88, 0.42)
    torso.rotation.set(m[3] * 0.39, m[2] * 0.85 + 0.14 * wave - 0.12 * lean, m[4] + 0.046 * lean)
    torso.position.y = 0.008 * breathe
    arms[0].rotation.set(-0.61 * wave + 0.52 * m[7], 0.16 * wave, -wave * (2.05 + 0.32 * pulse))
    arms[1].rotation.x = 0.92 * m[14] - 0.14 * lean
    hinge.position.set(-0.054 * lean, rig.neck + 0.009 * breathe, 0)
    hinge.rotation.set(
      home.x + m[6] * 0.55 - 0.063 * wave,
      home.y + 0.31 * glance + m[5],
      home.z + 0.115 * wave + 0.056 * lean + 0.022 * pulse,
    )
  }
  if (kind === 'DJ') {
    const beat = 2 * PI * (t - 0.66) * 1.48
    const a = t % 14
    const groove = hold(a, 1, 6.5, 0.95) + 0.76 * hold(a, 9, 13, 0.92)
    const adjust = hold(a, 7.09, 8.46, 0.48)
    const look = hold(a, 10.6, 12.86, 0.47)
    const motion = loop(rig, 'groove', time * 0.74)
    const w = 0.13 * groove * hold((time * 0.74) % 4, 0, 4, 0.38)
    const dip = (0.5 + 0.5 * cos(beat)) * (0.014 + 0.027 * groove)
    const sway = 0.026 * sin(beat * 0.5) + w * motion[0]
    body.scale.y = rig.height * (1 - dip)
    torso.rotation.y = w * motion[2] - 0.07 * look
    torso.rotation.z = sway
    hinge.position.set(-sway, rig.neck - dip + 0.012 * sin(beat - 0.35), 0)
    hinge.rotation.set(
      home.x + 0.07 - 0.112 * cos(beat - 0.39) * (0.32 + groove * 0.68) + look * 0.24,
      home.y - 0.22 * look + 0.08 * sin(beat * 0.25),
      home.z + sway + 0.08 * adjust,
    )
    arms[0].rotation.set(-0.25 * look + 0.055 * sin(beat - 0.73), -0.11 * look, -0.07 * groove)
    arms[1].rotation.set(0.076 * adjust, 0.035 * adjust, 0.16 * adjust - sway)
    for (const shin of rig.calves) shin.rotation.x = dip * 2
  }
  if (rig.cat) {
    const sleepy = kind === 'Yuzu'
    const a = (t + 14) % 22
    const grooming = sleepy ? 0 : hold(a, 0, 3.36, 0.49)
    if (grooming > 0.6) rig.crouchedAt = t
    const rub = grooming * (0.5 + 0.5 * sin(6.3 * a))
    const stretch = sleepy ? hold(t % 29, 14.3, 17.28, 1.08) : 0
    const paw = arms[1]
    paw.rotation.set(-grooming * 0.91 + rub * 0.31, 0.16 * grooming, 0.22 * grooming)
    paw.position.z = 0.02 + grooming * 0.19 + 0.07 * stretch
    paw.position.y = 0.605 + 0.14 * grooming + 0.062 * rub
    hinge.rotation.x = home.x + 0.061 * grooming + 0.084 * rub - 0.13 * stretch
    hinge.rotation.z = home.z - 0.21 * grooming + 0.051 * rub + 0.082 * stretch
    hinge.position.y =
      rig.neck + (sleepy ? 0.014 : 0.009) * sin(time * (sleepy ? 1.5 : 2.51)) + 0.042 * stretch
    const flick = hold(time % 8.45, 1, 1.64, 0.18) * sin(19 * time)
    for (const [j, ear] of rig.ears.entries()) ear.rotation.z = flick * (j ? 0.06 : -0.22) + 0.056 * rub
    if (rig.tail) {
      rig.tail.rotation.y = (sleepy ? 0.09 : 0.27) * sin(time * 1.54) + 0.33 * stretch
      rig.tail.rotation.x = 0.11 * sin(time * 2.23) + 0.15 * grooming
    }
  }
  if (kind === 'Tech') {
    const a = t % 13.8
    const reading = hold(a, 1.4, 4.3, 0.28) - hold(a, 5.17, 8.62, 0.17)
    const type = hold(a, 0.14, 2.6, 0.36) + hold(a, 4.6, 7.4, 0.43) + hold(a, 11.9, 13.5, 0.34)
    const stretch = hold(a, 8.76, 11.65, 0.88)
    for (const eye of rig.eyes) eye.position.x = eye.userData.x + 0.022 * reading + 0.034 * stretch
    const nod = loop(rig, 'agree', a * 0.53)
    hinge.position.set(0, rig.neck + 0.042 * stretch, 0.042 * type - 0.104 * stretch)
    hinge.rotation.set(
      home.x + 0.038 * type - 0.26 * stretch + 0.08 * nod[6] * type,
      home.y + 0.068 * reading + 0.33 * stretch,
      home.z - 0.086 * stretch,
    )
    torso.position.z = -0.054 * stretch
    for (let j = 0; j < 2; j++) {
      const tap = type * Math.max(0, sin((j ? 13.7 : 17.2) * t + j * 2))
      arms[j].rotation.set(-0.049 * tap + 0.084 * stretch, 0, (j ? 1 : -1) * 0.075 * stretch)
    }
  }
  if (kind === 'Muay Thai') shadowbox(rig, t)
  const blink = hold((t + phase * 3.41) % 5.7, 2.05, 2.21, 0.078)
  for (const eye of rig.eyes) eye.scale.y = eye.userData.s * (1 - blink * 0.93)
}
function torsoBreath(rig, m, weight) {
  rig.torso.rotation.x = m[3] * 0.46 * weight
  rig.hinge.rotation.y += m[5] * 0.83 * weight
  rig.hinge.position.y += m[1] * 0.68 * weight
  if (rig.tail) rig.tail.rotation.y = weight * m[2]
}
// No two browsers need to agree on an actor's exact footfall.
export function perform(rig, action, t, phase = 0, travelPhase) {
  if(canPerform(rig)) {
    const lift = villagePose(rig, action, t, travelPhase)
    fitHem(rig)
    return lift
  }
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
    const glove = rig.elbows[j] ? 1 : 0
    rig.arms[j].rotation.set(
      -0.48 * glove - 0.32 * crouch,
      0,
      (j ? 1 : -1) * (0.21 * glove + 1.06 * lift),
    )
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
  if (move) {
    const lead = hold(t, 0, 0.38, 0.11)
    hinge.rotation.y += 0.16 * lead
    hinge.rotation.x += 0.061 * lead
  } else hinge.position.z = 0.21 * lean + 0.13 * crouch
  if (action === 'rest' && rig.personal) {
    const breathe = loop(rig, 'idle', Math.abs(phase) * 0.081)
    torsoBreath(rig, breathe, hold(t, 0, 1, 0.19))
  }
  for (const eye of rig.eyes) eye.scale.y = eye.userData.s * (1 - 0.87 * hold(t, 0.61, 0.68, 0.033))
  return lift
}
