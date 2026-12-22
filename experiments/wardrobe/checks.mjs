import assert from 'node:assert/strict'
import {initial,Motion,mouth,rollAt} from './dynamics.mjs'
import {Batch,raster} from './render.mjs'
import {swatch} from './parts.mjs'
const b=new Batch(), w=320, draw=raster(w,w)
for(const study of ['Zip','Snap','Cloth','Turn']) for(const method of ['Authored','Springs','Hybrid']){
  const s={...initial(),study,method},m=new Motion()
  const frame=()=>{
    b.begin(0,0,.77,160,160);swatch(b,s,m)
    assert.ok(b.n<b.buf.length&&b.buf.subarray(0,b.n).every(Number.isFinite))
    return draw(b).slice()
  }
  const first=frame()
  if(study==='Zip')s.zip=.3271
  if(study==='Snap')s.open=true
  if(study==='Turn')s.inside=true
  if(study==='Cloth')s.grab={u:.51,v:.62,lift:74}
  for(let i=0;i<80;i++)m.step(s,1/60)
  assert.notDeepEqual(frame(),first)
  s.open=false;s.inside=false;s.grab=null;s.zip=.57
  for(let i=0;i<240;i++)m.step(s,1/60)
  assert.ok(m.z.every(q=>q>=-6&&Math.abs(q)<.02));assert.equal(s.snap,0);assert.equal(s.roll,0)
  m.reset(s);assert.deepEqual(frame(),first)
  console.log(study,method,'pass')
}
for(let i=0;i<=100;i++){
  const t=i/100; assert.equal(mouth(1-t,t),0);assert.equal(rollAt(t,0),0);assert.equal(rollAt(t,1),1)
}
