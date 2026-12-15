import * as T from 'three'

import { names } from './kit.mjs'
export { names }
const { clamp } = T.MathUtils
export const desktop = {
  Fashion: [0.125, 0.113, 63, 0],
  'Boh Boh': [0.295, 0.382, 50, -0.075],
  Yuzu: [0.929, 0.24, 45, -0.215],
  'Muay Thai': [0.825, 0.392, 52, -0.18],
  Runner: [0.583, 0.074, 49, 0.18],
  DJ: [0.444, 0.162, 46, 0.026],
  Tech: [0.718, 0.478, 65, -0.052],
  Guest: [0.539, 0.54, 61, 0.063],
}
export const portrait = {
  Fashion: [0.211, 0.026, 37, 0],
  'Boh Boh': [0.399, 0.263, 31, -0.036],
  Yuzu: [0.91, 0.335, 31, -0.22],
  'Muay Thai': [0.127, 0.439, 31, 0.109],
  Runner: [0.665, 0.136, 27, 0.154],
  DJ: [0.77, 0.548, 31, 0.076],
  Tech: [0.57, 0.598, 37, -0.034],
  Guest: [0.281, 0.747, 34, 0.048],
}

import url from './cast.bin?url'
import atlas from './parts.json'
import { defaults, colors, hairPalette, skinTones } from './kit.mjs'
const { parts, paint } = atlas
let loading
export function loadFigures() {
  return (loading ??= decode().catch((e) => {
    loading = null
    throw e
  }))
}
async function decode() {
  const response = await fetch(url)
  if (!response.ok) throw Error('The figures did not load.')
  const data = await new Response(
    response.body.pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer()
  const palette = Object.values(paint).map((p) => new T.Color(p.color))
  const source = {}
  let offset = 0
  const read = (array, n) => {
    const result = new array(data, offset, n)
    offset += result.byteLength
    return result
  }
  for (const { name, vertices, indices, yaw, key } of parts) {
    const g = new T.BufferGeometry()
    const xyz = Float32Array.from(read(Int16Array, vertices * 3), (x) => x / 10000)
    g.setAttribute('position', new T.BufferAttribute(xyz, 3))
    g.setAttribute('normal', new T.BufferAttribute(read(Int8Array, vertices * 3), 3, true))
    const colors = read(Uint8Array, vertices)
    const rgb = new Float32Array(vertices * 3)
    for (let i = 0; i < vertices; i++) palette[colors[i]].toArray(rgb, i * 3)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    const idx = read(Uint16Array, indices)
    for (let i = 1; i < idx.length; i++) idx[i] += idx[i - 1]
    g.setIndex(new T.BufferAttribute(idx, 1))
    g.computeBoundingBox()
    source[name] ??= { yaw }
    source[name][key] = { g, colors }
  }
  if (offset !== data.byteLength) throw Error('Incomplete character data')
  return source
}

export function light(scene) {
  const sun = new T.DirectionalLight(0xfff0dc, 2.49)
  sun.position.set(-3, 6, 4)
  const rim = new T.DirectionalLight(0xffffee, 1.89)
  rim.position.set(4.1, 4, -5)
  scene.add(sun, rim, new T.HemisphereLight(0xfff7f3, 0xc5b8a7, 1.7))
}
const matte = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.76 })
const outdoor = matte.clone()
outdoor.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <defaultnormal_vertex>',
    '#include <defaultnormal_vertex>\ntransformedNormal.z*=.26;',
  )
}
const seated = (n) => ['Boh Boh', 'Yuzu', 'Tech'].includes(n)
const neck = (n) => (n === 'Tech' ? 0.897 : seated(n) ? 0.851 : 1.216)

const textile = /indigo|Fleece|royal|tabby$|pool|hoodie|blueberry|twilight|blackcurrant|ink blue/i
const paints = Object.keys(paint)
const skinInks = new Set(['Tea biscuit', 'Milk bun', 'Hazelnut', 'Custard vinyl'])
const lips = new T.MeshStandardMaterial({ color: 0x69312c, roughness: 0.78 })
const mouths = new Map()
const smiles = new Map()
const lash = new T.MeshStandardMaterial({ color: 0x352326, roughness: 0.84 })
// Follow the curvature and tilt of each cheek, even on the sleeping cats.
// Build once per sculpt and side. Spacing, gaze and blink use the same pivot.
function happyEye(source, head, side, center) {
  const key = head + side
  if (smiles.has(key)) return smiles.get(key)
  const points = []
  const skin = new T.Mesh(source[head].head.g, matte)
  const ray = new T.Raycaster()
  for (let i = -5; i <= 5; i++) {
    const t = i / 5,
      x = center.x + 0.094 * t,
      y = center.y + 0.071 * (0.43 - t * t)
    ray.set(new T.Vector3(x, y, 2), new T.Vector3(0, 0, -1))
    const z = ray.intersectObject(skin, false)[0]?.point.z ?? center.z
    points.push(new T.Vector3(x, y, z + 0.012))
  }
  const geometry = new T.TubeGeometry(new T.CatmullRomCurve3(points), 15, 0.019, 8, false)
  smiles.set(key, geometry)
  return geometry
}
// Project the stroke onto this sculpt's cheeks. The seven heads have different
// tilts, and the original mouth supplies the center of each expression.
function lipShape(source, head, kind) {
  const key = head + kind
  if (mouths.has(key)) return mouths.get(key)
  const mid = source[head].mouth.g.boundingBox.getCenter(new T.Vector3())
  const skin = new T.Mesh(source[head].head.g, matte)
  const ray = new T.Raycaster()
  const points = []
  for (let i = -8; i <= 8; i++) {
    const t = i / 8
    const x = mid.x + t * (kind === 'Pout' ? 0.085 : 0.123)
    const y = mid.y + (kind === 'Smile' ? 0.066 : -0.034) * (t * t - 0.4)
    ray.set(new T.Vector3(x, y, 2), new T.Vector3(0, 0, -1))
    const z = ray.intersectObject(skin, false)[0]?.point.z ?? mid.z
    points.push(new T.Vector3(x, y, z + 0.008))
  }
  const geom =
    kind === 'Surprised'
      ? new T.SphereGeometry(0.054, 24, 16).scale(0.8, 1, 0.55).translate(...points[8])
      : new T.TubeGeometry(new T.CatmullRomCurve3(points), 20, 0.016, 8, false)
  mouths.set(key, geom)
  return geom
}
const clay = new T.MeshStandardMaterial({ color: '#cfc4af', roughness: 0.91 })
const pin = new T.SphereGeometry(0.054, 10, 8)
const gold = new T.MeshStandardMaterial({ color: 0xff7a27 })
const neutral = new T.MeshStandardMaterial({ color: 0xfff5df })
const shades = new T.PlaneGeometry(1.95, 0.53)
const shadeInk = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  vertexShader:
    'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:
    'varying vec2 v;void main(){vec2 p=2.*v-1.;gl_FragColor=vec4(.044,.109,.01,.59*max(0.,exp(-dot(p,p)*4.)-.019));}',
})
export function shadow() {
  const s = new T.Mesh(shades, shadeInk)
  s.position.set(0.094, 0.042, 0.19)
  return s
}

function tintPart(src, key, tint, skin, owned) {
  let g = src.g
  if (tint || skin) {
    g = g.clone()
    g.userData.custom = true
    const color = new T.Color(tint || 'white')
    const attr = g.attributes.color
    for (let i = 0; i < attr.count; i++) {
      const ink = paints[src.colors[i]]
      if (skin && skinInks.has(ink)) attr.setXYZ(i, skin.r, skin.g, skin.b)
      else if (tint && (['crown', 'hair', 'bob', 'buns'].includes(key) || textile.test(ink)))
        attr.setXYZ(i, color.r, color.g, color.b)
    }
    owned.push(g)
  }
  return g
}
export function doll(source, input, indoors = false, mono = false) {
  const r = { ...defaults, ...input }
  const { head, outfit, pose } = r
  const figure = new T.Group(),
    body = new T.Group(),
    hinge = new T.Group(),
    face = new T.Group()
  const personal = indoors || !!input.version
  const rig = {
    hinge,
    body,
    face,
    eyes: [],
    legs: [],
    arms: [],
    elbows: [],
    hands: [],
    wrists: [],
    ears: [],
    feet: [],
    calves: [],
    rest: [],
    standing: [],
    gaze: [],
    head,
    outfit,
    pose,
    base: figure,
    personal,
  }
  const owned = []
  const fabric = mono ? clay : indoors ? matte : outdoor
  function add(parent, from, key, tint) {
    const src = source[from][key]
    if (!src) return
    const complexion = skinTones[r.skin]
    const skin =
      complexion &&
      (key === 'head' || key === 'neck' || /^(arm|calf|leg|shoe|hand|forearm|upperArm)/.test(key))
        ? new T.Color(complexion)
        : null
    const g = tintPart(src, key, tint, skin, owned)
    const obj = new T.Mesh(g, mono && key.startsWith('eye') ? matte : fabric)
    parent.add(obj)
    return obj
  }
  function pivot(parent, from, key, x, y, z, tint) {
    const joint = new T.Group(),
      layer = new T.Group()
    joint.position.set(x, y, z)
    layer.position.set(-x, -y, -z)
    joint.add(layer)
    parent.add(joint)
    add(layer, from, key, tint)
    return joint
  }
  const [width, height] = { Tiny: [0.93, 0.8], Chunky: [1.18, 0.915], Tall: [0.938, 1.17] }[r.body] || [
    1, 1,
  ]
  const stature = (height * r.stature) / 100
  rig.height = stature
  body.scale.set(width, stature, width)
  const lifted = seated(outfit) && (r.bottoms !== 'Matching' || r.shoes !== 'Matching')
  const seat = seated(outfit) && !lifted
  const rise = lifted ? 1.216 - neck(outfit) : 0
  const torso = new T.Group()
  torso.position.y = rise
  body.add(torso)
  rig.torso = torso
  rig.sitting = seat
  const n = (neck(outfit) + rise) * stature
  hinge.position.y = n
  rig.neck = n
  face.position.y = -neck(head)
  hinge.add(face)
  const size = r.headSize / 100
  hinge.scale.set((size * r.cheeks) / 100, size, size)
  figure.add(body, hinge)
  add(face, head, 'head')
  const cat = head === 'Boh Boh' || head === 'Yuzu'
  rig.cat = cat
  const dye = hairPalette[r.hair]
  add(face, head, 'crown', dye)
  if (r.style !== 'Crop' || cat) add(face, head, 'hair', dye)
  if (cat && r.style === 'Crop') {
    const crop = add(face, 'Fashion', 'hair', dye)
    crop.position.y = neck(head) - 1.216
  }
  if (r.style === 'Buns' || r.style === 'Bob') {
    const trim = add(
      face,
      'Wardrobe',
      r.style.toLowerCase(),
      dye ||
        {
          DJ: '#9277cd',
          Runner: '#632f20',
          'Muay Thai': '#3b2022',
          Tech: '#342322',
          Yuzu: '#54362d',
          'Boh Boh': '#644735',
        }[head],
    )
    trim.position.y = neck(head) - 1.216 + (cat ? 0.03 : 0)
    if (cat) trim.scale.x = 1.09
    if (r.style === 'Buns' && ['Track cap', 'Headphones'].includes(r.hat)) {
      trim.scale.x = 1.16
      trim.position.z = -0.18
    }
  }
  if (r.mouth === 'Original') add(face, head, 'mouth')
  else face.add(new T.Mesh(lipShape(source, head, r.mouth), mono ? clay : lips))
  if (r.detail === 'Freckles' || !personal || r.detail === 'None') {
    const from = r.detail === 'Freckles' ? 'Fashion' : head
    const specks = add(face, from, 'freckles')
    if (specks && head !== from) specks.position.y = neck(head) - neck(from)
  }
  const hat = { Headphones: 'DJ', 'Track cap': 'Runner', Glasses: 'Tech', Matching: head }[r.hat]
  if (hat) {
    const cap = add(face, hat, 'hat')
    if (cap) {
      cap.position.y = neck(head) - neck(hat) + r.fit * 0.011
      if (head !== hat) {
        cap.scale.setScalar(hat === 'Tech' ? 1.03 : 1.055)
        cap.position.y -= 0.04
        cap.position.z = hat === 'Tech' ? 0.103 : 0.012
        if (hat === 'Runner') cap.position.y += 0.1
      }
    }
  }
  if (r.detail === 'Flower') {
    const flower = new T.Group()
    for (let j = 0; j < 6; j++) {
      const petal = new T.Mesh(pin, neutral)
      petal.position.set(0.073 * Math.sin(j * 1.0472), 0.073 * Math.cos(j * 1.0472), 0)
      flower.add(petal)
    }
    const disc = new T.Mesh(pin, gold)
    disc.position.z = 0.037
    flower.add(disc)
    flower.position.set(-0.488, neck(head) + 0.674, 0.607)
    face.add(flower)
  }
  const tint = colors[r.color]
  add(torso, outfit, 'outfit', tint)
  if (personal && !cat) add(torso, 'Wardrobe', 'neck').position.y = neck(outfit) - 1.216
  const pants =
    { Skirt: 'Runner', Shorts: 'Runner', Jeans: 'Fashion' }[r.bottoms] ||
    (seated(outfit) ? 'DJ' : outfit)
  if (r.bottoms === 'Skirt') rig.skirt = pivot(body, 'Wardrobe', 'skirt', 0, 0.578, 0)
  else add(body, seat ? outfit : pants, 'waist', r.bottoms === 'Matching' ? tint : null)
  const prop = { Record: 'DJ', Keys: 'Fashion', Matching: outfit }[r.prop]
  if (prop) {
    const item = add(torso, prop, 'prop')
    if (item) {
      item.position.y = r.fit * 0.01 - (seat ? 0.25 : 0)
      if (prop === 'DJ' && outfit !== 'DJ')
        item.position.set(-0.155, (seat ? -0.264 : -0.08) + r.fit * 0.016, 0.058)
      if (prop === 'Fashion' && outfit !== 'Fashion') item.position.set(-0.117, -0.02, 0.23)
      rig.prop = item
    }
  }
  const computer = !lifted && add(body, outfit, 'computer')
  if (computer) {
    rig.computer = computer
    rig.rest.push(computer)
  }
  for (const [j, s] of [-1, 1].entries()) {
    const side = s < 0 ? 'L' : 'R'
    const eye = pivot(face, head, 'eye' + side, s * 0.29, neck(head) + 0.36, 0.57)
    eye.position.x *= r.eyes / 100
    const mesh = eye.children[0].children[0]
    if (mesh) {
      const src = source[head]['eye' + side]
      const center = src.g.boundingBox.getCenter(new T.Vector3())
      eye.position.y = center.y
      eye.children[0].position.y = -center.y
      eye.position.z = 0.57 - Math.max(0, (r.eyes - 100) * 0.0015)
      if (r.expression === 'Sleepy') eye.scale.y = 0.5
      if (r.expression === 'Happy') {
        mesh.geometry = happyEye(source, head, side, center)
        mesh.material = lash
      }
      if (r.expression === 'Curious') {
        eye.scale.y = j ? 1.17 : 0.84
        eye.position.y += j ? 0.016 : 0
      }
      eye.position.x += r.glance * 0.012
      eye.userData.x = eye.position.x
      eye.userData.s = eye.scale.y
      rig.eyes.push(eye)
    }
    const arm = pivot(
      torso,
      outfit,
      'arm' + side,
      (seated(outfit) ? 0.235 : 0.325) * s,
      seated(outfit) ? (outfit === 'Tech' ? 0.724 : 0.605) : 0.964,
      0.02,
      tint,
    )
    rig.arms.push(arm)
    const hand = new T.Group()
    if (outfit === 'Muay Thai') {
      // Upper arm points down, the flexed forearm runs up into the cuff.
      // The wrap origin, the wrist and the point tracked by props coincide.
      add(arm, 'Wardrobe', 'upperArm')
      const elbow = new T.Group()
      elbow.position.set(0, -0.215, 0)
      arm.add(elbow)
      add(elbow, 'Wardrobe', 'forearm')
      const wrist = new T.Group()
      wrist.position.y = 0.329
      elbow.add(wrist)
      add(wrist, outfit, 'glove' + side)
      hand.position.y = 0.18
      wrist.add(hand)
      arm.rotation.set(-0.48, -0.13 * s, s * 0.21)
      elbow.rotation.x = 1.56
      wrist.rotation.x = -0.56
      rig.elbows.push(elbow)
      rig.wrists.push(wrist)
    } else {
      const palm = add(arm.children[0], outfit, 'hand' + side)
      if (palm) palm.geometry.boundingBox.getCenter(hand.position)
      arm.children[0].add(hand)
    }
    rig.hands.push(hand)
    if (cat) {
      const key = 'ear' + side
      const center = source[head][key].g.boundingBox.getCenter(new T.Vector3())
      rig.ears.push(pivot(face, head, key, center.x * 0.84, center.y - 0.15, center.z, dye))
    }
    if (seat) {
      rig.rest.push(add(body, outfit, 'seated' + side))
    }
    const leg = pivot(
      body,
      rig.skirt ? 'Wardrobe' : pants,
      'leg' + side,
      s * 0.184,
      0.512,
      0,
      r.bottoms === 'Matching' ? tint : null,
    )
    const shin = pivot(leg.children[0], pants, 'calf' + side, s * 0.19, 0.327, 0)
    const shoe = {
      Matching: seated(outfit) ? 'DJ' : outfit,
      Boots: 'Fashion',
      Trainers: 'Runner',
      'High tops': 'DJ',
    }[r.shoes]
    const foot = pivot(shin.children[0], shoe, 'shoe' + side, s * 0.19, 0.141, 0)
    if (r.shoes === 'Boots') add(foot.children[0], 'Wardrobe', 'boot' + side)
    if (seat) {
      rig.standing.push(leg)
      leg.visible = false
    }
    rig.legs.push(leg)
    rig.calves.push(shin)
    rig.feet.push(foot)
  }
  if (source[outfit].tail)
    rig.tail = pivot(torso, outfit, 'tail', outfit === 'Yuzu' ? -0.16 : 0.14, 0.21, -0.15)
  // Keys and the record travel with the hand, including during a fall.
  if (rig.prop) {
    const hand = rig.arms[prop === 'Fashion' ? 1 : 0].children[0]
    if (rig.wrists.length) {
      rig.prop.geometry.boundingBox.getCenter(rig.prop.position).multiplyScalar(-1)
      rig.prop.position.z += 0.21
      rig.hands[prop === 'Fashion' ? 1 : 0].add(rig.prop)
    } else hand.add(rig.prop)
  }
  const [rx, ry, rz] = {
    'Head tilt': [0.01, -0.17, -0.265],
    'Looking up': [-0.28, 0.32, 0.088],
    Shy: [0.214, -0.25, 0.18],
    Hop: [-0.16, 0.06, -0.1],
  }[pose] || [0, 0, 0]
  hinge.rotation.set(rx, ry, rz + (r.tilt * Math.PI) / 180, 'YXZ')
  rig.home = hinge.rotation.clone()
  if (pose === 'Hop') {
    figure.position.y = 0.135
    figure.rotation.z = 0.117
  }
  figure.rotation.y = personal ? 0 : source[outfit].yaw
  rig.yaw = figure.rotation.y
  if (!personal && outfit === 'Runner') {
    rig.legs[0].rotation.x = 0.37
    rig.calves[0].rotation.x = 0.81
    rig.legs[1].rotation.x = -0.4
    rig.arms[0].rotation.x = -0.53
    rig.arms[1].rotation.x = 0.99
  }
  figure.userData = {
    rig,
    dispose() {
      for (const g of owned) g.dispose()
    },
  }
  return figure
}
