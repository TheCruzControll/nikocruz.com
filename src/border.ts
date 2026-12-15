import { instances } from './batches'
import * as T from 'three'
import { wind, weatherUniforms, type Weather } from './field'
import { generator } from './layout'
import { flora, instancedPlant } from './flora'
import { palette } from './garden'

const { sin, cos, pow, abs } = Math
// The grassy banks frame the email. In portrait keep the middle of the
// clearing low, with slightly uneven shoulders and nearer drifts of flowers.
export function ridge(u: number, h: number) {
  const side = pow(abs(2 * u - 1), 2.1)
  const portrait = T.MathUtils.smoothstep(h, 5.5, 8.9)
  const center = 0.231 + portrait * 0.134
  const bank = 0.177 - portrait * 0.02
  return (
    h *
    (center +
      side * bank +
      0.028 * sin(15 * u + 1.45) +
      0.015 * cos(35 * u) +
      0.007 * sin(57 * u) +
      portrait * (0.019 * cos(8 * u + 2) - 0.014 * sin(15 * u + 1.45)))
  )
}

// One tuft shares a root, a patch colour, and a preferred curvature.
// Each blade folds along its spine and twists towards the sun independently.
export function verge(w: number, h: number, weather: Weather) {
  const rand = generator(896)
  const count = Math.min(46000, Math.floor(2770 * w + 4900))
  const roots = new Float32Array(4 * count)
  const arcs = new Float32Array(4 * count)
  const tones = new Float32Array(3 * count)
  let k = 0
  while (k < count) {
    const u = rand() * 1.08 - 0.04,
      x = (u - 0.5) * w
    const depth = rand()
    const patch = 0.52 + 0.25 * sin(x * 7 + depth * 3) + 0.18 * cos(x * 4.6 - depth * 16)
    const bulb = 0.8 + 0.2 * sin(26 * x + depth * 4.5) * sin(8 * x - depth * 22)
    const height = ridge(u, h)
    const base = (height - 0.35) * (1 - depth) - 0.19 * depth + 0.06 * sin(x * 10 + 3 * depth)
    const warm = rand() < 0.038
    const len = (0.245 + 0.34 * rand()) * (0.92 + depth * 0.5) * bulb * (0.69 + height * 0.27)
    const angle =
      0.27 * sin(4.2 * x + depth * 2.2) + 0.145 * cos(10.3 * x - depth * 11) + 0.29 * (rand() - 0.5)
    const tuft = 4 + rand() * 11
    for (let i = 0; i < tuft && k < count; i++, k++) {
      const spread = rand() * 2 - 1
      const l = len * (0.65 + rand() * 0.66)
      const fold = (0.55 + rand() * 0.56) * (0.78 + 0.22 * patch)
      const tip = rand()
      const shine = fold * (1.09 - 0.235 * depth) * (0.78 + 0.37 * tip)
      const q = 4 * k,
        t = 3 * k
      roots[q] = x + 0.066 * spread
      roots[q + 1] = base + 0.035 * (rand() - 0.5)
      roots[q + 2] = depth * 0.81 + 0.09 * rand() - 0.46
      roots[q + 3] = l
      arcs[q] = (rand() * 0.009 + 0.004) * (1 + 0.38 * depth)
      arcs[q + 1] = angle + 0.23 * spread
      arcs[q + 2] = 0.58 * spread + 0.43 * (rand() - 0.5)
      arcs[q + 3] = rand() * 6.28
      tones[t] = (0.19 + 0.245 * patch + 0.122 * tip + (warm ? 0.32 : 0)) * shine
      tones[t + 1] = (0.418 + 0.22 * patch + 0.176 * tip + (warm ? 0.11 : 0)) * shine
      tones[t + 2] = (0.091 + 0.092 * tip + 0.08 * patch + (warm ? 0.12 : 0)) * shine
    }
  }
  const geo = new T.InstancedBufferGeometry()
  const pos: number[] = [],
    index: number[] = []
  // A mobile blade spans fewer pixels. Retain the central fold and taper.
  const segments = w <= 6 ? 3 : 5
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    pos.push(-1, t, 0, 0, t, 1, 1, t, 0)
    if (i)
      for (let j = 0; j < 2; j++) {
        const p = i * 3 + j
        index.push(p - 3, p - 2, p, p, p - 2, p + 1)
      }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setIndex(index)
  geo.setAttribute('root', new T.InstancedBufferAttribute(roots, 4))
  geo.setAttribute('arc', new T.InstancedBufferAttribute(arcs, 4))
  geo.setAttribute('tone', new T.InstancedBufferAttribute(tones, 3))
  geo.instanceCount = count
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: weatherUniforms(weather),
    vertexShader:
      wind +
      `
    attribute vec4 root,arc;attribute vec3 tone;
    varying vec3 c;
    void main(){
      float t=position.y;
      vec3 p=root.xyz;
      vec2 at=p.xy+vec2((arc.y+arc.z)*.56,.78)*root.w;
      vec3 hand=brush(at);
      float breeze=gust(vec3(at,p.z))*.49;
      float bend=arc.z+breeze+.95*hand.x;
      float a=arc.y+t*bend;
      float forward=sin(arc.w+t*1.9);
      float taper=arc.x*(1.-pow(t,1.74))*(.5+.5*abs(forward));
      p.xy+=root.w*t*vec2(sin(a),cos(a)*(1.-.34*hand.z*t));
      p.xy+=vec2(cos(a),-sin(a))*taper*position.x;
      p.z+=.018*forward*t+.002*position.z;
      c=tone*(vec3(.18,.24,.31)+vec3(.98,.92,.83)*pow(t,.85));
      c+=vec3(.145,.14,.062)*(.7*forward*position.x+.32*position.z)*t;
      c+=vec3(.11,.11,.046)*(hand.z+.31*abs(breeze)+.5*max(.0,-a))*t*t;
      c*=.79+.21*smoothstep(.0,.47,p.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `
      varying vec3 c;
      void main(){
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
        gl_FragColor=vec4(c+.04*grain,1.);
      }`,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  return mesh
}

// A stem, its folded leaves and a few alternating oat spikelets. Everything
// pivoting about the root stays attached to the same place as it bows.
function stem(oat: boolean, direction: number) {
  const pos: number[] = [],
    paint: number[] = [],
    indices: number[] = []
  const path = (t: number) => direction * (sin(t * 4.9) * 0.053 + 0.053 * t)
  const put = (x: number, y: number, z: number, r: number, g: number, b: number) => {
    pos.push(x, y, z)
    paint.push(r, g, b)
    return pos.length / 3 - 1
  }
  function strip(y: number, length: number, spread: number, width: number, seed: boolean) {
    for (let i = 0; i <= 7; i++) {
      const t = i / 7
      const half = width * pow(sin(Math.PI * t), 0.7)
      const v = y + length * (t + (seed ? 0 : 0.27 * sin(Math.PI * t)))
      const x = path(y) + spread * t * (0.78 + 0.22 * t)
      const light = (seed ? 0.69 : 0.45) + t * 0.47
      const z = -0.014 * t
      const a = put(x - half, v, z, 0.34 * light, 0.47 * light, 0.081 * light)
      put(x + half, v, z, (seed ? 0.99 : 0.58) * light, (seed ? 0.875 : 0.71) * light, 0.24 * light)
      if (i) indices.push(a - 2, a - 1, a + 1, a - 2, a + 1, a)
    }
  }
  for (let i = 0; i <= 24; i++) {
    const t = i / 24,
      r = (oat ? 0.0036 : 0.0085) * (1 - t * 0.52)
    const q = put(path(t) - r, t, 0, 0.12 + t * 0.26, 0.28 + 0.22 * t, 0.077)
    put(path(t) + r, t, 0, 0.24 + t * 0.46, 0.33 + t * 0.48, 0.17)
    if (i) indices.push(q - 2, q - 1, q + 1, q - 2, q + 1, q)
  }
  if (oat) {
    for (let i = 0; i < 16; i++)
      strip(0.76 + i * 0.015, 0.056, (i % 2 ? 1 : -1) * (0.029 - i * 0.00155), 0.0068, true)
  } else {
    strip(0.31, 0.287, -direction * 0.138, 0.022, false)
    strip(0.49, 0.215, direction * 0.122, 0.021, false)
    strip(0.61, 0.118, -direction * 0.11, 0.018, false)
  }
  const g = new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('paint', new T.Float32BufferAttribute(paint, 3))
  return new T.Mesh(
    g,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      vertexShader: instancedPlant,
      fragmentShader: 'varying vec3 color;void main(){gl_FragColor=vec4(color,1.);}',
    }),
  )
}
export function nursery(weather: Weather, scene: T.Scene) {
  const heads = [
    flora(0, [], weather, true, undefined, true),
    flora(1, [], weather, true, undefined, true),
    ...palette.map((color, i) =>
      flora(i, [], weather, true, new T.Color(color).convertLinearToSRGB(), true),
    ),
  ]
  const stems = [stem(true, 1), stem(true, -1), stem(false, 1), stem(false, -1)]
  // Each shape has one draw call, independent of how many stems use it.
  // Individual plants retain their hierarchy for wind, brushing and landings.
  const { prepare, start, add, finish } = instances(scene, [...stems, ...heads])
  function submit(plant: ReturnType<typeof sprig>) {
    const { root, stalk, head, base, tip } = plant
    root.updateMatrixWorld()
    add(base, stalk.matrixWorld)
    if (head) add(tip, head.matrixWorld)
  }
  function sprig(
    kind: number,
    x: number,
    y: number,
    z: number,
    length: number,
    radius: number,
    lean: number,
    phase: number,
  ) {
    const root = new T.Group()
    const oat = kind < 0
    const base = (oat ? 0 : 2) + (sin(phase) > 0 ? 1 : 0),
      tip = stems.length + kind
    const stalk = new T.Object3D()
    root.position.set(x + length * sin(lean), y - length * cos(lean), z)
    root.rotation.z = lean
    root.add(stalk)
    const head = oat ? null : new T.Object3D()
    if (head) {
      head.rotation.set(-0.47 + 0.63 * cos(phase), 0.55 * sin(phase * 6), phase)
      root.add(head)
    }
    return { root, stalk, head, base, tip, length, radius, phase, lean, x, y, age: 1, angle: 0 }
  }
  return { prepare, sprig, start, submit, finish }
}
