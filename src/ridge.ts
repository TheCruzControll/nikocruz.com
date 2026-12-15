import { view } from './edition.mjs'
import * as T from 'three'
import { generator } from './layout'
import { wind, weatherUniforms, type Weather } from './field'
import { nursery } from './border'
import { limits, plant } from './garden'

const { sin, cos, max, min } = Math
const { smoothstep, clamp, damp } = T.MathUtils
export type Layout = { width: number; height: number; scale: number; stacked: boolean }
type Bank = 'near' | 'far'

function crest(u: number, bank: Bank, tall: boolean) {
  const rough = 0.006 * sin(u * 25 + 1.43) + 0.003 * sin(44 * u + 0.15) + 0.0013 * sin(u * 92)
  if (bank === 'near')
    return max(
      0.024,
      0.277 +
        0.068 * sin((u + 0.007) * 5.45) -
        0.183 * smoothstep(u, 0.38, 0.89) +
        rough -
        (tall ? 0.038 : 0),
    )
  if (tall)
    return 0.18 + 0.315 * smoothstep(u, 0.234, 1.12) + 0.011 * sin(u * 16 + 1.2) - rough * 0.62
  return (
    0.182 +
    0.493 * smoothstep(u, 0.277, 1.074) +
    0.016 * sin(u * 15 + 1.2) +
    0.014 * sin(u * 24.1 + 0.76) -
    rough * 0.52
  )
}

const bladeVertex =
  wind +
  `
uniform float bladeHeight;
attribute vec4 foot,bend;
attribute vec3 paint;
varying vec3 tone;
void main(){
 float t=position.y;
 vec3 p=foot.xyz;
 vec2 tip=p.xy+vec2(bend.y,.87)*foot.w;
 vec3 press=brush(tip);
 float wave=gust(vec3(.77*tip,p.z));
 float a=bend.y + t*(bend.z+.6*wave + press.x*1.12);
 vec2 tangent=vec2(sin(a),cos(a));
 vec2 normal=vec2(tangent.y,-tangent.x);
 p.xy += tangent*t*foot.w*bladeHeight * (1.-.4*press.z*t);
 p.xy += normal*position.x*bend.x*(1.-t*t);
 p.z += .027*t;
 float glint=sin(bend.w+t*1.7);
 float lit=t*t;
 tone=paint*(.48+.62*t+.095*glint*position.x)+vec3(.09,.077,.035)*lit;
 tone+=vec3(.18,.137,.033)*(max(-wave,.0)+press.z)*t;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const pigment = `
uniform vec3 tint;
varying vec3 tone;
void main(){
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
 gl_FragColor=vec4(tone*tint+grain*.039,1.);
}`

function hue(u: number, d: number, near: boolean) {
  const undulation =
    sin(u * 12.8 + d * 4.2) * 0.63 + sin(18.6 * u + 7 * d) * 0.22 + sin(42 * u - d * 5) * 0.15
  const band = 0.5 + 0.5 * cos(d * 8.4 + 2 * undulation + 4 * u)
  const light = 0.53 + 0.19 * undulation + 0.28 * band
  const sun = near ? 1.02 - 0.51 * d : 1.15 - 0.34 * d
  const amber = smoothstep(light, 0.65, 0.98) * (0.48 + 0.52 * sin(18 * u + d * 5))
  return [
    ((near ? 0.172 : 0.248) + light * 0.444 + amber * 0.116) * sun,
    (0.5 + light * 0.333 + amber * 0.038) * sun,
    ((near ? 0.102 : 0.128) + light * 0.125 + 0.06 * (1 - d)) * sun,
  ]
}

function hillside(layout: Layout, bank: Bank, weather: Weather) {
  const { scale, width, height, stacked } = layout
  const w = width / scale,
    h = height / scale,
    bottom = 0
  const near = bank === 'near'
  const random = generator(near ? 944 : 3016)
  const ground = new T.BufferGeometry()
  const v: number[] = [],
    t: number[] = [],
    faces: number[] = []
  const columns = 136,
    rows = 24
  for (let i = 0; i <= columns; i++) {
    const u = i / columns
    const q = crest(u, bank, stacked)
    for (let j = 0; j <= rows; j++) {
      const d = j / rows
      const k = v.length / 3,
        b = k - rows - 1
      v.push((u - 0.5) * w, bottom + h * q * (1 - d), near ? -2.4 : -4.12)
      const shade = hue(u, d, near)
      t.push(shade[0] * 0.72, shade[1] * 0.79, shade[2] * 0.94)
      if (i && j) faces.push(b - 1, b, k, k, k - 1, b - 1)
    }
  }
  ground.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  ground.setAttribute('paint', new T.Float32BufferAttribute(t, 3))
  ground.setIndex(faces)
  const earth = new T.Mesh(
    ground,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { tint: { value: new T.Vector3(1, 1, 1) } },
      vertexShader:
        'attribute vec3 paint; varying vec3 tone; void main(){tone=paint;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader: pigment,
    }),
  )
  const count = Math.floor((near ? 44000 : 55000) * clamp(width / 1130, 0.43, 1.35))
  const feet = new Float32Array(4 * count),
    bends = new Float32Array(4 * count),
    colors = new Float32Array(3 * count)
  const rand = () => random() - 0.5
  const px = 1 / scale
  let k = 0
  while (k < count) {
    const u = near ? random() * 1.07 - 0.035 : random() * 0.65 + 0.382
    const q = crest(u, bank, stacked)
    const d = random() ** 1.22
    const baseY = bottom + q * h * (1 - d)
    if (!near && q * (1 - d) < crest(u, 'near', stacked) - 0.025) continue
    const rootX = (u - 0.5) * w
    const tone = hue(u, d, near)
    const clump =
      0.82 +
      0.13 * sin(15 * rootX + 9 * d) * cos(10 * rootX - 26 * d) +
      0.08 * sin(5 * rootX - 14 * d)
    const tilt =
      0.125 * sin(4.1 * rootX + d * 5) + 0.13 * sin(9.2 * rootX - 11.9 * d) + rand() * 0.23
    const size = h * (near ? 0.023 + 0.091 * d ** 1.46 : 0.007 + 0.048 * d ** 1.88) * clump
    const length = size * (0.78 + random() * 0.76)
    const weight = clump * (0.84 + 0.39 * random())
    const tuft = 3 + random() * 4
    for (let j = 0; j < tuft && k < count; j++, k++) {
      const fan = rand()
      const gold = random() < 0.064
      const a = k * 4,
        c = k * 3
      feet[a] = rootX + fan * length * 0.42
      feet[a + 1] = baseY + length * rand() * 0.38
      feet[a + 2] = (near ? -2.19 : -3.98) + d * 1.18 + random() * 0.06
      feet[a + 3] = length * (0.61 + random() * 0.63)
      bends[a] =
        (0.47 + random() * 0.81) *
        max(0.48 * px, (near ? 0.00125 : 0.00102) * h * (1.03 + d * 0.51))
      bends[a + 1] = tilt + fan * 0.52
      bends[a + 2] = fan * 0.75 + 0.54 * rand()
      bends[a + 3] = random() * 6.28
      const v = weight * (0.9 + random() * 0.4)
      colors[c] = (tone[0] + (gold ? 0.21 : 0.01)) * v
      colors[c + 1] = (tone[1] + (gold ? 0.078 : 0)) * v
      colors[c + 2] = (tone[2] + (gold ? 0.1 : 0)) * v
    }
  }
  const g = new T.InstancedBufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0.54, 0, 1, 0.54, 0, 0, 1, 0], 3),
  )
  g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4])
  g.setAttribute('foot', new T.InstancedBufferAttribute(feet, 4))
  g.setAttribute('bend', new T.InstancedBufferAttribute(bends, 4))
  g.setAttribute('paint', new T.InstancedBufferAttribute(colors, 3))
  g.instanceCount = count
  const grass = new T.Mesh(
    g,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: {
        ...weatherUniforms(weather),
        tint: { value: new T.Vector3(1, 1, 1) },
        bladeHeight: { value: 1 },
      },
      vertexShader: bladeVertex,
      fragmentShader: pigment,
    }),
  )
  grass.frustumCulled = false
  return [earth, grass]
}

function drift(layout: Layout, bank: Bank) {
  const { width, height, scale, stacked } = layout
  const near = bank === 'near'
  const rand = generator(near ? 721 : 336)
  const w = width / scale,
    h = height / scale
  const points: number[] = [],
    colors: number[] = [],
    sizes: number[] = []
  const count = (near ? 31 : 27) * (stacked ? 0.57 : 1)
  for (let j = 0; j < count; j++) {
    const at = near ? rand() : 0.455 + rand() * 0.56
    const rise = crest(at, bank, stacked)
    const center = rise * (1 - rand() ** 1.34 * (near ? 0.89 : 0.71))
    const orange = rand() < 0.54
    const p = rand()
    const tint = orange
      ? [1, 0.29 + rand() * 0.21, 0.027]
      : p < 0.64
        ? [1, 0.98, 0.84]
        : [1, 0.79, 0.12]
    const extent = (0.009 + rand() * 0.045) * (stacked ? 1.5 : 1)
    const heads = 2 + rand() ** 2 * 30
    for (let q = 0; q < heads; q++) {
      const u = at + extent * (rand() + rand() + rand() - 1.5) * 2
      const r = crest(u, bank, stacked)
      const y =
        center +
        (r - rise) * 0.82 +
        (0.006 + 0.065 * (rise - center)) * (rand() + rand() + rand() - 1.5)
      if (y <= 0 || y > r + 0.005 || (!near && y < crest(u, 'near', stacked))) continue
      const d = 1 - y / r
      const z = (near ? -2.01 : -3.69) + 1.19 * d
      const tone = 0.78 + rand() * 0.32
      points.push((u - 0.5) * w, y * h, z)
      colors.push(tint[0] * tone, tint[1] * tone, tint[2] * tone)
      sizes.push(
        (near ? 1.4 : 1.23) *
          (1 + 2.76 * d) *
          (0.72 + rand() * 0.93) *
          clamp(height / 800, 0.78, 1.36) *
          (stacked ? 0.74 : 1),
      )
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('tone', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('size', new T.Float32BufferAttribute(sizes, 1))
  const mat = new T.ShaderMaterial({
    uniforms: { pixel: { value: Math.min(2, devicePixelRatio) } },
    vertexShader: `attribute vec3 tone;attribute float size;uniform float pixel;varying vec3 c;void main(){
      gl_PointSize=max(1.,pixel*size);
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      c=tone;
    }`,
    fragmentShader: `varying vec3 c;void main(){
      vec2 q=gl_PointCoord-.5;
      if(dot(q,q*vec2(1.,1.6))>.25)discard;
      gl_FragColor=vec4(c*(.95-.55*q.y),1.);
    }`,
  })
  return new T.Points(geo, mat)
}

export function hills(scene: T.Scene, weather: Weather) {
  const flowers = nursery(weather, scene)
  const { sprig } = flowers
  type Stalk = ReturnType<typeof sprig>
  type Root = { index: number; u: number; v: number; age: number; seed: number; flower: Stalk }
  const roots: Root[] = [],
    plants: Stalk[] = []
  let surfaces: (T.Mesh | T.Points)[] = []
  let w = 1,
    h = 1,
    tall = false,
    sequence = 0,
    limit = 1
  const farCrest = (u: number) => crest(u, 'far', tall)
  const nearCrest = (u: number) => crest(u, 'near', tall)
  const sky = (u: number) => max(nearCrest(u), farCrest(u))
  const at = (p: T.Vector2) => p.y / h <= sky(p.x / w + 0.5) + 0.026
  function visitor(index: number, u: number, v: number, seed: number) {
    const rand = generator(30889 + seed)
    const radius = limit * (0.118 + rand() * 0.055)
    const reach = limit * (0.59 + rand() * 0.36)
    const x = (u - 0.5) * w,
      y = v * h
    const lean = (rand() - 0.5) * 0.45
    const ceiling = (tall ? 0.516 : u < 0.54 ? 0.454 : 0.81) * h
    const length = min(reach, max(0.27, ceiling - y))
    const f = sprig(
      2 + index,
      x - length * sin(lean),
      y + length * cos(lean),
      0.08 + rand() * 0.1,
      length,
      radius,
      lean,
      rand() * 6.28,
    )
    if (f.head) f.head.rotation.x = -0.12 - rand() * 0.46
    return f
  }
  let fixed: Stalk[] = []
  let amount = 1
  function tune() {
    const s = view.doc.landscape || {}
    amount = (s.flowers ?? 100) / 100
    for (const obj of surfaces) {
      const uniforms = (obj.material as T.ShaderMaterial).uniforms
      const ink = uniforms.tint?.value
      if (ink) {
        if (s.grass) {
          const c = new T.Color(s.grass).convertLinearToSRGB()
          ink.set(0.25 + c.r * 1.6, 0.25 + c.g * 1.26, 0.25 + c.b * 2.7)
        } else ink.set(1, 1, 1)
      }
      if (uniforms.bladeHeight) uniforms.bladeHeight.value = (s.height ?? 100) / 100
    }
    fixed = (view.doc.flowers || []).map((f: any, i: number) => {
      const stalk = visitor(f.kind, f.x, sky(f.x) * (1 - f.depth), i + 300)
      stalk.radius *= f.size
      return stalk
    })
  }
  function resize(layout: Layout) {
    const { width, height, scale, stacked } = layout
    w = width / scale
    h = height / scale
    tall = stacked
    limit = clamp(1.08 + (h - 7) * 0.04, 1, 1.34)
    for (const item of surfaces) {
      item.removeFromParent()
      item.geometry.dispose()
      ;(item.material as T.Material).dispose()
    }
    surfaces = []
    plants.length = 0
    const rand = generator(4221)
    for (const bank of ['far', 'near'] as const) {
      surfaces.push(...hillside(layout, bank, weather), drift(layout, bank))
      const near = bank === 'near'
      const count = (near ? 51 : 32) * (tall ? 0.53 : 1)
      for (let i = 0; i < count; i++) {
        const u = near ? rand() : 0.48 + 0.53 * rand()
        const c = crest(u, bank, tall)
        const d = rand() ** 0.84
        const offset = c * (1 - d) + (0.083 * rand() - 0.019) * (near ? 1 : 0.35)
        if (!near && offset < crest(u, 'near', tall) + 0.02) continue
        const oat = rand() < 0.42
        const z = (near ? -1.94 : -3.68) + d * 1.18
        const radius = (near ? 0.039 : 0.016) * (1.03 + 2.4 * d) * (0.48 + rand() * 0.7)
        const type = oat ? -1 : rand() < 0.4 ? 0 : 1
        const length = (near ? 0.42 : 0.19) + rand() * 0.3 + d * 0.53
        plants.push(
          sprig(
            type,
            (u - 0.5) * w,
            offset * h,
            z,
            length,
            radius,
            rand() * 0.64 - 0.32,
            rand() * 6.28,
          ),
        )
      }
    }
    const edge = [
      [0.03, 0.058, 0.155, 0.21],
      [0.19, 0.025, 0.099, -0.13],
      [0.064, 0.071, 0.124, 0.22],
      [0.274, 0.049, 0.094, -0.12],
      [0.39, -0.038, 0.135, 0.28],
      [0.66, 0.073, 0.158, 0.2],
      [0.83, 0.03, 0.108, -0.11],
      [0.93, 0.086, 0.19, -0.16],
      [0.964, 0.032, 0.082, 0.31],
    ]
    for (const [i, [u, up, r, a]] of edge.entries()) {
      const y = crest(u, 'near', tall) * h + up * h
      if (y < 0.12 || (tall && (i === 1 || i === 3 || i === 8))) continue
      plants.push(
        sprig(
          i % 3 === 1 ? 1 : 0,
          (u - 0.5) * w,
          y,
          -1.75,
          0.9 + rand() * 0.39,
          r * limit,
          a,
          i * 1.39,
        ),
      )
    }
    const ridgeFlowers = [
      [tall ? 0.723 : 0.645, 0.21, 0.084, 1, 0.19],
      [0.805, 0.24, 0.082, 1, -0.13],
      [0.861, 0.42, 0.123, 0, 0.18],
      [0.89, 0.09, 0.074, 1, -0.25],
      [0.966, 0.31, 0.092, 0, -0.15],
    ]
    for (const [i, [u, up, r, type, angle]] of ridgeFlowers.entries()) {
      if (tall && (i === 1 || i === 3)) continue
      const y = crest(u, 'far', tall) * h + up * limit
      plants.push(
        sprig(type, (u - 0.5) * w, y, -3.38, up * limit + 0.52, r * limit, angle, i * 1.7 + 0.92),
      )
    }
    for (const r of roots) {
      r.v = min(r.v, sky(r.u) - 0.024)
      r.flower = visitor(r.index, r.u, r.v, r.seed)
    }
    scene.add(...surfaces)
    flowers.prepare(plants.length + limits.name + 32)
    tune()
  }
  function thinBlades(adjust: (total: number) => number) {
    for (const { geometry } of surfaces) {
      if (geometry instanceof T.InstancedBufferGeometry)
        geometry.instanceCount = adjust(geometry.getAttribute('foot').count)
    }
  }
  function sow(u: number, v: number, delay = 0) {
    const index = [4, 5, 1, 0, 3, 6, 2][sequence++ % 7]
    let x = clamp(u, 0.035, 0.965),
      y = clamp(v, 0.057, sky(x) - 0.022)
    let best = 0
    for (let i = 0; i < 25; i++) {
      const radius = Math.sqrt(i) * 0.154
      const angle = i * 2.4 + sequence
      const nextX = clamp(u + (radius * cos(angle)) / w, 0.035, 0.965)
      const nextY = clamp(v + (radius * sin(angle)) / h, 0.055, sky(nextX) - 0.022)
      const dist = roots.reduce(
        (d, r) => min(d, Math.hypot((nextX - r.u) * w, (nextY - r.v) * h)),
        1,
      )
      if (dist > best) {
        best = dist
        x = nextX
        y = nextY
      }
      if (dist > 0.35 * limit) break
    }
    const f = visitor(index, x, y, sequence)
    if (roots.length >= limits.name) roots.shift()
    const placed = { index, u: x, v: y, age: -delay, seed: sequence, flower: f }
    roots.push(placed)
    plant(index, x, 'name', { instant: false, grouped: true })
    return placed
  }
  function step(dt: number, still: boolean) {
    const t = weather.time.value,
      hand = weather.contact
    flowers.start()
    function place(f: Stalk, lift: number) {
      const dx = f.x - hand.x,
        dy = f.y - hand.y
      const k = hand.z * (1 - smoothstep(dx * dx + dy * dy, 0.005, 0.38))
      const target = k * (clamp(dx * 1.32, -0.41, 0.41) + hand.w * 0.28)
      f.angle = still ? 0 : damp(f.angle, target, k > 0 ? 18 : 6, dt)
      f.root.rotation.z =
        f.lean + 0.054 * sin(1.15 * t + f.x * 2 + f.y) + 0.026 * sin(2.69 * t + f.phase) - f.angle
      const l = f.length * lift
      f.stalk.scale.set(min(1, l), l, 1)
      if (f.head) {
        f.head.position.set(0, l, 0.01)
        f.head.scale.setScalar(f.radius * lift)
        f.head.rotation.z = f.phase + 0.11 * sin(t * 2 + f.x) + 0.4 * f.angle
      }
      flowers.submit(f)
    }
    for (let i = 0; i < plants.length; i++)
      if ((i * 0.61803398875) % 1 < amount) place(plants[i], 1)
    for (const f of fixed) place(f, 1)
    for (const f of roots) {
      f.age = still ? 1 : min(1, f.age + dt * 2.6)
      if (f.age > 0) place(f.flower, 1 - (1 - f.age) ** 3 + 0.16 * sin(Math.PI * f.age))
    }
    flowers.finish()
  }
  function impact(x: number, y: number, strength: number) {
    for (const f of plants) disturb(f)
    for (const r of roots) disturb(r.flower)
    function disturb(f: Stalk) {
      const dx = f.x - x,
        dy = f.y - y
      const falloff = 1 - smoothstep(dx * dx + dy * dy, 0.004, 0.32)
      if (falloff > 0)
        f.angle = clamp(f.angle + Math.sign(dx || 1) * strength * 0.47 * falloff, -0.76, 0.76)
    }
  }
  return { tune, sky, nearCrest, farCrest, at, resize, sow, step, thinBlades, roots, impact }
}
