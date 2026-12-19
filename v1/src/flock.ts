import * as T from 'three'
import { butterfly } from './butterfly'
import type { Layout } from './layout'

const { sin, cos, PI } = Math
const band = (x: number) => Math.min(1, Math.max(0, x))
const ease = (x: number) => x * x * (3 - 2 * x)

// Fast, tapered wings. The tips trail the wrists during a downstroke and
// flatten into a swept silhouette during the glide.
export function swallow(scene: T.Scene, phase: number) {
  const body = new T.Group()
  const wingMaterial = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true })
  function strip(points: number[][], c: number[]) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3))
    geo.setAttribute(
      'color',
      new T.Float32BufferAttribute(
        c.flatMap((k) => new T.Color(k).toArray()),
        3,
      ),
    )
    const tris: number[] = []
    for (let i = 2; i < points.length; i++) tris.push(i - 2, i - 1, i)
    geo.setIndex(tris)
    body.add(new T.Mesh(geo, wingMaterial))
    return geo.getAttribute('position')
  }
  const dark = 0x202a42,
    chest = 0xd6c4a1
  const wings = [-1, 1].map((side) => {
    const navy = side === 1 ? 0x293854 : 0x53617a
    strip(
      [
        [-0.031, 0.002, 0],
        [-0.067, 0.018 * side, 0],
        [-0.192, 0.047 * side, 0],
      ],
      [dark, navy, dark],
    )
    return strip(
      Array.from({ length: 24 }, () => [0, 0, 0]),
      [
        navy,
        dark,
        0x88959c,
        navy,
        0x617595,
        navy,
        ...Array.from({ length: 9 }, (_, k) => [
          k < 4 ? 0x3d527a : 0x293553,
          k % 2 ? navy : 0x1c2538,
        ]).flat(),
      ],
    )
  })
  const hull = new T.SphereGeometry(0.048, 24, 16)
  const normals = hull.getAttribute('normal'),
    tones = []
  for (let i = 0; i < normals.count; i++) {
    const x = normals.getX(i),
      y = normals.getY(i)
    const tint = new T.Color(dark).lerp(new T.Color(0x657c91), band(y * 0.94 - x * 0.43))
    tint.lerp(new T.Color(x > 0.35 ? 0xbd4f2c : 0xf1d299), ease(band(-y * 2.7 - 0.64)))
    tones.push(...tint.toArray())
  }
  hull.setAttribute('color', new T.Float32BufferAttribute(tones, 3))
  const core = new T.Mesh(hull, wingMaterial)
  core.scale.set(2.12, 0.814, 0.87)
  body.add(core)
  const eye = new T.Mesh(
    new T.SphereGeometry(0.006, 8, 6),
    new T.MeshBasicMaterial({ color: 0x100e10 }),
  )
  eye.position.set(0.074, 0.011, 0.029)
  body.add(eye)
  strip(
    [
      [-0.102, 0, 0.026],
      [-0.02, -0.039, 0.032],
      [0.018, -0.015, 0.061],
      [0.074, -0.024, 0.032],
      [0.107, 0.01, 0.018],
      [0.146, 0.01, 0],
    ],
    [dark, chest, chest, 0xca6033, dark, dark],
  )
  scene.add(body)
  let launch = -20
  function bank(t: number) {
    const beat = t * 25 + phase
    const amount = 0.175 + 0.8 * ease(band(0.44 + sin(t * 3.92 + phase) * 1.24))
    const lift = sin(beat) * amount,
      tip = sin(beat - 0.86) * amount
    wings.forEach((wing, i) => {
      const sign = i ? 1 : -1
      const x = -0.013 + sign * 0.044
      const y = sign * 0.081 + 0.085 * lift
      const end = sign * 0.14 + 0.157 * tip
      const dz = sign * 0.17
      wing.setXYZ(0, 0.055, 0, 0)
      wing.setXYZ(1, -0.059, 0, 0)
      wing.setXYZ(2, 0.072 + x, y * 0.6, dz * 0.61)
      wing.setXYZ(3, -0.048 + x, y * 0.57, dz * 0.62)
      wing.setXYZ(4, 0.038 + x, y * 1.1, dz)
      wing.setXYZ(5, -0.051 + x, y, dz)
      // Nine successively shorter primaries flex behind the wrist.
      for (let j = 1; j <= 9; j++) {
        const u = j / 9
        const sweep = 0.135 * u + 0.019 * u * u
        const bow = sin(u * PI)
        const lead = 0.038 + x - sweep + 0.019 * bow
        const height = y + (end - y) * u
        const z = dz * (1 + 0.56 * u)
        wing.setXYZ(4 + 2 * j, lead, height + 0.028 * bow * lift + y * 0.1 * (1 - u), z)
        wing.setXYZ(
          5 + 2 * j,
          lead - (0.089 - 0.028 * u) * (1 - u) - bow * (j % 2 ? 0.017 : 0.004),
          height - 0.015 * bow * sign,
          z - 0.01 * bow,
        )
      }
      wing.needsUpdate = true
    })
  }
  return {
    body,
    bank,
    shoo: (t: number) => {
      launch = t
    },
    startle: (t: number) => t - launch,
  }
}

export function wildlife(scene: T.Scene, simple: boolean) {
  const blue = butterfly(),
    amber = butterfly(0xf87610),
    lemon = butterfly(0xffcd44)
  scene.add(blue.body, amber.body, lemon.body)
  const perches = [
    [-1, 0, 0],
    [3, -0.122, 0.494],
    [0, -0.02, 0.569],
    [7, 0.13, 0.524],
    [2, -0.285, 0.872],
    [4, -0.04, 0.527],
  ]
  const birds = [0, 2.35, 4.18].map((v) => swallow(scene, v))
  const guests = Array.from({ length: simple ? 3 : 5 }, () => {
    const g = butterfly()
    g.body.visible = false
    scene.add(g.body)
    return { ...g, start: -50, seed: 0, origin: new T.Vector2() }
  })
  const petals = [0x8861f6, 0xf86334, 0xff74a7, 0x148fde, 0xffb12c, 0x9f5fd9, 0xf8cd15]
  let serial = 0,
    t = 0,
    perch = 0,
    elapsed = 30,
    next = 5.8,
    spark = -50
  const from = new T.Vector3(),
    to = new T.Vector3()
  type Visit = { index: number; site: T.Vector3 }
  let visit: Visit | undefined, waiting: Visit | undefined
  function follow(index: number, site: T.Vector3) {
    // Finish the current wingbeat during a rapid series. Remember just
    // the latest destination rather than replaying every previous press.
    waiting = { index, site }
  }
  const animals = [blue, amber, lemon, ...guests, ...birds]
  function release(p: T.Vector2, pigment?: number) {
    const b = guests[serial % guests.length]
    b.seed = serial * 2.4 + Math.random() * 0.4
    b.start = t
    b.origin.copy(p)
    b.pigment.setHex(pigment ?? petals[serial % petals.length]).convertLinearToSRGB()
    serial++
    b.body.visible = true
  }
  function scatter() {
    if (elapsed < (visit ? 1.38 : 2.05)) return
    from.copy(blue.body.position)
    elapsed = 0
    next = t + 7.18 + 2.8 * cos(t)
    perch = visit ? 0 : (perch + 1) % perches.length
    visit = undefined
  }
  function hit(p: T.Vector2) {
    return animals.find(
      (b) => b.body.visible && Math.hypot(p.x - b.body.position.x, p.y - b.body.position.y) < 0.224,
    )
  }
  function touch(p: T.Vector2) {
    const critter = hit(p)
    if (!critter) return false
    if ('shoo' in critter) critter.shoo(t)
    else if (critter === blue) scatter()
    else {
      spark = t
      release(p)
    }
    return true
  }
  function step(
    layout: Layout,
    pivots: T.Group[],
    dt: number,
    pointer: T.Vector2 | null,
    animate: boolean,
    invitation: T.Vector3 | null,
    typePerch: T.Vector2,
  ) {
    const { stacked, centerY, scale, width } = layout
    const span = width / scale
    t += dt
    const near =
      pointer &&
      Math.hypot(pointer.x - blue.body.position.x, pointer.y - blue.body.position.y) < 0.31
    if (animate && waiting && (!visit || elapsed >= 1.32)) {
      from.copy(blue.body.position)
      visit = waiting
      waiting = undefined
      elapsed = 0
      next = t + 3.84
    }
    if (animate && (t > next || near)) scatter()
    const [id, x, y] = perches[perch]
    if (visit) {
      // Follow the same moving point as the leading seed. Land on the
      // outside edge of its petals so the bloom remains visible.
      const { index, site } = visit
      pivots[index].localToWorld(to.set(site.x + 0.044, site.y + 0.118, 0.28))
    } else if (id < 0) to.set(typePerch.x, typePerch.y, 0.85)
    else pivots[id].localToWorld(to.set(x, y + 0.092, 0.24))
    elapsed += dt
    const u = band(elapsed / (visit ? 1.18 : 2.04)),
      air = sin(u * PI)
    blue.body.position.lerpVectors(from, to, ease(u))
    blue.body.position.y += air * ((visit ? 0.53 : 0.89) + 0.21 * sin(13 * u) + 0.058 * sin(u * 26))
    blue.body.position.x += air * 0.15 * sin(21 * u)
    blue.body.position.z = 0.94
    blue.body.rotation.z = 0.49 + air * (Math.tanh((from.x - to.x) * 4) * 1.12 + 0.38 * sin(13 * u))
    blue.flap(0.44 + 0.31 * sin(t * 3.13) + air * 0.68 * sin(t * 32))
    // A little sulphur butterfly takes a winding route across the meadow.
    const pass = ((t + 1.5) % 13.7) / 9.4
    lemon.body.visible = pass <= 1
    lemon.body.scale.setScalar(0.67)
    lemon.body.position.set(
      span * (pass - 0.5) * 1.15 + 0.26 * sin(t * 2.14),
      (stacked ? 1.59 : 1.04) + 0.17 * sin(2.8 * t) + 0.066 * sin(t * 5.82),
      0.89,
    )
    // Dip into the right foreground before passing the growth cue.
    if (stacked)
      lemon.body.position.y +=
        0.41 * (1 - ease(band(t / 1.23))) - 1.38 * ease(band((pass - 0.54) / 0.2))
    else lemon.body.position.y -= 2.15 * ease(band((pass - 0.58) / 0.22))
    // The first sulphur alights on the poppy before it springs free.
    const approach = ease(band((t - 0.14) / 1.03)) * ease(band((2.97 - t) / 0.98))
    if (approach && invitation) {
      lemon.body.position.lerp(invitation, approach)
      lemon.body.position.y += approach * 0.205
      lemon.body.position.z = 0.86
    }
    lemon.body.rotation.z = -0.84 + 0.51 * cos(2.15 * t)
    lemon.flap(0.67 + 0.62 * sin(29 * t))
    // Leave the last letter clear for the growth cue.
    const escape = Math.exp(-Math.max(0, t - spark) * 1.7)
    const arc = t * 0.67 + 0.22 * sin(t * 1.8)
    amber.body.position.set(
      span * (stacked ? -0.32 + 0.052 * cos(arc) : 0.154 + 0.105 * cos(arc)) + 0.1 * sin(t * 4.17),
      (stacked ? 1.49 : 0.89) + 0.25 * sin(2 * arc) + 0.086 * sin(t * 4.7) + 0.46 * escape,
      1.03,
    )
    amber.body.rotation.z = 0.71 + 0.38 * sin(t * 3.2)
    amber.body.scale.setScalar(0.79)
    amber.flap(0.56 + 0.54 * sin(t * 26.24))
    for (const g of guests) {
      const life = Math.max(animate ? 0 : 0.2, t - g.start),
        f = life / 9.54
      g.body.visible = f <= 1
      if (!g.body.visible) continue
      const e = g.seed
      g.body.scale.setScalar(band(life * 5) * 0.81 * band((1 - f) * 6))
      const px =
        0.36 * sin(3.6 * life + e) +
        0.38 * sin(1.96 * life + e) +
        span * 0.42 * cos(e + life * 0.56)
      const py = (stacked ? 1.59 : 1.12) + 0.22 * cos(4.86 * life + e) + 0.15 * sin(2.07 * life)
      const k = 1 - Math.exp(-1.26 * life)
      g.body.position.set(
        T.MathUtils.lerp(g.origin.x, px, k),
        T.MathUtils.lerp(g.origin.y, py, k) + 0.31 * sin(life * 4.6) * Math.exp(-life * 0.6),
        1,
      )
      if (!stacked && Math.cos(e) < -0.41)
        g.body.position.y -= band(life * 2.67) * ease(band(px / 1.55)) * 2.19
      g.body.rotation.x = sin(e + life * 3.12) * 0.42
      g.body.rotation.z = 0.18 + 0.86 * sin(e + life * 2.27)
      g.flap(0.7 + 0.58 * cos(t * 31 + e))
    }
    birds.forEach((b, i) => {
      const time = t + (stacked ? 3.68 : 2.65)
      const k = time % 14.5
      const progress = (k - i * 0.45) / 6.6
      const d = Math.floor(time / 14.5) % 2 ? -1 : 1
      b.body.visible = progress >= 0 && progress <= 1
      if (!b.body.visible) return
      const u = b.startle(t),
        jolt = u * 5.4 * Math.exp(-u * 3.6)
      const size =
        (i === 1 ? 0.62 : i === 2 ? 0.74 : 1) *
        Math.min(stacked ? 0.87 : 1.1, centerY / 2.6 / scale) *
        (1 + 0.13 * cos(phase(i, t)))
      b.body.scale.set(size * d, size, size)
      const yTop = centerY / scale
      const ceiling = stacked ? Math.max(2.025, yTop * 0.618) : Math.max(1.04, yTop * 0.593)
      b.body.position.set(
        d * ((progress - 0.5) * (span + 1) + 0.74 * jolt),
        ceiling +
          0.18 * sin(progress * 8.8 + i * 0.86) -
          0.19 * (i === 1 ? 1 : -0.21) +
          0.69 * jolt,
        -0.48,
      )
      b.body.rotation.set(
        0.26 * sin(phase(i, t)),
        0,
        d * (0.21 * cos(progress * 10 + i * 0.87) + jolt),
      )
      b.bank(t + 0.14 * jolt)
    })
  }
  function phase(i: number, t: number) {
    return t * 1.15 + i * 3.21
  }
  return { step, release, hit, touch, follow }
}
