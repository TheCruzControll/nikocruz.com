import { groundAt, layerAt } from './ground.mjs'
import { roster } from './roster.mjs'
import { ballRadius, guestSize, meadowUnit, residentUnit } from './positions.mjs'
import { strikeReach } from './encounter-pose.mjs'
import { view } from '../edition.mjs'
import { performSequence } from './performance.mjs'
import { setShadow } from './pose.mjs'
import { blend, transition } from './motion.mjs'
import * as T from 'three'
import { doll, light, loadFigures, shadow, desktop, portrait, names } from './pose.mjs'
import { runningPose } from './stride.mjs'
import { canPerform, restAt, seconds } from './village-motion.mjs'
import { cadence, seedValue } from './interests.mjs'
import { pickups, restPose } from './pickup.mjs'
import { playCatch } from './catch.mjs'
import { shadowEdge } from './footprints.mjs'
import { commons } from './commons.mjs'
import { decide, perform, hold, smooth } from './behavior.mjs'
import { residentLook, residents } from './kit.mjs'
import { tuneDaylight } from './resident.mjs'
import { events, guestList, start } from './client.mjs'
import { dialogue } from './dialogue.mjs'
import { paused } from '../motion'

const clamp = T.MathUtils.clamp
const spots = [
  [0.22, 0.79],
  [0.55, 0.28],
  [0.904, 0.749],
  [0.38, 0.79],
]
const small = [
  [0.445, 0.867],
  [0.83, 0.45],
  [0.917, 0.815],
  [0.122, 0.785],
]
const { sin, cos, PI } = Math
export async function meet(scene, dimensions, queue) {
  const people = new Map()
  const spec = (name) => view.doc.residents?.[name] || {}
  const lookFor = (id, role) => spec(id).look || residents[role] || { head: role, outfit: role }
  const cast = roster(view.doc)
  // Current residents build their own geometry. Older saved arrangements
  // and the owner view can still need the packed Runner and DJ meshes.
  const legacy = cast.some(({ id, role }) => lookFor(id, role).version !== 3)
  let figures = legacy || view.editing ? await loadFigures() : null
  let pending = false
  function ready(look) {
    if (figures || look.version === 3) return true
    if (!pending) {
      pending = true
      loadFigures().then(source => {
        figures = source
        // Re-read both lists. Guests can expire or a look can be undone
        // during the fetch. Never insert a stale copy of either.
        refresh()
        sync()
        queue()
      }, () => {
        // Leave the current residents usable. Retry on the next change.
        pending = false
      })
    }
    return false
  }
  const sun = light(scene)
  const talk = dialogue(people, dimensions, queue)
  let dims,
    clock = 0,
    away = 0,
    routeStart = 0,
    direction = 1,
    travelled = 0,
    nearby = 0
  const game = playCatch(scene, people, () => dims, talk)
  const yard = commons(scene, people, () => dims, talk, seat, follow, queue)
  view.encounters={request:yard.request,inspect:yard.inspect,visit:yard.visit}
  const hands = pickups(
    people,
    () => dims,
    talk,
    seat,
    follow,
    queue,
    yard,
    (a) => {
      game.interrupt(a)
      yard.interrupt(a)
      a.response = null
      // A pointer can start a greeting before it becomes a drag. Retire
      // it here so its exit blend cannot replace a later landing.
      a.greeting = 0
      a.hostMove = null
      if (a.name === 'Runner') {
        away = 0
        a.obscured = false
        a.button.style.pointerEvents = ''
        a.restart = true
      }
    },
  )
  function add(name, guest = null, spot = -1, role = name) {
    const config = spec(name)
    const model = doll(figures, guest?.recipe || lookFor(name, role))
    const base = new T.Group(),
      body = new T.Group(),
      dark = shadow(model.userData.rig)
    body.add(model)
    base.add(body, dark)
    scene.add(base)
    const actor = {
      name,
      role,
      index: people.size,
      directionSettings: config,
      traits: guest?.recipe || config.look || residentLook(role),
      spot,
      model,
      base,
      body,
      dark,
      guest,
      rig: model.userData.rig,
      offset: 0,
      current: 'rest',
      age: 0,
      duration: 1.7 + spot * 1.09,
      fatigue: 0.16,
      avoid: [],
      lastSeed: 0,
      phase: 0,
      dir: spot % 2 ? -1 : 1,
    }
    if (guest && !actor.rig.modern && canPerform(actor.rig) && actor.traits.sociability >= 50) {
      actor.current = 'wave'
      actor.duration = seconds.wave
    }
    people.set(name, actor)
    talk.attach(actor)
    hands.attach(actor)
  }
  for (const { id, role } of cast) add(id, null, -1, role)
  function sync() {
    const guests = guestList()
    let changed = false
    for (const [name, a] of people) {
      if (
        a.guest &&
        !guests.some(
          (g, i) =>
            g.id === name &&
            a.spot === i &&
            JSON.stringify(a.guest.recipe) === JSON.stringify(g.recipe),
        )
      ) {
        hands.detach(a)
        game.interrupt(a)
        yard.interrupt(a)
        a.response = null
        scene.remove(a.base)
        a.model.userData.dispose()
        people.delete(name)
        talk.detach(a)
        changed = true
      }
    }
    guests.forEach((g, i) => {
      if (!people.has(g.id) && ready(g.recipe)) {
        add(g.id, g, i)
        changed = true
      }
    })
    if (changed) {
      layout()
      queue()
    }
    talk.welcome()
  }
  function layout() {
    if (dims) {
      hands.settle()
      game.reset()
      yard.reset()
    }
    dims = dimensions()
    const { tall, width, height, w, h, scale } = dims
    for (const a of people.values()) {
      const { name, base, body, model, spot } = a
      let [u, d, size, turn] = (tall ? portrait : desktop)[a.guest ? 'Guest' : a.role]
      if (a.guest) {
        ;[u, d] = (tall ? small : spots)[spot]
        size = guestSize(tall, a.rig)
      }
      if (!tall && width < 1180 && name === 'DJ') d = 0.35
      if (!tall && height < 610) {
        if (name === 'Boh Boh') {
          u = 0.458
          d = 0.467
        }
        if (name === 'DJ') {
          u = 0.461
          d = 0.45
        }
        if (name === 'Fashion') d = 0.15
      }
      const offset = a.directionSettings[tall ? 'phone' : 'desktop']
      a.placed = offset?.x != null || offset?.depth != null
      if (offset) {
        u = (offset.x ?? u * 100) / 100
        d = (offset.depth ?? d * 100) / 100
        size *= (offset.size ?? 100) / 100
        if (offset.turn != null) turn = (offset.turn * PI) / 180
      }
      if ((name === 'Runner' && travelled) || a.moved) u = a.u
      if (a.moved) d = a.d
      a.neutral?.()
      a.cycle = null
      const unit = residentUnit(dims, size, a.rig)
      a.size = unit
      a.u = u
      a.d = d
      if (a.rig.modern) a.offset = 0
      a.seedU = u - a.offset
      a.seedDepth = d
      base.scale.set(unit, unit, unit * 0.26)
      body.rotation.set(0.099, turn, 0, 'YXZ')
      a.neutral = restPose(a)
      if (name === 'Runner' && travelled && !a.restart) placeRunner(a)
      else seat(a, u, d)
      if(a.rig.modern&&!view.editing)a.strikeReach=strikeReach(a,ballRadius*meadowUnit(dims))
      base.updateMatrixWorld()
      const b = new T.Box3().setFromObject(model)
      const y = (h - b.max.y) * scale
      const x = (0.5 * w + (b.min.x + b.max.x) * 0.5) * scale
      const bw = Math.max(44, Math.min((b.max.x - b.min.x) * scale, unit * scale * 1.78))
      const bh = Math.max(44, (b.max.y - b.min.y) * scale)
      a.box = { x, y, width: bw, height: bh }
      a.height = bh / scale
      a.x = x
      a.standingWidth = bw
      a.y = y
      a.sx = base.position.x
      a.sy = base.position.y
      Object.assign(a.button.style, {
        left: x - bw / 2 + 'px',
        top: y + 'px',
        width: bw + 'px',
        height: bh + 'px',
        transform: '',
      })
      // Model loading can finish between draws. Start a new rig at its
      // own idle phase so the first step continues the displayed stance.
      if (a.rig.modern && !a.motionHistory && !view.editing && !paused)
        restAt(a.rig, clock, a.index, talk.awaitingWelcome(a))
    }
    yard.layout()
    talk.position()
  }
  function seat(a, u, d) {
    // Depth orders the feet on one meadow. The screen-space horizon
    // bounds the grass, but the characters share a level walking surface.
    const lift = a.guest || a.placed ? .39 : a.rig.modern ? .138 : .07
    a.base.rotation.z = 0
    a.base.position.set((u-.5)*dims.w, groundAt(dims,u,d), layerAt(d)+lift)
    if (a.rig.modern) shadowEdge(a.dark.userData.horizon, dims, a.base)
  }
  function follow(a) {
    // A standing hit box follows the silhouette. On a shared bench, center it
    // over the seat so a neighbor's tail cannot intercept a tap on the face.
    const span = a.perch?.span
    const x = span ? dims.width / 2 + a.base.position.x * dims.scale
      : a.x + (a.base.position.x - a.sx) * dims.scale
    const width = span ? Math.max(44, span) : a.standingWidth
    const dy = (a.sy - a.base.position.y - a.body.position.y * a.size) * dims.scale
    if (a.box.x === x && a.box.y === a.y + dy && a.box.width === width) return
    if (a.box.width !== width) {
      a.box.width = width
      a.button.style.width = width + 'px'
    }
    const dx = x - a.x + (a.standingWidth - width) * .5
    a.box.x = x
    a.box.y = a.y + dy
    a.button.style.transform = 'translate3d(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px,0)'
  }
  function trail(u) {
    return dims.sky(u) * (.964 - .008 * sin(u * 8))
  }
  function route(a, u) {
    const blend = smooth((travelled - routeStart) / (a.moved ? 4.8 : 1.62))
    return T.MathUtils.lerp(dims.sky(u) * (1 - a.d), trail(u), blend)
  }
  function placeRunner(a) {
    const { w, h, sky } = dims
    const u = a.u
    const y = route(a, u)
    a.base.position.set((u-.5)*w,h*y,layerAt(1-y/sky(u))+.104)
    const obscured = u < -.08 || u > 1.08
    if (a.obscured !== obscured) {
      a.obscured = obscured
      a.button.style.pointerEvents = obscured ? 'none' : ''
    }
  }
  function runner(a, dt) {
    if (talk.holds(a) || clock < 1.95 + (a.directionSettings.pause || 0)) return
    const { w, h } = dims
    const outside = 0.103
    if (away > 0) {
      away -= dt
      if (away <= 0) {
        direction *= -1
        a.departure = clock
      }
      return
    }
    if (a.restart) {
      a.restart = false
      a.departure = clock
      routeStart = travelled
      direction = a.u > 0.91 ? -1 : 1
      a.cycle = null
    }
    const slope = ((route(a, a.u + 0.006) - route(a, a.u - 0.006)) * h) / (0.012 * w)
    // Both turns occur offstage, with no second bank to hide the runner.
    const threshold = -outside
    const edge = direction > 0 ? 1.103 - a.u : a.u - threshold
    const departure = clock - (a.departure ?? 1.95)
    const cruise = (0.66 + 0.34 * smooth(departure / 0.72)) * (0.66 + 0.34 * smooth(edge / 0.087))
    const speed = (cruise * 2.34) / (1 + 0.28 * direction * clamp(slope, -1, 1))
    const dist = (dt * a.size * speed * (a.directionSettings.speed ?? 100)) / 100
    travelled += dist / a.size
    a.u += (dist * direction) / w / Math.hypot(1, slope)
    if (direction > 0 ? a.u > 1 + outside : a.u < threshold) away = 1.9
    placeRunner(a)
    if (!a.obscured && a.u > -0.08 && a.u < 1.08) {
      runningPose(
        a,
        direction,
        slope,
        (x) => route(a, x / w + 0.5) * h,
        (x, y, dir) => dims.impact(x, y, 0.84, dir),
      )
    } else a.cycle = null
    follow(a)
  }
  function returnRunner() {
    const a = people.get('Runner')
    if (!a) return
    if (a.obscured || a.box.x < a.box.width * 0.5 || a.box.x > dims.width - a.box.width * 0.5) {
      a.u = (dims.tall ? portrait : desktop).Runner[0]
      away = 0
      direction = 1
      a.cycle = null
      placeRunner(a)
      follow(a)
      queue()
    }
  }
  function live(a, dt) {
    if (talk.holds(a)) {
      if(canPerform(a.rig)){
        if(!a.greeting) transition(a,.15)
        a.greeting = (a.greeting || 0) + dt
        a.neutral()
        const greet = a.traits.sociability > 40 ? 'wave' : 'surprise'
        if (a.greeting < seconds[greet]) perform(a.rig,greet,a.greeting/seconds[greet])
        else perform(a.rig,'rest',((a.greeting-seconds[greet])/seconds.rest)%1)
      }
      return
    }
    if (a.greeting) {
      a.greeting = 0
      transition(a,.21)
    }
    const { w, h, sky, birds, visitors, roots } = dims
    const recipe = a.guest.recipe
    a.age += dt
    if (a.age >= a.duration) {
      const close = roots.findLast(
        (b) => b.age > 0 && b.seed > a.lastSeed && Math.abs(a.u - b.u) < 0.128,
      )
      const flying = birds.find(
        (b) => b.body.visible && Math.abs(b.body.position.x / w + 0.5 - a.u) < 0.19,
      )
      const twin = [...people.values()].find(
        (b) =>
          b !== a &&
          Math.abs(b.u - a.u) < 0.34 &&
          clock - b.rig.crouchedAt < 3 &&
          b.rig.crouchedAt > (a.copiedAt ?? 0),
      )
      const wing = visitors.find(
        (b) =>
          b.body.visible &&
          !(clock < b.busyUntil) &&
          Math.abs(b.body.position.x / w + 0.5 - a.u) < 0.23,
      )
      const signal = close
        ? 'flower'
        : twin
          ? 'neighbor'
          : flying
            ? 'bird'
            : wing
              ? 'butterfly'
              : 'quiet'
      const next = decide(recipe, signal, { active: a.current, avoid: a.avoid, tired: a.fatigue })
      a.age = 0
      a.phase++
      a.duration =
        next === 'rest'
          ? 2.9
          : next === 'walk'
            ? 2.32
            : next === 'follow'
              ? 1.32
              : next === 'jump'
                ? 1.64
                : 1.89
      if(canPerform(a.rig)) a.duration = seconds[next] ?? a.duration
      a.avoid = [a.current, ...a.avoid].slice(0, 2)
      if (a.current !== next) transition(a, 0.21)
      a.current = next
      a.fatigue = clamp(a.fatigue + (next === 'rest' ? -0.53 : 0.22), 0, 1)
      if (close) a.lastSeed = close.seed
      a.bloom = next === 'sniff' ? close : null
      if (twin && signal === 'neighbor') a.copiedAt = clock
      a.dst = 0
      a.pace = 0
      if (next === 'walk' || next === 'follow') {
        const target = flying || wing
        if (next === 'follow' && target) a.dir = Math.sign(target.body.scale.x) || a.dir
        else if (Math.abs(a.offset) > 0.055) a.dir = -Math.sign(a.offset)
        if (a.u < 0.12 || a.u > 0.88) a.dir = a.u < 0.5 ? 1 : -1
        a.dst = a.dir * 0.078
      }
      if (a.bloom) a.dst = clamp(a.bloom.u - a.u, -0.052, 0.052)
      a.wing = next === 'jump' ? wing : null
      if (a.wing) a.wing.busyUntil = clock + a.duration
    }
    const t = a.age / a.duration
    const walk = a.current === 'walk' || a.current === 'follow'
    const rest = recipe.quirk === 'Sit halfway' && walk && a.current !== 'follow'
    const distance = rest && t > 0.47 ? 0 : (((a.dst || 0) * dt) / a.duration) * hold(t, 0, 1, 0.12)
    const nextOffset = clamp(a.offset + distance, -0.097, 0.097)
    // A half cycle covers one stride, projected along the character's heading.
    if(walk && canPerform(a.rig)) {
      const stepLength = a.current === 'follow' ? .336 : .298
      a.pace += Math.abs(nextOffset-a.offset)*w*PI / (a.size*stepLength*Math.sin(.98))
    }
    a.offset = nextOffset
    a.u = clamp(a.seedU + a.offset, 0.064, 0.939)
    const step = rest ? Math.min(1, t * 2) : t
    const yaw = a.model.rotation.y
    a.neutral()
    a.model.rotation.y = yaw
    const jumping = perform(
      a.rig,
      a.current,
      step,
      a.current === 'follow' ? step * PI * 3 : a.age * 9.4,
      a.pace,
    )
    if ((a.current === 'jump' && t < 0.23) || (a.current === 'duck' && t < 0.46))
      a.rig.crouchedAt = clock
    if (rest && t > 0.48) {
      const sit = hold(t, 0.48, 1, 0.14)
      a.rig.body.scale.y *= 1 - 0.23 * sit
      a.rig.hinge.position.y -= 0.223 * sit
    }
    a.model.rotation.y = T.MathUtils.damp(
      a.model.rotation.y,
      walk && step < 0.95 ? a.dir * (canPerform(a.rig) ? .98 : .78) : a.rig.yaw,
      9,
      dt,
    )
    a.dark.scale.x = 1 - 0.31 * jumping
    if (a.current === 'sniff' && a.bloom) {
      const f = a.bloom.flower
      const reach = hold(t, 0.2, 0.95, 0.24)
      f.angle += 4.44 * dt * reach * clamp(((a.u - a.bloom.u) * w) / 0.42, -1, 1)
      f.angle = clamp(f.angle, -0.65, 0.65)
    }
    if (a.current === 'jump' && a.wing) {
      const land = hold(t, 0.36, 1, 0.2)
      const crown = a.size * (a.rig.neck + (1.29 * recipe.headSize) / 100)
      const reach = hold(t, 0, 0.61, 0.25)
      a.wing.body.position.lerp(
        nearby.set(
          (a.u - 0.5) * w + a.size * (0.23 + 0.72 * reach),
          sky(a.u) * h * (1 - a.d) + crown + a.size * reach,
          -0.1,
        ),
        land,
      )
    }
    seat(a, a.u, a.d)
    follow(a)
  }
  // Older rigs use their original clips. The live cast and current
  // guests share the same event handling in the commons.
  let after = 4.7
  function notice() {
    if (clock < after) return
    const { w, roots, visitors, birds } = dims
    after = clock + 0.81
    const turn = Math.floor(clock / 3)
    const legacy=[...people.values()].filter(a=>!a.guest&&!a.rig.modern&&a.role!=='Runner')
    legacy.sort((a,b)=>seedValue(37*turn+a.index)-seedValue(37*turn+b.index))
    for (const a of legacy) {
      if (
        !a ||
        a.directionSettings.react === false ||
        a.play ||
        a.catching ||
        talk.holds(a) ||
        a.response || a.perch || a.encounter ||
        clock < a.quietUntil
      )
        continue
      const flower = roots.findLast(
        (f) => f.age > 0.3 && f.seed > a.lastSeed && Math.abs(a.u - f.u) * w < a.size * 1.8,
      )
      const wing = visitors.find(
        (b) =>
          b.body.visible &&
          !(clock < b.busyUntil) &&
          Math.abs(b.body.position.x - a.base.position.x) < a.size * 1.44,
      )
      const bird = birds.find(
        (b) => b.body.visible && Math.abs(b.body.position.x - a.base.position.x) < a.size * 1.75,
      )
      const event = flower ? 'flower' : wing ? 'butterfly' : bird ? 'bird' : null
      if (!event) continue
      const action = decide(a.traits, event, { tired: a.fatigue, avoid: a.avoid })
      if (flower) a.lastSeed = flower.seed
      if (action === 'rest' || action === 'walk') {
        a.fatigue *= 0.3
        continue
      }
      const u = flower ? flower.u : (wing || bird).body.position.x / w + 0.5
      const kind = action === 'follow' || (action === 'jump' && a.rig.sitting) ? 'watch' : action
      transition(a)
      a.response = { kind, u, flower, at: clock }
      a.avoid = [action]
      a.fatigue = clamp(a.fatigue + 0.14, 0, 1)
      a.quietUntil = clock + 11 + a.index
      after = clock + 4.7
      break
    }
  }
  function respond(a, dt) {
    const { kind, u, flower, at } = a.response
    const t = (clock - at) / 1.59
    a.neutral()
    if (t >= 1 || talk.holds(a)) {
      a.response = null
      transition(a)
      return
    }
    const jump = perform(a.rig, kind, t)
    const lean = hold(t, 0, 1, 0.29)
    const face = Math.sign(u - a.u)
    a.rig.hinge.rotation.y = a.rig.home.y + 0.34 * lean * face
    a.rig.hinge.rotation.z += 0.095 * face * lean
    a.dark.scale.x = 1 - 0.34 * jump
    if (kind === 'sniff' && flower) {
      flower.flower.angle = clamp(flower.flower.angle - face * lean * dt * 2.1, -0.61, 0.61)
      a.rig.hinge.position.x = face * 0.16 * lean
    }
  }
  nearby = new T.Vector3()
  function step(dt) {
    if (!dt || paused) {
      if(paused)yard.still()
      const subject = people.get(view.audition?.name)
      if (view.editing && subject) performSequence(subject, 0, view.audition)
      return
    }
    clock += dt
    yard.step(dt)
    if (!view.editing) notice()
    for (const a of people.values()) {
      // A new task consumes the brief glance. Never replay it after the task.
      if(a.notice&&(a.play||a.catching||a.response||a.encounter||a.perch||talk.holds(a)))a.notice=null
      if (hands.step(a, dt)) {
        if (a.name === 'Muay Thai') a.restartAt = clock
        blend(a, dt)
        continue
      }
      if (a.catching) continue
      if (a.rig.modern && !a.perch && !a.encounter && talk.holds(a) && !view.editing &&
          (!a.directionSettings.sequence||a.directionSettings.sequence.join()==='original') && a.directionSettings.react!==false) {
        // An open welcome isn't a conversation yet. Start the gesture
        // clock on the visitor's first advance, even after a long wait.
        if (talk.awaitingWelcome(a)) {
          a.neutral()
          restAt(a.rig, clock, a.index, true)
          blend(a, dt)
          continue
        }
        if (!a.greeting) {
          transition(a,.18)
          a.greet=decide(a.traits,'neighbor',{familiar:a.visits,seed:a.index})
        }
        a.greeting=(a.greeting||0)+dt
        const age=a.greeting-cadence(a.traits,a.visits)
        const check=(age-6.32)%21.67
        const move=age>0&&age<seconds[a.greet]?a.greet:
          a.traits.hobby==='Fashion'&&check>0&&check<seconds.sleeve?'sleeve':null
        if(move!==(a.hostMove??null))transition(a,.31)
        a.hostMove=move
        a.neutral()
        if(a.hostMove)perform(a.rig,a.hostMove,(a.hostMove==='sleeve'?check:age)/seconds[a.hostMove])
        else restAt(a.rig,clock,a.index)
        blend(a,dt)
        continue
      }
      if(a.rig.modern&&a.greeting){a.greeting=0;a.hostMove=null;transition(a,.18)}
      if (yard.pose(a)) {
        blend(a,dt)
        continue
      }
      if (a.rig.modern && a.guest) {
        a.neutral()
        restAt(a.rig,clock,a.index)
      } else if (a.guest) live(a, dt)
      else if (
        a.name === 'Runner' &&
        !view.editing &&
        (!a.directionSettings.sequence || a.directionSettings.sequence.join() === 'original')
      )
        runner(a, dt)
      else if (!a.rig.modern && a.response) respond(a, dt)
      else {
        performSequence(a, clock - (a.restartAt || 0), view.audition)
      }
      blend(a, dt)
      if (a.notice) {
        const glance = a.notice
        glance.age += dt
        a.rig.hinge.rotation.y =
          a.rig.home.y + Math.sign(glance.u - a.u) * 0.34 * hold(glance.age, 0, 1.1, 0.28)
        if (glance.age > 1.1) a.notice = null
      }
    }
    if (!view.editing) game.step(dt)
  }
  function retune() {
    tuneDaylight(view.doc.landscape)
    sun.intensity = (2.49 * (view.doc.landscape?.sun ?? 100)) / 100
    setShadow((view.doc.landscape?.shade ?? 100) / 100)
  }
  function refresh() {
    retune()
    if (!view.editing && !view.visiting) return
    let reposition = false
    for (const a of people.values()) {
      if (a.guest) continue
      const next = spec(a.name),
        previous = a.directionSettings
      if (JSON.stringify(next) === JSON.stringify(previous)) continue
      const look = lookFor(a.name, a.role)
      if (!ready(look)) continue
      a.directionSettings = structuredClone(next)
      a.traits = next.look || residentLook(a.role)
      const changed = (key) => JSON.stringify(next[key]) !== JSON.stringify(previous[key])
      if (changed('look')) {
        a.neutral?.()
        a.body.remove(a.model)
        a.model.userData.dispose()
        a.model = doll(figures, look)
        a.rig = a.model.userData.rig
        // The velocity samples are keyed by joints from the old model.
        a.motionHistory = null
        a.base.remove(a.dark)
        a.dark = shadow(a.rig)
        a.base.add(a.dark)
        a.body.add(a.model)
        a.neutral = null
        a.fade = null
        reposition = true
      }
      if (changed('sequence') || changed('look') || changed('motions')) {
        a.restartAt = clock
        a.take = null
        if (a.name === 'Runner' && changed('sequence')) {
          travelled = 0
          away = 0
          direction = 1
          a.obscured = false
          a.moved = false
          a.button.style.pointerEvents = ''
          a.cycle = null
          reposition = true
        }
      }
      if (changed('desktop') || changed('phone')) reposition = true
    }
    if (reposition) layout()
  }
  retune()
  layout()
  talk.ready(returnRunner)
  events.addEventListener('change', sync)
  start()
  queue()
  const runnerBody = people.get('Runner')
  return {
    layout,
    refresh,
    step,
    passingCue(u) {
      // Hide the planting hint while carrying, or while a resident's
      // silhouette crosses it. Hit boxes already follow the rendered rig.
      const x = u*dims.width, y = (1-dims.sky(u))*dims.height - (dims.tall?15:26)
      for(const a of people.values()){
        if(a.play || a.perch?.drop)return true
        const b=a.box
        if(!b||a.obscured)continue
        const width=clamp(dims.width*.067,80,132)
        if(b.x+b.width/2>x-width*(dims.tall?1.08:.77) && b.x-b.width/2<x+width*(dims.tall?.08:.42)
          && b.y<y+9 && b.y+b.height>y-width*.69)return true
      }
      if (!runnerBody) return false
      const gap = runnerBody.u - u
      return clock > 1.69 && gap > -(dims.tall ? 0.305 : 0.12) && gap < (dims.tall ? 0.085 : 0.074)
    },
  }
}
