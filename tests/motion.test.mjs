import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { channels, clips, sample, transition, blend } from '../src/guys/motion.mjs'
import candidates from '../operations/gallery/candidates.json' with { type: 'json' }

test('all baked performances have complete, finite samples and exact endpoints', () => {
  const rig = {}
  for (const [name, clip] of Object.entries({ ...clips, ...candidates })) {
    assert.ok(clip.seconds > 0, name)
    assert.equal(clip.samples.length % channels, 0, name)
    assert.ok(clip.samples.length >= channels * 3, name)
    assert.ok(clip.samples.every(Number.isSafeInteger), name)
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const frame = sample(rig, clip, t)
      assert.equal(frame.length, channels)
      assert.ok(frame.every(Number.isFinite), name)
      assert.equal(frame, rig.frame)
    }
    assert.ok(Math.abs(rig.frame[0] - clip.samples.at(-channels) * 0.001) < 0.0001)
  }
})
test('rotation across the angle boundary follows the short arc', () => {
  const clip = { samples: [...Array(channels).fill(3130), ...Array(channels).fill(-3130)] }
  assert.ok(Math.abs(sample({}, clip, 0.5)[2] - Math.PI) < 0.0001)
})
test('interruption preserves the departing pose, follows a moving target and ends exactly on it', () => {
  const joint = new Group()
  const actor = { joints: [joint] }
  joint.rotation.z = -0.8
  transition(actor, 0.2)
  joint.rotation.z = 1
  joint.position.y = 2
  blend(actor, 0.1)
  assert.ok(Math.abs(joint.rotation.z - 0.1) < 0.001)
  assert.equal(joint.position.y, 1)
  transition(actor, 0.15)
  joint.position.y = -1
  blend(actor, 0)
  assert.equal(joint.position.y, 1)
  joint.position.y = -2
  blend(actor, 0.16)
  assert.equal(joint.position.y, -2)
  assert.equal(actor.fade, null)
})
test('a moving head carries its momentum into a turn and ends on the new pose', () => {
  const hinge=new Group(), model=new Group()
  const actor={model,rig:{modern:true,hinge,arms:[],forearms:[],ears:[]},joints:[model,hinge]}
  const dt=1/60
  blend(actor,dt)
  hinge.rotation.y=.04
  blend(actor,dt)
  transition(actor,.2)
  for(let i=0;i<34;i++){
    hinge.rotation.y=-.3
    model.rotation.y=2.85
    blend(actor,dt)
    if(!i)assert.ok(hinge.rotation.y>.06 && hinge.rotation.y<.09)
    if(i===13)assert.ok(actor.fade,'a half turn needs more time than a nod')
  }
  assert.equal(actor.fade,null)
  assert.ok(Math.abs(hinge.rotation.y+.3)<1e-5)
})
test('gallery-only alternatives do not enter the public clip library', () => {
  assert.ok(['run', 'idle', 'walk', 'roundhouse'].every((name) => name in clips))
  for (const name of Object.keys(candidates)) assert.ok(!(name in clips))
})
