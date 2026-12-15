import { Vector3 } from 'three'
import type { Root } from './field'

// The first visit to a letter starts where the original pollen arc landed.
// The other sites must sit on its front surface, never in the counter of an o.
const first = [
  [-0.284, 0.032],
  [0.028, -0.064],
  [-0.269, -0.175],
  [0.288, -0.025],
  [-0.268, 0.002],
  [-0.192, -0.082],
  [0.32, -0.013],
  [0.084, 0.081],
]
export function landingSites(index: number, roots: Root[]) {
  const [x, y] = first[index]
  const spots = [new Vector3(x, y, 0.215)]
  // Reserve enough ground for the whole spray. Farthest-first spreads the
  // first few clicks across the silhouette before filling the smaller gaps.
  const candidates = roots.filter(({ n, p }) => n.z > 0.84 && p.z > 0.07)
  const distances = new Float32Array(candidates.length).fill(Infinity)
  while (spots.length < 4) {
    const last = spots[spots.length - 1]
    let clearance = 0.31 ** 2
    let best = -1
    for (let i = 0; i < candidates.length; i++) {
      const p = candidates[i].p
      const d = (p.x - last.x) ** 2 + (p.y - 0.51 - last.y) ** 2
      distances[i] = Math.min(distances[i], d)
      if (distances[i] > clearance) {
        clearance = distances[i]
        best = i
      }
    }
    if (best < 0) break
    const p = candidates[best].p
    spots.push(new Vector3(p.x, p.y - 0.51, Math.max(0.19, p.z + 0.04)))
  }
  // A site is also the identity of the corresponding plant in Contact.
  // Direct touches choose the closest free patch, even inside a counter.
  // Subtitle clicks keep the original start and a different random order.
  let free = [...spots]
  return (near?: Vector3) => {
    if (!free.length) free = [...spots]
    let which = 0
    if (near) {
      let best = Infinity
      for (let i = 0; i < free.length; i++) {
        const d = (free[i].x - near.x) ** 2 + (free[i].y - near.y) ** 2
        if (d < best) {
          best = d
          which = i
        }
      }
    } else if (free.length !== spots.length) {
      which = Math.floor(Math.random() * free.length)
    }
    // Reserve at launch, before any other simultaneous flight can target it.
    return free.splice(which, 1)[0]
  }
}
