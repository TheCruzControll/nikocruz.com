import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Vector3 } from 'three'

import { MeshoptSimplifier as simplify } from 'meshoptimizer'
await simplify.ready
const bytes = readFileSync(process.argv[2])
const { scene } = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  '',
)
const parts = [],
  paint = new Map(),
  stream = []
function joint(name, outfit, label, { x, y, z }) {
  const side = x < 0 ? 'L' : 'R'
  if (!outfit) {
    if (/^(Mouth|Smile)$/.test(label)) return 'mouth'
    if (label === 'Crown') return 'crown'
    if (name === 'Muay Thai' && /^(Braided headband|Knot|Tassel|Ties)$/.test(label)) return 'hat'
    if (/^(Porcelain|Gaze|Upper eyelid|Lower eyelid|Lid)$/.test(label)) return 'eye' + side
    if (
      /^(Cap|Underbrim|Sweat|Running visor|Light band|Button)$/.test(label) ||
      (name === 'DJ' && /^(Headband|Ear cushion|Ear cup|Dial|Driver|Four point pin)$/.test(label)) ||
      (name === 'Tech' && /^(Spectacles|Hinge|Temple|Nose bridge)$/.test(label)) ||
      (name === 'Runner' && label === 'Four point pin')
    )
      return 'hat'
    if (
      /^(Crown|Lock|Tuft|Cowlick|Ear lining)$/.test(label) ||
      (/Boh Boh|Yuzu/.test(name) && label === 'Ear')
    )
      return 'hair'
    if (label === 'Speck') return 'freckles'
    return 'head'
  }
  if (/^(Split shorts|Trunks|Breeches|Waistband|Band|Jeans)$/.test(label)) return 'waist'
  if (name === 'Tech' && /^(Laptop|Monitor|Code|Key|Track pad|Poppy)/.test(label)) return 'computer'
  if (
    (name === 'Fashion' && /^(Carabiner|Charm|Enamel tag|Key|Fob)/.test(label)) ||
    (name === 'DJ' &&
      (/^(Vinyl|Grooves|Spindle|Center label|Thumb)/.test(label) || label === 'Four point pin'))
  )
    return 'prop'
  if (
    /^(Jacket cuff|Cuff button|Sleeve|Cuff|Hand|Fist|Wrist band|Arms|Glove|Elbow|Bicep band|Wrist wraps|Wrist stripe|Thumb|Shoulder|Sweater cuff)$/.test(
      label,
    ) ||
    (name === 'Muay Thai' && label === 'Four point pin' && Math.abs(x) > 0.12)
  )
    return 'arm' + side
  if (/^(Calf|Sock)$/.test(label)) return 'calf' + side
  if (
    /^(Leather welt|Round toe|Tread|Ankle cuff|Foot|Sole|Trainer|Rubber|Laces|Speed marks)$/.test(
      label,
    ) &&
    name !== 'Tech'
  )
    return 'shoe' + side
  if (
    /^(Shorts|Braid|Support|Shin|Shorts hem|Thigh|Straight leg|Turn up|Selvedge|Selvedge stripe|Leg)$/.test(
      label,
    )
  )
    return 'leg' + side
  if (/^(Folded knee|Denim cuff|Sneaker|Gum sole|Tread|Knee|Pad|Paw|Bean)$/.test(label))
    return 'seated' + side
  return 'outfit'
}
for (const model of scene.children) {
  const name = model.userData.character,
    yaw = model.rotation.y
  model.position.set(0, 0, 0)
  model.rotation.set(0, 0, 0)
  model.updateMatrixWorld()
  const groups = new Map()
  for (const p of model.children) {
    p.traverse((m) => {
      if (!m.isMesh) return
      const g = m.geometry.clone().applyMatrix4(m.matrixWorld)
      g.computeBoundingBox()
      const label = (p.userData.name || p.name).split('.')[0]
      const key =
        p.userData.part || joint(name, p.userData.outfit, label, g.boundingBox.getCenter(new Vector3()))
      if (!groups.has(key)) groups.set(key, { xyz: [], normals: [], colors: [], indices: [] })
      const { xyz, normals, colors, indices } = groups.get(key)
      const base = colors.length
      const { name: ink, color } = m.material
      if (!paint.has(ink)) paint.set(ink, { id: paint.size, color: color.getHex() })
      const a = g.attributes.position.array,
        b = g.attributes.normal.array
      const target = Math.max(
        72,
        Math.round((g.index.count * (name === 'Wardrobe' ? 0.56 : 0.185)) / 3) * 3,
      )
      const [idx] = simplify.simplify(Uint32Array.from(g.index.array), a, 3, target, 0.016)
      const remap = new Map()
      for (const id of idx) {
        if (!remap.has(id)) {
          remap.set(id, base + remap.size)
          for (let j = 3 * id; j < 3 * id + 3; j++) {
            xyz.push(Math.round(a[j] * 10000))
            normals.push(Math.round(b[j] * 127))
          }
          colors.push(paint.get(ink).id)
        }
        indices.push(remap.get(id))
      }
    })
  }
  for (const [key, { xyz, normals, colors, indices }] of groups) {
    if (colors.length > 65535 || !colors.length) throw Error('Invalid vertex count on ' + name)
    parts.push({ name, yaw, key, vertices: colors.length, indices: indices.length })
    for (const ar of [
      new Int16Array(xyz),
      new Int8Array(normals),
      new Uint8Array(colors),
      new Uint16Array(indices.map((k, i) => k - (indices[i - 1] || 0))),
    ])
      stream.push(Buffer.from(ar.buffer))
  }
  console.log(name, [...groups.keys()].join(' '))
}
writeFileSync('src/guys/cast.bin', gzipSync(Buffer.concat(stream), { level: 9 }))
writeFileSync('src/guys/parts.json', JSON.stringify({ parts, paint: Object.fromEntries(paint) }))
