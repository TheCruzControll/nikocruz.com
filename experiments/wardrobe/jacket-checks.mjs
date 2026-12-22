import assert from 'node:assert/strict'
import {initial,Motion} from './dynamics.mjs'
import {noro} from './noro.mjs'
import {Batch,raster} from './render.mjs'
const b=new Batch(),s={...initial(),study:'Jacket',zip:.81,hang:1},m=new Motion(),draw=raster(540,540)
m.reset(s)
function render(angle=0){
  b.begin(angle,0,1,270,270)
  const h=noro(b,s,m)
  assert.ok(b.n<=b.buf.length)
  assert.ok(b.buf.subarray(0,b.n).every(Number.isFinite))
  return h
}
const settle=()=>{for(let i=0;i<180;i++)m.step(s,1/60)}
render()
const rest=draw(b).slice()
const point=b.pick(330,270)
assert.ok(point&&point[2]>0)
assert.equal(b.pick(12,16),null)
s.grab={point,vector:[20,-15,25]}
settle()
const back=[point[0],point[1],-point[2]]
assert.deepEqual(m.deform(back.slice()),back)
assert.ok(m.deform(point.slice())[0]-point[0]>19.99)
render()
assert.notDeepEqual(draw(b),rest)
s.grab=null;settle()
assert.equal(m.anchor,null)
render()
assert.deepEqual(draw(b),rest)
console.log('Surface pick, empty space, one-sided pull and recovery passed')
for(const hang of [0,1]){
  s.hang=hang
  let last=Infinity
  for(let i=0;i<=100;i++){
    s.zip=i/100
    const seams=[]
    b.onJoin=p=>seams.push(p)
    const {zip}=render()
    for(const end of seams){
      assert.ok(Math.hypot(end[0]-zip[0],end[1]-zip[1],end[2]+3-zip[2])<.01,'Misaligned tape at '+s.zip)
    }
    delete b.onJoin
    assert.ok(zip[1]<last+1,'Unexpected reversal at '+s.zip)
    assert.ok(!i||last-zip[1]<14,'Unexpected jump at '+s.zip)
    last=zip[1]
  }
}
s.zip=.34713
s.open=true;s.second=false;s.inside=true;settle()
for(let i=0;i<18;i++){
  render(i*Math.PI/9)
  assert.deepEqual([s.snap,s.other,s.roll,s.zip],[1,0,1,.34713])
}
for(let i=0;i<60;i++){
  s.open=!s.open;s.inside=!s.inside;s.second=!s.second;s.zip=(i*.213)%1
  m.step(s,.033)
  render(.23*i)
}
s.open=false;s.inside=false;s.second=false;settle()
assert.deepEqual([s.snap,s.other,s.roll],[0,0,0])
s.open=true;s.inside=true;m.step(s,.02,true)
assert.equal(s.snap,1);assert.equal(s.roll,1)
console.log('Both zipper paths, angle retention, interruptions and reduced motion passed')
