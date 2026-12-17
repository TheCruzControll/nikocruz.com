import assert from 'node:assert/strict'
import test from 'node:test'
import {cadence,choose,familiarLine,fatigueChange,Reservations} from '../src/guys/interests.mjs'
import {newDraft,valid,residents,looks,disposition} from '../src/guys/kit.mjs'

test('the calico tracks a butterfly, greets sleepily and plays ball',()=>{
  const r=residents['Boh Boh']
  assert.deepEqual(['butterfly','neighbor','ball'].map(e=>choose(r,e,{tired:.16})),['watch','doze','nudge'])
})

test('all species can use all eight personalities, with distinct familiar replies for A and B',()=>{
  const greetings=new Map()
  for(const name of looks.personality){
    for(const r of [residents.Yuzu,residents.Tech,newDraft()]){
      const a={...r,...disposition(name),subtype:'A'}
      const b={...a,subtype:'B'}
      assert.ok(valid(a)&&valid(b))
      assert.equal(familiarLine(a,1),familiarLine(b,1))
      assert.notEqual(familiarLine(a,3),familiarLine(b,3))
      assert.ok(cadence(a,3)<=cadence(a,0))
      const event=name==='Sisterly'?'tumble':'neighbor'
      const action=choose(a,event)
      if(greetings.has(name))assert.equal(greetings.get(name),action)
      greetings.set(name,action)
      assert.equal(choose({...a,outfit:'Vest',hair:'Walnut',sociability:a.sociability-1},event),action)
    }
  }
  assert.deepEqual(Object.fromEntries(greetings),{Normal:'wave',Peppy:'joy',Sisterly:'check',Snooty:'peek',Lazy:'doze',Jock:'warm',Cranky:'nod',Smug:'flourish'})
})
test('the two Lazy cats keep their own hobbies and reactions to a passing ball',()=>{
  const calico=residents['Boh Boh'], tabby=residents.Yuzu
  for (const cat of [calico,tabby]) {
    assert.equal(cat.personality,'Lazy')
    assert.equal(choose(cat,'neighbor'),'doze')
  }
  assert.equal(choose(calico,'ball'),'nudge')
  assert.equal(choose(tabby,'ball',{mobile:false}),'peek')
  assert.equal(choose(tabby,'ball'),'peek')
  assert.equal(choose({...tabby,hobby:'Play'},'ball'),'nudge')
  assert.equal(choose(tabby,'flower'),'sniff')
})
test('Imitate copies a visible greeting once, without copying a task or overriding a direct request',()=>{
  const r=residents['Muay Thai']
  for(const seed of [0,1,27,54]){
    const needs={observed:'nod',seed}
    assert.equal(choose(r,'neighbor',needs),'nod')
    assert.equal(choose({...r,quirk:'Daydream'},'neighbor',needs),'warm')
    assert.equal(choose(r,'neighbor',{...needs,avoid:['nod']}),'warm')
    assert.equal(choose(r,'neighbor',{...needs,observed:'nudge'}),'warm')
    assert.equal(choose(r,'neighbor',{...needs,observed:'joy',terrain:false}),'warm')
    assert.notEqual(choose(r,'neighbor',{...needs,standing:false}),'nod')
    assert.notEqual(choose(r,'neighbor',{...needs,tired:1}),'nod')
    assert.equal(choose(r,'ball',needs),'nudge')
    assert.equal(choose({...r,...disposition('Sisterly')},'tumble',needs),'check')
  }
})
test('quiet observations restore energy between turns at the ball',()=>{
  for(const kind of ['watch','peek','study','listen','nod']){
    assert.ok(fatigueChange(kind,2)<0)
    assert.ok(fatigueChange(kind,2)>fatigueChange('doze',2))
  }
  const walk=fatigueChange('walk',3,2)
  assert.ok(walk>fatigueChange('walk',2,1))
  assert.ok(fatigueChange('follow',2,2)>walk)
  assert.ok(fatigueChange('net',4)>0)
  assert.ok(choose(residents['Boh Boh'],'ball',{tired:.95,avoid:['nudge']})!=='nudge')
  const rested=.95+5*fatigueChange('study',3.38)+4*fatigueChange('doze',3.9)
  assert.equal(choose(residents['Boh Boh'],'ball',{tired:rested}),'nudge')
})
test('a second greeting stays distinctive after the first reaction goes on cooldown',()=>{
  for(const personality of ['Snooty','Peppy']){
    const r={...residents.Yuzu,personality,hobby:'Education'}
    const first=choose(r,'neighbor')
    assert.equal(first,personality==='Snooty'?'peek':'joy')
    for(let seed=0;seed<16;seed++)
      assert.equal(choose(r,'neighbor',{avoid:[first],seed}),personality==='Snooty'?'nod':'wave')
  }
})
test('six interests compete for available activities and respect reach, other occupants, free hands and terrain',()=>{
  const r={...newDraft(),...disposition('Normal')}
  for(const [hobby,event,expected] of [
    ['Music','music','listen'],['Fashion','quiet','sleeve'],['Fitness','timer','warm'],
    ['Nature','flower','sniff'],['Education','flower','study'],['Play','ball','nudge']
  ]){
    const a={...r,hobby}
    assert.equal(choose(a,event),expected)
    assert.equal(choose(a,event,{distance:5,reach:2}),'rest')
    assert.equal(choose(a,event,{available:false}),'rest')
  }
  for(const limit of [{mobile:false},{hands:false},{terrain:false}])
    assert.notEqual(choose({...r,hobby:'Play'},'ball',limit),'nudge')
  const guest={...r,hobby:'Play'}
  assert.notEqual(choose(guest,'ball',{tired:.88,avoid:['nudge']}),'nudge')
  assert.equal(choose(guest,'ball',{seed:791}),choose(guest,'ball',{seed:791}))
})
test('two seats have independent, expiring reservations',()=>{
  const slots=new Reservations()
  assert.ok(slots.reserve('left','Cat',5))
  assert.equal(slots.reserve('right','Cat',5),false)
  assert.equal(slots.reserve('left','Squirrel',6),false)
  assert.ok(slots.reserve('right','Squirrel',6))
  slots.expire(5)
  assert.ok(slots.reserve('left','Calico',12))
  assert.equal(slots.slots.get('right').who,'Squirrel')
  slots.release('Squirrel')
  assert.equal(slots.slots.size,1)
})
