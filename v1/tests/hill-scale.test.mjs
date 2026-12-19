import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group } from 'three'
import { residents } from '../src/guys/kit.mjs'
import { resident } from '../src/guys/resident.mjs'
import { shadowEdge } from '../src/guys/footprints.mjs'
import { guestSize, hillUnit, meadowUnit, residentUnit, wildflower, desktop, portrait } from '../src/guys/positions.mjs'

test('both humans stand above the animals on the same baseline, on desktop and phone', () => {
  const figures = Object.entries(residents).map(([name,recipe])=>[name,resident(recipe,false)])
  const ratios = {}
  for (const tall of [false,true]) {
    const layout = {tall,width:tall?390:1240,height:tall?844:800,scale:80}
    const heights = {}
    for (const [name,model] of figures) {
      const size = (tall?portrait:desktop)[name][2]
      const rig = model.userData.rig
      const unit = residentUnit(layout,size,rig)
      const visitor = residentUnit(layout,guestSize(tall,rig),rig)
      assert.ok(Math.abs(visitor/unit-1)<.04, name+' remix uses its resident scale')
      assert.equal(residentUnit(layout,size,{...rig,modern:false}),hillUnit(layout,size,false))
      assert.ok(Math.abs(residentUnit(layout,size*.8,rig)/unit-.8)<1e-6)
      model.scale.setScalar(unit)
      const box = new Box3().setFromObject(model,true)
      heights[name] = box.max.y-box.min.y
    }
    assert.ok(Math.abs(heights.Fashion - heights['Muay Thai']) < .001, 'Niko keeps his height in either outfit')
    assert.ok(heights.Tech < Math.min(heights['Boh Boh'],heights.Mitzi,heights.Yuzu), 'Tech stays shorter than the cats')
    for (const animal of ['Boh Boh','Yuzu','Tech','Mitzi']) {
      const relative = heights[animal]/heights.Fashion
      if (!tall) ratios[animal] = relative
      else assert.ok(Math.abs(relative - ratios[animal]) < .02, animal+' changes scale on phones')
      for (const human of ['Fashion','Muay Thai']) {
        const ratio = heights[animal]/heights[human]
        assert.ok(ratio>.65 && ratio<.82, animal+' / '+human+' '+ratio)
      }
    }
  }
  for (const [,model] of figures) model.userData.dispose()
})

test('wildflowers stay below a standing cat’s shoulders at each responsive size', () => {
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [844, 390], [1240, 800], [1920, 1080]]) {
    const tall = width <= height
    const layout = { tall, width, height, scale: height / 10 }
    const unit = meadowUnit(layout)
    const cat = (tall ? portrait : desktop).Yuzu[2]
    assert.equal(unit, hillUnit(layout, cat))
    assert.equal(unit, hillUnit(layout, cat, false) * (tall ? 1.13 : 1.19))
    for (const phase of [0, Math.PI / 2, Math.PI, 1.5 * Math.PI]) {
      const big = wildflower({ length: 100, radius: 100, phase }, unit)
      assert.ok(big.length <= 1.001 * unit)
      assert.ok(big.radius <= .206 * unit)
      assert.ok(big.length + big.radius < 1.17 * unit)
      const small = { length: .5 * unit, radius: .09 * unit, phase }
      const sprig = wildflower(small, unit)
      assert.equal(sprig.length, small.length * .61)
      assert.equal(sprig.radius, small.radius * .595)
    }
  }
})

test('the contact shadow respects the skyline in the resident’s local coordinates', () => {
  const anchor = new Group()
  anchor.position.set(1, 2, 0)
  anchor.scale.setScalar(.5)
  const cliff = { w: 10, h: 5, sky: u => .4 + (u - .6) * .25 }
  const edge = new Float32Array(5)
  shadowEdge(edge, cliff, anchor)
  assert.deepEqual([...edge], [-.125, -.0625, 0, .0625, .125])
  anchor.position.y -= .125
  anchor.rotation.z = Math.asin(.1)
  shadowEdge(edge, cliff, anchor)
  for (const [i, height] of edge.entries()) {
    const x = (i - 2) / 2
    assert.ok(Math.abs(height - (.25 + .025 * x)) < 1e-6)
  }
})
