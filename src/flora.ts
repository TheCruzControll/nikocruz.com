import * as T from 'three'
import { generator } from './layout'
import { type Root, type Weather, wind, weatherUniforms } from './field'

// Parametric wildflowers. Every vertex carries the point that anchors its stem.
export function flora(
  index: number,
  seeds: Root[],
  weather: Weather,
  big = false,
  planted?: T.Color,
  flowerHead = false,
) {
  const cream = new T.Color(1, 1, 0.93)
  const random = generator(641 + index * 517)
  const xyz: number[] = [],
    base: number[] = [],
    paint: number[] = [],
    faces: number[] = [],
    flex: number[] = []
  let anchor = new T.Vector3(),
    stalk = 0
  const leaf = [0.42, 0.53, 0.09],
    white = [1, 0.988, 0.913],
    orange = [1, 0.345, 0.021],
    honey = [1, 0.637, 0.076]
  function vertex(p: T.Vector3, tone: number[], light = 1, weight = 1) {
    xyz.push(p.x, p.y, p.z)
    if (!flowerHead) base.push(anchor.x, anchor.y, anchor.z)
    paint.push(tone[0] * light, tone[1] * light, tone[2] * light)
    if (!flowerHead) flex.push(stalk * weight)
    return xyz.length / 3 - 1
  }
  function quad(a: number, b: number, c: number, d: number) {
    faces.push(a, b, d, a, d, c)
  }
  function stem(end: T.Vector3, width: number) {
    const path = end.clone().sub(anchor)
    const side = new T.Vector3(-path.y, path.x, 0).normalize()
    for (let i = 0; i <= 4; i++) {
      const t = i / 4
      const p = anchor
        .clone()
        .lerp(end, t)
        .addScaledVector(side, 0.008 * Math.sin(Math.PI * t))
      const q = vertex(p.clone().addScaledVector(side, -width), leaf, 0.31 + 0.63 * t, t * t)
      vertex(p.addScaledVector(side, width), leaf, 0.5 + 0.77 * t, t * t)
      if (i) quad(q - 2, q - 1, q, q + 1)
    }
  }
  function flower(center: T.Vector3, dir: T.Vector3, size: number, isOrange: boolean) {
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), dir)
    // vertex() copies the coordinates immediately, so one scratch vector
    // suffices for the entire flower.
    const point = new T.Vector3()
    const local = (x: number, y: number, z: number) =>
      point
        .set(x * size, y * size, z * size)
        .applyQuaternion(q)
        .add(center)
    // Alternate open cups, narrow rays and notched cosmos petals.
    const visitor = !!planted
    const rays = visitor && (index === 1 || index === 5 || index === 6)
    const darkEye = visitor && (index === 2 || index === 4 || index === 6)
    const petals = visitor
      ? [5, 13, 8, 5, 5, 12, 10][index]
      : flowerHead && index !== 0
        ? 14
        : big
          ? 9
          : isOrange
            ? 5
            : 8
    const rotation = random() * Math.PI * 2
    // Meadow blooms are much smaller than the poppy dot. Keep a folded
    // cross-section and silhouette, spend fine tessellation on the dot.
    const rows = flowerHead ? (visitor ? 10 : 8) : big ? 18 : 4,
      cols = flowerHead ? (visitor ? 8 : 6) : big ? 14 : 4
    const color = isOrange ? orange : white
    for (let p = 0; p < petals; p++) {
      const theta = rotation + (p * 2 * Math.PI) / petals
      const length = visitor ? 0.8 + 0.26 * random() : 0.89 + 0.16 * random(),
        curl = (random() - 0.3) * 0.4
      for (let i = 0; i <= rows; i++) {
        const t = flowerHead ? 0.5 - 0.5 * Math.cos((i / rows) * Math.PI) : i / rows
        const rowColor = planted
          ?.clone()
          .lerp(cream, (index === 3 ? 0.57 * (1 - t) ** 1.5 : 0) + 0.13 * t ** 4)
          .multiplyScalar(0.69 + 0.45 * t)
          .toArray()
        const flare = Math.sin(Math.PI * t) ** (rays ? 0.6 : big ? 0.39 : 0.55)
        for (let j = 0; j <= cols; j++) {
          const v = (2 * j) / cols - 1
          const a =
            theta +
            v *
              (planted
                ? (rays ? 2.48 : 3.07) / petals
                : flowerHead && !isOrange
                  ? 0.188
                  : big
                    ? 0.46
                    : isOrange
                      ? 0.83
                      : 0.296) *
              flare *
              (1.36 - 0.49 * t)
          const rib = Math.cos(v * 8 + theta + 0.7 * t)
          const split = visitor && index === 2 ? 0.065 * Math.exp(-14 * v * v) * t ** 7 : 0
          const radius = 0.137 + length * t + 0.013 * Math.sin(v * 10 + theta * 2) * t - split
          const z =
            0.11 * (1 - t) +
            (0.11 + curl) * t * t +
            0.134 * v * v * flare +
            0.044 * v +
            0.03 * Math.sin(5 * v + theta) * t +
            (visitor
              ? 0.024 * rib * t + (rays ? -0.16 : 0.08) * t ** 2 + 0.06 * Math.cos(theta * 3) * t
              : 0)
          const light =
            0.75 +
            0.23 * t +
            0.13 * Math.sin(a) +
            0.07 * Math.cos(theta * 5 + v * 3) -
            0.043 * Math.cos(12 * v) +
            (visitor
              ? 0.075 * rib +
                0.105 * (1 - v * v) +
                0.12 * Math.sin(theta * 2.7) -
                0.18 * (1 - t) ** 3
              : 0)
          const shade =
            rowColor ??
            (isOrange
              ? [1.16, 0.2 + 0.3 * t + 0.035 * Math.sin(21 * v + p), 0.012 + 0.045 * t]
              : color)
          const k = vertex(local(Math.cos(a) * radius, Math.sin(a) * radius, z), shade, light)
          if (i && j) quad(k - cols - 2, k - cols - 1, k - 1, k)
        }
      }
    }
    const steps = flowerHead ? 16 : big ? 48 : 9
    const circle = flowerHead ? 4 : big ? 9 : 3
    for (let i = 0; i <= circle; i++) {
      const t = i / circle
      for (let j = 0; j <= steps; j++) {
        const a = (j / steps) * Math.PI * 2,
          r = t * (isOrange ? 0.269 : visitor ? (rays ? 0.247 : 0.205) : 0.34)
        const k = vertex(
          local(r * Math.cos(a), r * Math.sin(a), 0.218 + 0.152 * Math.sqrt(1 - t * t)),
          isOrange || darkEye ? [0.327, 0.103, 0.012] : honey,
          1 + 0.3 * Math.sin(a) * t,
        )
        if (i && j) quad(k - steps - 2, k - steps - 1, k - 1, k)
      }
    }
    const grains = visitor ? 85 : flowerHead ? 48 : 420
    const disc = visitor ? (rays ? 0.265 : 0.218) : 0.296
    if (big)
      for (let i = 0; i < grains; i++) {
        const a = i * 2.39996,
          r = 0.995 * disc * Math.sqrt(i / grains),
          z = 0.27 + 0.163 * Math.sqrt(1 - (r / disc) ** 2) + 0.046 * random()
        const x = r * Math.cos(a),
          y = r * Math.sin(a)
        const shade =
          darkEye && r < disc * 0.78
            ? [0.187, 0.071, 0.033]
            : isOrange && r < 0.121
              ? [0.28, 0.15, 0.03]
              : random() < 0.32
                ? [1, 0.44, 0.02]
                : honey
        const k = vertex(local(x, y, z), shade, 1.1)
        for (let j = 0; j <= 5; j++) {
          const b = (j / 5) * Math.PI * 2
          vertex(
            local(x + 0.023 * Math.cos(b), y + 0.023 * Math.sin(b), z - 0.029),
            shade,
            0.67 + 0.24 * Math.sin(b),
          )
          if (j) faces.push(k, k + j, k + j + 1)
        }
      }
  }
  if (flowerHead) {
    flower(anchor, new T.Vector3(0, 0, 1), 1, !planted && index === 0)
  } else if (planted) {
    // A single rooted spray. Reuse the mesh for each visitor planting this variety.
    for (let k = 0; k < 3; k++) {
      const tip = new T.Vector3([0, -0.09, 0.098][k], [0.067, -0.008, 0.038][k], 0.112 - 0.027 * k)
      stalk = 0.043
      stem(tip, 0.004)
      flower(
        tip,
        new T.Vector3(k === 1 ? -0.4 : 0.21, k ? 0.34 : 0.13, 1).normalize(),
        k ? 0.035 : 0.083,
        false,
      )
    }
  } else if (big) {
    anchor.set(0, 0, 0.035)
    flower(anchor, new T.Vector3(-0.18, 0.16, 1).normalize(), 0.231, true)
  } else {
    const find = (x: number, y: number, z: number) => {
      let best = seeds[0],
        dist = 10
      for (const s of seeds) {
        const d =
          (x - s.p.x) ** 2 + (y - s.p.y) ** 2 + (z - s.p.z) ** 2 + Math.max(0, -s.n.y) * 0.018
        if (d < dist) {
          dist = d
          best = s
        }
      }
      return best
    }
    const sites = [
      [
        [-0.3, 0.68, 0.14],
        [0.2, 0.894, 0.15],
      ],
      [[0.07, 0.372, 0.15]],
      [
        [-0.35, 1.19, 0.137],
        [0.224, 0.8, 0.17],
        [0.196, 0.28, 0.148],
      ],
      [
        [-0.316, 0.3, 0.13],
        [0.24, 0.77, 0.15],
      ],
      [
        [-0.17, 0.845, 0.16],
        [-0.16, 0.214, 0.17],
      ],
      [[-0.07, 0.81, 0.16]],
      [
        [0.29, 0.59, 0.158],
        [-0.12, 0.146, 0.145],
      ],
      [
        [-0.144, 0.811, 0.15],
        [0.228, 0.19, 0.138],
      ],
    ]
    const prior: T.Vector3[] = []
    for (const [x, y, z] of sites[index]) {
      const isOrange = random() < 0.3
      const count = 3 + Math.floor(7 * random())
      for (let j = 0; j < count; j++) {
        const { p, n } = find(
          x + 0.29 * (random() - 0.5),
          y + 0.28 * (random() - 0.5),
          z + 0.145 * (random() - 0.5),
        )
        anchor = p
        stalk = 0.049 + random() * 0.078
        const center = p.clone().addScaledVector(n, stalk * 0.85)
        center.add(new T.Vector3(0.055 * (random() - 0.5), 0.021 + random() * 0.049, 0.032))
        if (prior.some((other) => center.distanceTo(other) < 0.059)) continue
        prior.push(center)
        stem(center, 0.0028)
        const facing = new T.Vector3(random() * 0.73 - 0.37, random() * 0.82 - 0.22, 0.67)
          .addScaledVector(n, 0.6)
          .normalize()
        flower(center, facing, 0.021 + random() * 0.026, isOrange)
      }
    }
    // Fine bent oats at the crests break up the line of the denser coat.
    for (let cluster = 0; cluster < (index === 1 ? 1 : 4); cluster++) {
      const seed = find((random() - 0.5) * 0.87, 0.95 + 0.37 * random(), 0.05)
      if (seed.n.y < 0.08) continue
      for (let i = 0; i < 5; i++) {
        anchor = seed.p
        stalk = 0.069 + 0.129 * random()
        const direction = seed.n
          .clone()
          .add(new T.Vector3((random() - 0.5) * 1.1, 0.28, random() * 0.26))
          .normalize()
        const end = anchor.clone().addScaledVector(direction, stalk)
        stem(end, 0.00145)
        for (let j = 0; j < 5; j++) {
          const point = end.clone().addScaledVector(direction, -0.006 * j)
          const k = vertex(point, leaf)
          const tip = point.clone().addScaledVector(direction, 0.021)
          tip.x += (j % 2 ? 1 : -1) * 0.008
          vertex(tip, white, 0.834)
          point.x += 0.006
          vertex(point.addScaledVector(direction, 0.011), [0.88, 0.778, 0.36])
          faces.push(k, k + 1, k + 2)
        }
      }
    }
  }
  const geometry = new T.BufferGeometry()
  for (const [name, data] of [
    ['position', xyz],
    ['base', base],
    ['paint', paint],
    ['flex', flex],
  ] as const)
    if (data.length)
      geometry.setAttribute(name, new T.Float32BufferAttribute(data, name === 'flex' ? 1 : 3))
  geometry.setIndex(faces)
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: flowerHead ? {} : weatherUniforms(weather),
    vertexShader: flowerHead
      ? instancedPlant
      : wind +
        `
   attribute vec3 base,paint;
   attribute float flex;
   varying vec3 color;
   void main(){
    mat4 world=modelMatrix;
    #ifdef USE_INSTANCING
      world=world*instanceMatrix;
    #endif
    vec3 p=(world*vec4(position,1.)).xyz;
    vec3 fixedEnd=(world*vec4(base,1.)).xyz;
    vec3 force=brush(fixedEnd.xy);
    p.xy+=flex*(vec2(gust(fixedEnd)*.53,-force.z*.23)+force.xy*.95);
    color=paint;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
    fragmentShader: `varying vec3 color; void main(){ gl_FragColor=vec4(color,1.); }`,
  })
  return new T.Mesh(geometry, material)
}

// The meadow already bends each whole stem about the root on the CPU.
// Heads and stalks share this inexpensive material path.
export const instancedPlant = /* glsl */ `
  attribute vec3 paint;
  varying vec3 color;
  void main(){
    color = paint;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
  }`
