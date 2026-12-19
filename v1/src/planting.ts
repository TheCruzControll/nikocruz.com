import * as T from 'three'
import {phrase} from './layout'
import { instances } from './batches'
import { flora } from './flora'
import { shadow } from './butterfly'
import type { Weather } from './field'

import { limits, palette, plant as plantSeed } from './garden'

export function meadow(weather: Weather, scene: T.Scene) {
  const varieties = palette.map((color, i) =>
    flora(i, [], weather, false, new T.Color(color).convertLinearToSRGB()),
  )
  // A stem casts a small soft shadow on its own letter as it opens.
  const under = shadow(0.157, 0.56)
  under.position.set(0.018, 0.032, 0.04)
  under.scale.y = 0.81
  under.updateMatrix()
  // Use the same window of roots here and in Contact, including flights.
  const capacity = limits.name
  const batch = instances(scene, [...varieties, under])
  batch.prepare(capacity)
  const shadeMatrix = new T.Matrix4()

  const flowers: {
    index: number
    plant: T.Object3D
    airborne: boolean
    color: number
    age: number
    scale: number
    emphasis: number
    site: T.Vector3
    seedId: number
  }[] = []
  let last = -1
  function sow(pivot: T.Group, site: T.Vector3, x: number, animate: boolean, grouped: boolean, restore?: number) {
    // Reuse the same patch after the other spots have had a turn. Change
    // both its color and its pose so this also reads without animation.
    const replace = flowers.findIndex((f) => f.site === site)
    const old =
      replace >= 0
        ? flowers.splice(replace, 1)[0]
        : flowers.length >= capacity
          ? flowers.shift()
          : undefined
    const variation = Math.floor(site.x * 5 + site.y * 8 + pivot.position.x * 3)
    let index = ((variation % palette.length) + palette.length) % palette.length
    // Vary the shade when a root is replanted. Keep all
    // visible sprays on one letter distinct, including its prior blossom.
    const stride = 2 + Math.floor(Math.random() * 3)
    for (let n = 0; n < palette.length; n++) {
      if (
        index !== last &&
        index !== old?.index &&
        !flowers.some((f) => f.plant.parent === pivot && f.index === index)
      )
        break
      index = (index + stride) % palette.length
    }
    if (restore !== undefined) index = restore
    last = index
    const seed = plantSeed(index, x, 'name', {
      instant: !animate,
      replaced: old?.seedId,
      grouped,
      letter: pivot.name,
    })
    // A newer press can reclaim a patch before the older flight lands.
    if (old) old.airborne = false
    const plant = old?.plant ?? new T.Object3D()
    plant.position.copy(site)
    plant.rotation.z = Math.random() * 0.93 - 0.46
    const scale = (0.69 + 0.31 * Math.random()) * (pivot.name === 'i' ? 0.8 : 1)
    plant.scale.setScalar(animate ? 0.001 : scale)
    pivot.add(plant)
    const bloom = {
      index,
      plant,
      site,
      seedId: seed.id,
      age: animate ? 0 : 1,
      scale,
      emphasis: 1,
      color: palette[index],
      airborne: grouped && animate,
    }
    flowers.push(bloom)
    if (restore === undefined) {
      const list=flowers.map(f=>[phrase.indexOf(f.plant.parent!.name),f.site.x,f.site.y,f.index])
      try {sessionStorage.setItem('letters-blooms',JSON.stringify(list))} catch {}
    }
    return bloom
  }
  function step(dt: number) {
    let growing = false
    batch.start()
    for (let i = 0; i < flowers.length; i++) {
      const b = flowers[i]
      if (b.airborne) continue
      // Let the latest burst stand out. Earlier blossoms ease back to
      // the size of the wildflowers growing between the blades.
      const target = Math.max(0.58, 1 - Math.max(0, flowers.length - 4 - i) * 0.07)
      if (b.age < 1 || b.emphasis !== target) {
        b.emphasis = T.MathUtils.damp(b.emphasis, target, 18, dt)
        if (Math.abs(b.emphasis - target) < 0.002) b.emphasis = target
        b.age = Math.min(1, b.age + dt / 0.72)
        const k = 1 - b.age
        const bloom = 1 - k * k * k + Math.sin(Math.PI * b.age) * k * 0.34
        b.plant.scale.setScalar(b.scale * b.emphasis * bloom)
        growing ||= b.age < 1 || b.emphasis !== target
      }
      b.plant.updateWorldMatrix(true, false)
      batch.add(b.index, b.plant.matrixWorld)
      batch.add(varieties.length, shadeMatrix.multiplyMatrices(b.plant.matrixWorld, under.matrix))
    }
    batch.finish()
    return growing
  }
  return { sow, step }
}
