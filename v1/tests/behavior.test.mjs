import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { decide, perform, idle } from '../src/guys/behavior.mjs'
import { defaults } from '../src/guys/kit.mjs'

const timid = { ...defaults, curiosity: 85, bravery: 10, energy: 10 }
const daring = { ...timid, bravery: 90, energy: 90, quirk: 'Chase butterflies' }
test('the same encounter has different outcomes for identical-looking guests', () => {
  assert.equal(decide(timid, 'butterfly'), 'watch')
  assert.equal(decide(daring, 'butterfly'), 'jump')
  assert.equal(decide(timid, 'bird'), 'duck')
  assert.equal(decide(daring, 'bird'), 'follow')
  assert.equal(decide(daring, 'flower'), 'sniff')
  assert.equal(decide({ ...defaults, sociability: 90 }, 'neighbor'), 'copy')
  assert.equal(decide(daring, 'quiet', { tired: 1 }), 'rest')
  assert.notEqual(
    decide({ ...daring, quirk: 'Daydream', bravery: 55 }, 'butterfly', { avoid: ['jump'] }),
    'jump',
  )
})
function rig() {
  const pair = () => [new Group(), new Group()]
  return {
    body: new Group(),
    hinge: new Group(),
    base: new Group(),
    arms: pair(),
    torso: new Group(),
    elbows: [],
    calves: pair(),
    feet: pair(),
    legs: pair(),
    eyes: [],
    height: 1,
    neck: 1,
    home: { x: 0, y: 0, z: 0 },
    rest: pair(),
    standing: pair(),
    sitting: true,
  }
}
test('a seated guest puts the laptop away and returns to the original pose after a walk', () => {
  const r = rig()
  perform(r, 'walk', 0.36, 3)
  assert.equal(r.rest[0].visible, false)
  assert.ok(r.standing.every((p) => p.visible))
  perform(r, 'walk', 1, 10)
  assert.ok(r.rest.every((p) => p.visible))
  assert.ok(r.standing.every((p) => !p.visible))
  assert.equal(r.hinge.position.y, r.neck)
})
test('anticipation, flight, landing compression, recovery', () => {
  const r = rig()
  perform(r, 'jump', 0.14)
  assert.ok(r.body.scale.y < 0.94)
  perform(r, 'jump', 0.42)
  assert.ok(r.base.position.y > 0.5)
  perform(r, 'jump', 0.68)
  assert.equal(r.base.position.y, 0)
  assert.ok(r.body.scale.y < 0.9)
  perform(r, 'jump', 1)
  assert.equal(r.body.scale.y, 1)
  assert.equal(r.base.position.y, 0)
})
test('the denim greeting waves on entry and again after a quiet interval', () => {
  const r = rig()
  for (const t of [1, 25]) {
    idle(r, t, 'Fashion')
    assert.ok(Math.abs(r.arms[0].rotation.z) > 1)
    idle(r, t + 5, 'Fashion')
    assert.equal(Math.abs(r.arms[0].rotation.z), 0)
  }
})
