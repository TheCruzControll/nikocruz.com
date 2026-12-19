import * as T from 'three'

// Two tapered, folded strips share one draw. The stem grows out of the moving
// i and stays behind the corolla as it follows the visitor's hand.
export function poppyStem(scene: T.Scene) {
  const sections = 14
  const position = new T.BufferAttribute(new Float32Array((sections + 1) * 3 * 3 * 2), 3)
  position.setUsage(T.DynamicDrawUsage)
  const colors: number[] = [],
    indices: number[] = []
  for (const tints of [
    [0x46701d, 0xabc958, 0x37591e],
    [0x517524, 0xb5ca54, 0x608d21],
  ]) {
    for (let i = 0; i <= sections; i++) {
      const start = colors.length / 3
      for (const tint of tints) colors.push(...new T.Color(tint).toArray())
      if (i === sections) continue
      for (const j of [start, start + 1]) indices.push(j, j + 1, j + 3, j + 1, j + 4, j + 3)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  const stem = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  )
  stem.frustumCulled = false
  scene.add(stem)

  return (root: T.Vector3, head: T.Vector3, tension: number) => {
    const open = T.MathUtils.smoothstep(tension, 0.014, 0.14)
    stem.visible = open > 0
    if (!stem.visible) return
    const x = root.x + 0.02,
      y = root.y + 0.435
    const dx = head.x - x,
      dy = head.y - y
    const side = Math.tanh(dx * 7)
    const arc = Math.min(0.2, Math.abs(dx) * 0.32 + 0.042)
    let leafX = x,
      leafY = y
    for (let i = 0; i <= sections; i++) {
      const u = i / sections
      const bend = 4 * u * (1 - u)
      const cx = x + dx * u - side * 0.043 * bend
      const cy = y + dy * u + arc * bend
      const tx = dx - side * 0.172 * (1 - 2 * u)
      const ty = dy + 4 * arc * (1 - 2 * u)
      const width = (open * (0.014 - 0.006 * u)) / Math.max(Math.hypot(tx, ty), 0.01)
      if (i === 5) {
        leafX = cx
        leafY = cy
      }
      const j = i * 3
      position.setXYZ(j, cx - ty * width, cy + tx * width, 0.27)
      position.setXYZ(j + 1, cx, cy, 0.279)
      position.setXYZ(j + 2, cx + ty * width, cy - tx * width, 0.27)
    }
    for (let i = 0; i <= sections; i++) {
      const u = i / sections
      const j = (sections + 1 + i) * 3
      const cx = leafX + 0.135 * u * open
      const cy = leafY + (0.096 * u + 0.026 * Math.sin(Math.PI * u)) * open
      const w = Math.sin(Math.PI * u) * 0.03 * open
      position.setXYZ(j, cx + w * 0.52, cy - w, 0.269)
      position.setXYZ(j + 1, cx, cy, 0.28)
      position.setXYZ(j + 2, cx - w * 0.52, cy + w, 0.269)
    }
    position.needsUpdate = true
  }
}
