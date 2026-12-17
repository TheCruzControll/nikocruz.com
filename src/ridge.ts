import { skyline, layerAt } from './guys/ground.mjs'
import { view } from './edition.mjs'
import { bladeHeight, meadowUnit, wildflower } from './guys/positions.mjs'
import * as T from 'three'
import { generator } from './layout'
import { wind, weatherUniforms, type Weather } from './field'
import { nursery } from './border'
import { limits, plant } from './garden'

const { sin, cos, max, min } = Math
const { smoothstep, clamp, damp } = T.MathUtils
export type Layout = { width: number; height: number; scale: number; stacked: boolean }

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
 vec2 tip=p.xy+vec2(bend.y,.87)*foot.w*bladeHeight;
 vec3 press=brush(tip,1.5);
 float wave=gust(vec3(.77*tip,p.z));
 float a=clamp(bend.y + t*(bend.z+.6*wave + press.x*1.32),-1.32,1.32);
 vec2 tangent=vec2(sin(a),cos(a));
 vec2 normal=vec2(tangent.y,-tangent.x);
 p.xy += tangent*t*foot.w*bladeHeight * (1.-.32*press.z*t);
 p.xy += normal*position.x*bend.x*(1.-t*t);
 p.z += .027*t;
 float glint=sin(bend.w+t*1.7);
 float lit=t*t;
 tone=paint*(.931+.084*t+.014*glint*position.x)+vec3(.017,.021,.009)*lit;
 tone+=vec3(.104,.084,.028)*max(-wave,.0)*t;
 // The parted blades expose their darker roots and catch light on the tips.
 tone+=press.z*(vec3(.16,.14,.05)*lit-.22*paint*(1.-t));
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const pigment = `
uniform vec3 tint;
varying vec3 tone;
void main(){
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
 gl_FragColor=vec4(tone*tint+grain*.014,1.);
}`

function hue(u: number, d: number) {
  const undulation =
    sin(u * 12.8 + d * 4.2) * 0.63 + sin(18.6 * u + 7 * d) * 0.22 + sin(42 * u - d * 5) * 0.15
  const band = 0.5 + 0.5 * cos(d * 8.4 + 2 * undulation + 4 * u)
  const light = 0.53 + 0.19 * undulation + 0.28 * band
  const sun = 1.12 - 0.57 * d
  const amber = smoothstep(light, 0.65, 0.98) * (0.48 + 0.52 * sin(18 * u + d * 5))
  return [
    (0.201 + light * 0.444 + amber * 0.116) * sun,
    (0.5 + light * 0.333 + amber * 0.038) * sun,
    (0.112 + light * 0.125 + 0.06 * (1 - d)) * sun,
  ]
}

function hillside(layout: Layout, weather: Weather) {
  const { scale, width, height, stacked } = layout
  const w = width / scale,
    h = height / scale,
    bottom = 0
  const unit = meadowUnit({ tall: stacked, width, height, scale })
  const turf = clamp(unit * 7.6, .51 * h, h)
  // Tall phone screens add vertical space without making the legs longer.
  // Size the blades along the path to the cast and keep their brushed area.
  const pathHeight = min(1, (unit * 9.8) / turf)
  const random = generator(944)
  const ground = new T.BufferGeometry()
  const v: number[] = [],
    t: number[] = [],
    faces: number[] = []
  const columns = 136,
    rows = 24
  for (let i = 0; i <= columns; i++) {
    const u = i / columns
    const q = skyline(u, stacked)
    for (let j = 0; j <= rows; j++) {
      const d = j / rows
      const k = v.length / 3,
        b = k - rows - 1
      v.push((u - 0.5) * w, bottom + h * q * (1 - d), -2.4)
      const shade = hue(u, d)
      t.push(shade[0] * 0.907, shade[1] * 0.917, shade[2] * 0.988)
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
  // Keep the same blade budget and colors per tuft. Near the crest the
  // short blades need separate roots to keep coverage when brushed flat.
  const count = Math.floor(51300 * clamp(width / 1130, 0.43, 1.35))
  const scatter = generator(207)
  const feet = new Float32Array(4 * count),
    bends = new Float32Array(4 * count),
    colors = new Float32Array(3 * count)
  const rand = () => random() - 0.5
  const px = 1 / scale
  let k = 0
  while (k < count) {
    const u = random() * 1.07 - 0.035
    const q = skyline(u, stacked)
    const d = random() ** 1.22
    const baseY = bottom + q * h * (1 - d)
    const rootX = (u - 0.5) * w
    const tone = hue(u, d)
    const clump =
      0.82 +
      0.13 * sin(15 * rootX + 9 * d) * cos(10 * rootX - 26 * d) +
      0.08 * sin(5 * rootX - 14 * d)
    const tilt =
      0.125 * sin(4.1 * rootX + d * 5) + 0.13 * sin(9.2 * rootX - 11.9 * d) + rand() * 0.23
    const upper = 1 - smoothstep(d, .27, .72)
    const bladeScale = pathHeight + (1 - pathHeight) * smoothstep(d, .75, .92)
    const rise = stacked
      ? .0096 + .024 * d ** 2 + .031 * d ** 9
      : .0132 + .037 * d ** 2 + .021 * d ** 9
    const size = turf * (rise + .012 * upper) * clump
    const length = size * (0.78 + random() * 0.76)
    const weight = (1 + (clump - 1) * .55) * (0.965 + 0.076 * random())
    const tuft = 3 + random() * 4
    for (let j = 0; j < tuft && k < count; j++, k++) {
      const fan = rand()
      const gold = random() < 0.032
      const a = k * 4,
        c = k * 3
      feet[a] = rootX + fan * length * .42 + (scatter() - .5) * length * 1.26 * upper
      feet[a + 1] = min(q * h, baseY + length * rand() * (.38 + .85 * upper))
      feet[a + 2] = layerAt(d) + random() * 0.06
      feet[a + 3] = length * (0.61 + random() * 0.63) * bladeScale
      bends[a] =
        (0.47 + random() * 0.81) * (1 + .19 * upper) / bladeScale *
        max(0.48 * px, 0.00209 * (.46 * h + .61 * turf) * (1.03 + d * 0.51))
      bends[a + 1] = tilt + fan * 0.52
      bends[a + 2] = fan * 0.75 + 0.54 * rand()
      bends[a + 3] = random() * 6.28
      const v = weight * (0.993 + random() * 0.093)
      colors[c] = (tone[0] + (gold ? 0.162 : 0.01)) * v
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

function drift(layout: Layout) {
  const { width, height, scale, stacked } = layout
  const rand = generator(721)
  const w = width / scale,
    h = height / scale
  const points: number[] = [],
    colors: number[] = [],
    sizes: number[] = []
  const count = 48 * (stacked ? 0.57 : 1)
  for (let j = 0; j < count; j++) {
    const at = rand()
    const rise = skyline(at, stacked)
    const center = rise * (1 - rand() ** 1.34 * 0.89)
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
      const r = skyline(u, stacked)
      const y =
        center +
        (r - rise) * 0.82 +
        (0.006 + 0.065 * (rise - center)) * (rand() + rand() + rand() - 1.5)
      if (y <= 0 || y > r + 0.005) continue
      const d = 1 - y / r
      const z = layerAt(d) - .044
      const tone = 0.78 + rand() * 0.32
      points.push((u - 0.5) * w, y * h, z)
      colors.push(tint[0] * tone, tint[1] * tone, tint[2] * tone)
      sizes.push(
        1.28 *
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
    limit = 1,
    unit = 1
  const sky = (u: number) => skyline(u, tall)
  const at = (p: T.Vector2) => p.y / h <= sky(p.x / w + 0.5) + 0.026
  function visitor(index: number, u: number, v: number, seed: number, customSize?: number) {
    const rand = generator(30889 + seed)
    let radius = limit * (0.118 + rand() * 0.055)
    let reach = limit * (0.59 + rand() * 0.36)
    const x = (u - 0.5) * w,
      y = v * h
    const lean = (rand() - 0.5) * 0.45
    // Flowers planted uphill belong behind residents lower on the slope.
    const depth = clamp(1 - v / sky(u), 0, 1)
    const z = customSize === undefined ? layerAt(depth) + .03 + rand() * .025 : .08 + rand() * .1
    const phase = rand() * 6.28
    if (customSize === undefined) {
      // Newly sown flowers follow the existing meadow at the same depth.
      const bloom = wildflower({
        length: reach,
        radius: radius * (.49 + .22 * depth + .07 * sin(phase)),
        phase,
      }, unit)
      radius = bloom.radius
      reach = bloom.length
    } else radius *= customSize
    const ceiling = (tall ? 0.516 : u < 0.54 ? 0.454 : 0.81) * h
    const length = min(reach, max(0.27, ceiling - y))
    const f = sprig(
      2 + index,
      x - length * sin(lean),
      y + length * cos(lean),
      z,
      length,
      radius,
      lean,
      phase,
    )
    if (f.head) f.head.rotation.x = -0.12 - rand() * 0.46
    return f
  }
  const blooms: Stalk[] = []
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
      if (uniforms.bladeHeight) uniforms.bladeHeight.value = (s.height ?? bladeHeight) / 100
    }
    fixed = (view.doc.flowers || []).map((f, i) =>
      visitor(f.kind, f.x, sky(f.x) * (1 - f.depth), i + 300, f.size),
    )
    // Limit inspections to flowers that are actually drawn, including owner plants.
    blooms.length = 0
    for (const [i, f] of plants.entries())
      if (f.head && (i * 0.61803398875) % 1 < amount) blooms.push(f)
    blooms.push(...fixed)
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
    surfaces.push(...hillside(layout, weather), drift(layout))
    function scatter(oatChance: number) {
      const u = rand()
      const depth = .16 + rand() ** .89 * .82
      const oat = rand() < oatChance
      const radius = .032 * (1.03 + 2.27 * depth) * (.48 + rand() * .7)
      const type = oat ? -1 : rand() < .4 ? 0 : 1
      const length = .33 + rand() * .3 + depth * .53
      const lean = rand() * .64 - .32
      plants.push(sprig(type, (u-.5)*w, sky(u)*(1-depth)*h+length*cos(lean),
        layerAt(depth)-.058, length, radius, lean, rand()*6.28))
    }
    const count = tall ? 39 : 72
    for (let i = 0; i < count; i++) scatter(.41)
    // Frame the playing area with small clumps along the one horizon.
    // Leave room behind the bench and around the opening greeting.
    const firstBorder = plants.length
    const edge = [
      [.021,.036,.14, .21], [.056,.018,.086,-.09], [.191,.024,.093,-.13],
      [.265,.046,.105,-.08], [.374,-.018,.076,.29], [.451,.027,.092,-.18],
      [.606,.025,.081,.16], [.634,.061,.127,-.19], [.696,.015,.08,.2],
      [.949,.032,.104,-.13], [.979,.062,.143,.21],
    ]
    for (const [i,[u,up,r,lean]] of edge.entries()) {
      if(tall && ![0,3,5,7,8,10].includes(i))continue
      const y=sky(u)*h+up*limit*5
      plants.push(sprig(i%3===1?1:0,(u-.5)*w,y,layerAt(0)+.018,
        .86+rand()*.39,r*limit*.88,lean,i*1.39))
    }
    // Keep the established skyline and oat stems. Give each existing
    // flower a second bloom in the meadow, with its own wind and position.
    const endBorder = plants.length
    const wild = plants.filter(f => f.head).length
    for (let i = 0; i < wild; i++) scatter(0)
    // Use the same scale when restoring planted flowers after a resize.
    unit = meadowUnit({ tall, width, height, scale })
    for (const [index, f] of plants.entries()) {
      const { length, radius } = wildflower(f, unit)
      if (index >= firstBorder && index < endBorder) {
        const u = .5 + f.root.position.x / w
        const surface = sky(u) * h
        const rise = clamp((f.y - surface) * .59, -.47 * length, .36 * length)
        f.root.position.y = surface + rise - length * cos(f.lean)
      }
      f.radius = radius
      f.length = length
      f.x = f.root.position.x - f.length * sin(f.lean)
      f.y = f.root.position.y + f.length * cos(f.lean)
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
      if (f.age > 0) place(f.flower, 1 - (1 - f.age) ** 3 + 0.09 * sin(Math.PI * f.age))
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
  return { tune, sky, at, resize, sow, step, thinBlades, roots, blooms, impact }
}
