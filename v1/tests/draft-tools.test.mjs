import test from 'node:test'
import assert from 'node:assert/strict'
import {applyTurn,localTurn,draftContext,resolveTurn,findParts,maxActions} from '../src/guys/draft-tools.mjs'
import {newDraft,residents,valid,disposition,starter} from '../src/guys/kit.mjs'
const op=(field,value,kind='set')=>({op:kind,field,value})
const run=(r,p,mode='edit')=>{
  const c=draftContext(r,13,mode)
  const proposal=localTurn(p,c)
  return applyTurn(c,p,resolveTurn(c,p,proposal))
}
test('a single calico conversation preserves all unrelated values and emits no saves',()=>{
  const {recipe:first}=run(newDraft(),'Make a sleepy calico in a cream sweater. She loves playing with a ball.','create')
  assert.ok(valid(first))
  assert.deepEqual([first.head,first.markings,first.expression,first.outfit,first.color,first.hobby],['Cat','Calico','Sleepy','Sweater','Cream','Play'])
  assert.ok(first.energy<25)
  const jacket=run(first,'Give her a denim jacket. Keep the rest.')
  assert.deepEqual(jacket.recipe,{...first,outfit:'Denim jacket',color:'Original'})
  const manual={...jacket.recipe,iris:'Amber',sociability:63}
  const {recipe:reserved}=run(manual,'Make her a little more aloof. Keep her coat.')
  assert.deepEqual(reserved,{...manual,sociability:55})
  for(const key of ['undo','redo'])assert.equal(localTurn(key,draftContext(reserved,2)).history,key)
  const {recipe:peppy}=run(reserved,'Try Peppy B, but keep her energy low and her hobby the same.')
  assert.deepEqual(peppy,{...reserved,...disposition('Peppy'),subtype:'B',energy:15})
  const show=run(peppy,'Show me how she reacts to a butterfly.')
  assert.deepEqual(show.recipe,peppy)
  assert.equal(show.event,'butterfly')
  assert.deepEqual(show.changes,[])
  assert.deepEqual(run(peppy,'Just give her the same boots as Niko. Don’t change the jacket.').recipe,{...peppy,shoes:residents.Fashion.shoes})
})
test('separate species, facial parts, hair, dye, camera views, alternatives and ambiguity',()=>{
  const tech=run(newDraft(),'A techy squirrel, glasses, Education, Cranky B. Keep him friendly.','create').recipe
  assert.equal(tech.head,'Squirrel')
  assert.equal(tech.hat,'Glasses')
  assert.equal(tech.hobby,'Education')
  assert.equal(tech.personality,'Cranky')
  assert.ok(tech.sociability>65)
  assert.equal(tech.subtype,'B')
  assert.ok(!findParts(tech,'tail').includes('Ringed'))
  const t=run(residents.Fashion,'Change just the bangs, then show me the side.')
  assert.deepEqual(run({...residents.Yuzu,color:'Original'},'Give her a green overall dress.').recipe,residents.Yuzu)
  assert.deepEqual(t.changes,['style'])
  assert.equal(t.view,'side')
  const alt=run(tech,'A glass astronaut helmet and glowing wings.')
  assert.equal(alt.alternatives.length,2)
  assert.deepEqual(run(tech,'Give her the blue one').recipe,tech)
  assert.equal(run(tech,'Give her the blue one').questions.length,1)
})
test('reject the entire turn before touching the input on a stale, invalid, locked or excessive operation',()=>{
  const before=Object.freeze({...residents.Yuzu})
  const c=draftContext(before,12)
  const p='Give her a denim jacket. Keep her eyes.'
  const ok=op('outfit','Denim jacket')
  for(const invalid of [
    op('energy','101'), op('energy','2.5'), op('eyeset','Wide'), op('hat','Spacesuit'),
    op('____','ok'), op('style','Fringe','publish'), {...op('color','Cream'),extra:'fail'},
    op('color','__proto__'),op('energy','-99','adjust'),op('version','2'),op('outfit','Vest'),
    {op:'show',field:'view',value:'about:blank'}
  ])assert.throws(()=>applyTurn(c,p,{operations:[ok,invalid]}),{code:'invalid'})
  assert.throws(()=>applyTurn(c,p,{operations:[ok]},13),/changed/)
  assert.throws(()=>applyTurn(c,p,{operations:Array(maxActions+1).fill(ok)}))
  assert.throws(()=>applyTurn(c,p,{operations:[ok],output:'text'}))
  assert.throws(()=>applyTurn(c,'Publish this as Niko',{operations:[ok]}))
  assert.throws(()=>applyTurn(c,'Show me a butterfly',{operations:[ok]}))
  assert.deepEqual(c.draft,before)
})
test('a classic draft can receive one supported part without becoming a new body',()=>{
  const r=starter(0)
  const c=draftContext(r,11)
  const t=applyTurn(c,'Change just the shoes',{operations:[op('shoes','Trainers')]})
  assert.deepEqual(t.recipe,{...r,shoes:'Trainers'})
})

test('an explicit preset override and a lock coexist, and eye dye cannot change eye shape',()=>{
  const c=draftContext({...residents.Yuzu,energy:88},12)
  const prompt='Try Peppy B, but keep her energy low and her hobby the same.'
  const choice={operations:[op('personality','Peppy'),op('subtype','B'),op('energy','15')]}
  const out=applyTurn(c,prompt,resolveTurn(c,prompt,choice))
  assert.deepEqual(out.recipe,{...c.draft,...disposition('Peppy'),subtype:'B',energy:15})
  assert.throws(()=>applyTurn(c,prompt,{operations:[...choice.operations,op('hobby','Play')]}))
  for(const extra of [op('eyeset','Wide'),op('glance','10'),op('sociability','25')])
    assert.throws(()=>applyTurn(c,'Give her blue eyes',{operations:[op('iris','Sky'),extra]}))
})

test('accessory edits preserve the species, clothing and temperament of all six starters',()=>{
  for(const r of Object.values(residents)){
    const heart=run(r,'Give me heart-shaped glasses').recipe
    assert.equal(valid(heart),true)
    assert.deepEqual(heart,{...r,hat:'Heart frames'})
    assert.deepEqual(run(heart,'Try star frames').recipe,{...r,hat:'Star frames'})
    assert.deepEqual(run(heart,'Keep the glasses, add a flower').recipe.hat,'Heart frames')
  }
})
