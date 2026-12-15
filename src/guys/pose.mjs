import * as T from 'three'

import { names } from './kit.mjs'
export { names }
const { clamp } = T.MathUtils
export const desktop = {
  Fashion: [0.125, 0.113, 63, 0],
  'Boh Boh': [0.295, 0.382, 50, -0.075],
  Yuzu: [0.916, 0.019, 45, -0.215],
  'Muay Thai': [0.837, 0.298, 52, -0.18],
  Runner: [0.583, 0.074, 49, 0.18],
  DJ: [0.444, 0.162, 46, 0.026],
  Tech: [0.718, 0.478, 65, -0.052],
  Guest: [0.539, 0.54, 61, 0.063],
}
export const portrait = {
  Fashion: [0.211, 0.026, 37, 0],
  'Boh Boh': [0.399, 0.263, 31, -0.036],
  Yuzu: [0.891, 0.244, 31, -0.22],
  'Muay Thai': [0.127, 0.439, 31, 0.109],
  Runner: [0.632, 0.136, 27, 0.154],
  DJ: [0.809, 0.548, 31, 0.076],
  Tech: [0.57, 0.598, 37, -0.034],
  Guest: [0.281, 0.747, 34, 0.048],
}

import url from './cast.bin?url'
import atlas from './parts.json'
import { defaults, colors } from './kit.mjs'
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
const hairPalette = { Midnight: '#292329', Chestnut: '#623221', Lilac: '#9c86d7' }
const textile = /indigo|Fleece|royal|tabby$|pool|hoodie|blueberry|twilight|blackcurrant|ink blue/i
const paints = Object.keys(paint)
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
    'varying vec2 v;void main(){vec2 p=2.*v-1.;gl_FragColor=vec4(.044,.109,.01,.65*exp(-dot(p,p)*3.8));}',
})
export function shadow() {
  const s = new T.Mesh(shades, shadeInk)
  s.position.set(0.094, 0.042, 0.19)
  return s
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
    feet: [],
    calves: [],
    rest: [],
    standing: [],
    gaze: [],
    head,
    outfit,
    pose,
    base: figure,
  }
  const owned = []
  const fabric = mono ? clay : indoors ? matte : outdoor
  function add(parent, from, key, tint) {
    const src = source[from][key]
    if (!src) return
    let g = src.g
    if (tint) {
      g = g.clone()
      g.userData.custom = true
      const color = new T.Color(tint)
      const attr = g.attributes.color
      for (let i = 0; i < attr.count; i++) {
        if (key === 'hair' || textile.test(paints[src.colors[i]]))
          attr.setXYZ(i, color.r, color.g, color.b)
      }
      owned.push(g)
    }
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
  const seat = seated(outfit)
  rig.sitting = seat
  const n = neck(outfit) * stature
  hinge.position.y = n
  rig.neck = n
  face.position.y = -neck(head)
  hinge.add(face)
  const size = r.headSize / 100
  hinge.scale.set((size * r.cheeks) / 100, size, size)
  figure.add(body, hinge)
  add(face, head, 'head')
  add(face, head, 'hair', hairPalette[r.hair])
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
  add(body, outfit, 'outfit', tint)
  const prop = { Record: 'DJ', Keys: 'Fashion', Matching: outfit }[r.prop]
  if (prop) {
    const item = add(body, prop, 'prop')
    if (item) {
      item.position.y = r.fit * 0.01 - (seat ? 0.25 : 0)
      if (prop === 'DJ' && outfit !== 'DJ')
        item.position.set(-0.155, (seat ? -0.264 : -0.08) + r.fit * 0.016, 0.058)
      if (prop === 'Fashion' && outfit !== 'Fashion') item.position.set(-0.117, -0.02, 0.23)
      rig.prop = item
    }
  }
  const computer = add(body, outfit, 'computer')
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
      if (r.expression === 'Happy') eye.rotation.z = -s * 0.22
      if (r.expression === 'Curious') {
        eye.scale.y = j ? 1.13 : 0.92
        eye.position.y += j ? 0.016 : 0
      }
      eye.position.x += r.glance * 0.012
      eye.userData.x = eye.position.x
      eye.userData.s = eye.scale.y
      rig.eyes.push(eye)
    }
    const arm = pivot(
      body,
      outfit,
      'arm' + side,
      (seat ? 0.235 : 0.325) * s,
      seat ? (outfit === 'Tech' ? 0.724 : 0.605) : 0.964,
      0.02,
      tint,
    )
    rig.arms.push(arm)
    if (seat) {
      rig.rest.push(add(body, outfit, 'seated' + side))
    }
    const pants = seat ? 'DJ' : outfit
    const leg = pivot(body, pants, 'leg' + side, s * 0.184, 0.512, 0, tint)
    const shin = pivot(leg.children[0], pants, 'calf' + side, s * 0.19, 0.327, 0)
    const shoe = { Matching: pants, Boots: 'Fashion', Trainers: 'Runner', 'High tops': 'DJ' }[r.shoes]
    const foot = pivot(shin.children[0], shoe, 'shoe' + side, s * 0.19, 0.141, 0)
    if (seat) {
      rig.standing.push(leg)
      leg.visible = false
    }
    rig.legs.push(leg)
    rig.calves.push(shin)
    rig.feet.push(foot)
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
  figure.rotation.y = source[outfit].yaw
  rig.yaw = figure.rotation.y
  if (outfit === 'Runner') {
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
