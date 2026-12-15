import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { runningPose } from '../src/guys/stride.mjs'
import { reaction, spring, toss, integrate } from '../src/guys/physics.mjs'
import { waiKru } from '../src/guys/behavior.mjs'

const group = () => new Group()
function skeleton() {
  const rig = {
    base: group(),
    hinge: group(),
    body: group(),
    torso: group(),
    legs: [],
    calves: [],
    feet: [],
    arms: [group(), group()],
    home: { x: 0, y: 0, z: 0 },
    height: 1,
    neck: 1.216,
    yaw: 0,
  }
  rig.base.add(rig.hinge, rig.body)
  for (const s of [-1, 1]) {
    const leg = group(),
      shin = group(),
      foot = group()
    leg.position.set(0.184 * s, 0.512, 0)
    shin.position.set(0.006 * s, -0.185, 0)
    foot.position.set(0, -0.186, 0)
    rig.body.add(leg)
    leg.add(shin)
    shin.add(foot)
    rig.legs.push(leg)
    rig.calves.push(shin)
    rig.feet.push(foot)
  }
  return rig
}
test('IK holds a shoe on a single terrain point through stance, uphill and downhill', () => {
  for (const direction of [1, -1])
    for (const rate of [30, 60, 120]) {
      const rig = skeleton()
      const a = { rig, base: group(), model: rig.base, body: group(), dark: group(), size: 0.33 }
      a.base.add(a.body)
      a.body.add(a.model)
      a.base.scale.set(a.size, a.size, a.size * 0.26)
      let worst = 0,
        count = 0,
        prints = 0
      const hill = (x) => 0.36 * x + 0.1 * Math.sin(4 * x)
      for (let i = 0; i < rate * 4; i++) {
        const x = (i * 0.64 * direction) / rate
        a.base.position.set(x, hill(x), -3)
        const marker = runningPose(a, direction, 0.36 + 0.4 * Math.cos(4 * x), hill, () => prints++)
        if ((direction * (x - a.cycle.origin)) / a.cycle.step > 0.58) continue
        const actual = rig.feet[a.cycle.index % 2].localToWorld(new Vector3(0, -0.141, 0))
        worst = Math.max(worst, Math.hypot(actual.x - marker.x, actual.y - marker.y) * 150)
        count++
      }
      assert.ok(prints > 8 && count > rate)
      assert.ok(worst < 0.25, 'peak drift ' + worst + 'px')
    }
})
test('three separated prostrations and composed return to rest', () => {
  const rig = skeleton()
  let bows = 0,
    down = false
  for (let i = 0; i < 28 * 60; i++) {
    const bow = waiKru(rig, i / 60)
    if (bow > 0.9 && !down) bows++
    down = bow > 0.9
  }
  assert.equal(bows, 3)
  assert.equal(rig.hinge.position.y, rig.neck)
  assert.equal(rig.body.scale.y, 1)
})
test('a shared toss reaches the hand at 30, 60 and 120 Hz, then continues without a catcher', () => {
  for (const rate of [30, 60, 120]) {
    const point = { x: 0, y: 1 }
    const motion = toss(point, { x: 3, y: 2 }, 1, 0.8)
    for (let i = 0; i < rate; i++) integrate(point, motion, 1 / rate)
    assert.ok(Math.abs(point.x - 3) < 1e-8 && Math.abs(point.y - 2) < 1e-8)
    integrate(point, motion, 0.3)
    assert.ok(point.x > 3 && point.y < 2)
  }
})
test('dangle keeps angular velocity through a reversal and settles without a snap', () => {
  const p = { spin: 0, tilt: 0 }
  spring(p, 0.7, 0.1)
  const first = p.tilt
  spring(p, -0.7, 0.008)
  assert.ok(p.tilt > first)
  spring(p, -0.7, 0.23)
  assert.ok(p.tilt < 0)
  spring(p, 0, 1.8)
  assert.ok(Math.abs(p.tilt) < 0.001)
})
test('three fall heights and feline landings', () => {
  assert.deepEqual(
    [0.17, 0.72, 2].map((d) => reaction(d, false)),
    ['soft', 'stumble', 'sit'],
  )
  assert.deepEqual(
    [0.17, 0.72, 2].map((d) => reaction(d, true)),
    ['paws', 'paws', 'paws'],
  )
})
