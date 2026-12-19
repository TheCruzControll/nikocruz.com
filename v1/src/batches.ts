import * as T from 'three'

// One dynamic draw per plant shape. The two scenes reuse this collector
// independently so inactive canvases upload no transforms.
export function instances(scene: T.Scene, templates: T.Mesh[]) {
  const batches: T.InstancedMesh[] = []
  function prepare(capacity: number) {
    if (batches.length && batches[0].instanceMatrix.count >= capacity) return
    for (const batch of batches) {
      scene.remove(batch)
      batch.dispose()
    }
    batches.length = 0
    for (const template of templates) {
      const batch = new T.InstancedMesh(template.geometry, template.material, capacity)
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
      batch.frustumCulled = false
      batch.count = 0
      batches.push(batch)
      scene.add(batch)
    }
  }
  function start() {
    for (const batch of batches) batch.count = 0
  }

  function add(shape: number, matrix: T.Matrix4) {
    const batch = batches[shape]
    batch.setMatrixAt(batch.count++, matrix)
  }
  function finish() {
    for (const batch of batches) {
      batch.visible = batch.count > 0
      if (!batch.visible) continue
      const attr = batch.instanceMatrix
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, batch.count * 16)
      attr.needsUpdate = true
    }
  }
  return { prepare, start, add, finish }
}
