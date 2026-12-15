import { BufferGeometry, BufferAttribute } from 'three'
import { phrase } from './layout'

// The packed model contains the same eight indexed surfaces as the GLB.
// Decode once at startup. The renderer can use the normalized integer
// attributes directly, including the single channel of crease shading.
export async function readLetters(response: Response) {
  if (!response.ok || !response.body) throw new Error('Letter model unavailable')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const data = await new Response(stream).arrayBuffer()
  let offset = 0
  return Array.from(phrase, () => {
    const [count, size] = new Uint32Array(data, offset, 2)
    offset += 8
    const xyz = new Int32Array(data, offset, count * 3)
    offset += count * 12
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      for (let c = 0; c < 3; c++) positions[i * 3 + c] = xyz[c * count + i] / 100000
    }
    const normals = new Int16Array(data, offset, count * 3)
    offset += count * 6
    const shade = new Uint16Array(data, offset, count)
    offset += count * 2
    const indices = new Uint16Array(data, offset, size)
    offset += size * 2
    for (let i = 1; i < size; i++) indices[i] += indices[i - 1]
    return new BufferGeometry()
      .setAttribute('position', new BufferAttribute(positions, 3))
      .setAttribute('normal', new BufferAttribute(normals, 3, true))
      .setAttribute('color', new BufferAttribute(shade, 1, true))
      .setIndex(new BufferAttribute(indices, 1))
  })
}
