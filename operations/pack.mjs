import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Quaternion, Vector3 } from 'three'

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
  if (/Boh Boh|Yuzu/.test(name)) {
    if (/^(Ear|Ear lining)$/.test(label)) return 'ear' + side
    if (/^(Curled tail|Striped tail)$/.test(label)) return 'tail'
  }
  if (name === 'Muay Thai' && outfit) {
    if (
      /^(Wrist wraps|Wrist stripe|Glove|Thumb)$/.test(label) ||
      (label === 'Four point pin' && Math.abs(x) > 0.12)
    )
      return 'glove' + side
    if (/^(Shin|Support)$/.test(label)) return 'calf' + side
  }
  if (/^(Hand|Fist)$/.test(label)) return 'hand' + side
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
    if (/^(Lock|Tuft|Cowlick)$/.test(label)) return 'hair'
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
    /^(Jacket cuff|Cuff button|Sleeve|Cuff|Wrist band|Arms|Bicep band|Shoulder|Sweater cuff)$/.test(
      label,
    )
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
      // Undo the two different baked-in guard poses. Store every piece of
      // leather, trim and lining relative to the center of its own wrap.
      if (key.startsWith('glove')) {
        const left = key === 'gloveL'
        const grip = left ? [-0.346, 0.979, 0.534] : [0.372, 0.826, 0.527]
        const axis = new Vector3(left ? 0.032 : -0.032, 0.169, -0.059).normalize()
        g.translate(...grip.map((v) => -v)).applyQuaternion(
          new Quaternion().setFromUnitVectors(axis, new Vector3(0, 1, 0)),
        )
      }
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
