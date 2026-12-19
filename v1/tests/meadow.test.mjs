import test from 'node:test'
import assert from 'node:assert/strict'
import { skyline, groundAt, depthAt, pathDepth, layerAt, passBend, passHeight, rollAway, rollPast } from '../src/guys/ground.mjs'
import { meadowPath } from '../src/guys/meadow-path.mjs'
import { meadowActivity } from '../src/guys/meadow-activity.mjs'

const close = (a,b) => assert.ok(Math.abs(a-b)<1e-9, a+' differs from '+b)
const layout = tall => ({ w:tall?5:16, h:10, scale:80, tall, sky:u=>skyline(u,tall) })

test('a striped ball rolls through release, banks once at either margin and stops clear of the hitter',()=>{
  for(const dir of [-1,1]){
    const end={x:dir*2,edge:dir*5,floor:.74,bend:-.35}
    const roll=t=>rollAway(dir*4.6,1,end,dir*4,1.4,t)
    close(roll(0).x,dir*4.6)
    close(roll(0).y,1)
    let peak=0,last=4.6,back=false
    for(let i=1;i<=140;i++){
      const {x,y}=roll(i/100)
      assert.ok(Math.abs(x)<=5&&y>0)
      if(back)assert.ok(dir*x<=last)
      if(dir*x<last)back=true
      last=dir*x
      peak=Math.max(peak,last)
    }
    assert.ok(peak>4.97&&back)
    close(roll(1.4).x,end.x)
    close(roll(1.4).y,end.floor)
    close(roll(1.9).x,end.x)
    assert.ok(Math.abs(roll(1.39).x-end.x)<.002)
    const straight={x:dir*3,floor:1,bend:0}
    close(rollAway(0,1,straight,dir*4,1.5,.75).x,dir*2.25)
  }
})

test('a spectator pass rounds the turn without an apparent kick at either seam or the feet',()=>{
  // A nearly vertical approach and a horizontal exit were the worst case.
  for(const sign of [1,-1]){
    const b={origin:0,fromY:1,dest:sign*.22,floor:3,bend:0,approach:1.8,
      end:{x:sign*2,floor:3,seconds:1.6,bend:.15}}
    const sample=t=>rollPast(b,t)
    for(const t of [-.52,0,.52,b.end.seconds]){
      const dt=.0001,l=sample(t-dt),m=sample(t),r=sample(t+dt)
      for(const dim of ['x','y']){
        const before=(m[dim]-l[dim])/dt, after=(r[dim]-m[dim])/dt
        assert.ok(Math.abs(after-before)<.001,'velocity jump on '+dim+' at '+t)
      }
    }
    assert.ok(sign*(sample(.04).x-sample(-.04).x)>.07)
    assert.ok(sample(.04).y-sample(-.04).y>.04)
    close(sample(-b.approach).x,0)
    close(sample(-b.approach).y,1)
    close(sample(3).x,b.end.x)
    close(sample(3).y,b.end.floor)
  }
})
for (const tall of [true,false]) {
  const d=layout(tall), name=tall?'portrait':'landscape'
  test(name+' has one crest, with a continuous depth order and reversible placements',()=>{
    const h=Array.from({length:201},(_,i)=>d.sky(i/200))
    const peak=h.indexOf(Math.max(...h))
    assert.ok(peak>0&&peak<h.length-1)
    for(let i=1;i<h.length;i++){
      assert.ok(i<=peak?h[i]>h[i-1]:h[i]<h[i-1])
      if(i>1)assert.ok(h[i]-h[i-1]<h[i-1]-h[i-2])
      assert.ok(layerAt(i/200)>layerAt((i-1)/200))
      for(const z of [0,.1,.35,.8,1])close(depthAt(d,i/200,groundAt(d,i/200,z)),z)
    }
  })
  test(name+' feet and unobstructed passes stay on the same straight path across the crest',()=>{
    for(const [x0,x1] of [[.02,.99],[.94,.06],[.55,.55],[.15,.69]]){
      const y0=groundAt(d,x0,.14)
      for(const y1 of [Math.min(y0,groundAt(d,x1,0)),groundAt(d,x1,.09),groundAt(d,x1,.91)]){
        const bend=passBend(d,(x0-.5)*d.w,y0,(x1-.5)*d.w,y1,.5,[])
        assert.equal(bend,0)
        for(let k=0;k<=100;k++){
          const f=k/100,u=x0+(x1-x0)*f
          const z=pathDepth(d,u,y0,y1,f)
          assert.ok(z>=-1e-9&&z<=1)
          close(groundAt(d,u,z),y0+(y1-y0)*f)
          close(groundAt(d,u,z),passHeight(y0,y1,f,bend))
        }
      }
    }
  })
}
test('the ball chooses a clear arc once, keeping both contact heights and never leaving the field',()=>{
  const d=layout(false)
  const obstacle={x:0,width:.32,bottom:1.72,top:3.9,walker:true}
  const bend=passBend(d,-3,2,3,2,.8,[obstacle])
  assert.ok(bend<0)
  for(let k=0;k<=100;k++){
    const t=k/100, x=-3+6*t
    const y=passHeight(2,2,t,bend)
    if(k===0||k===100)close(y,2)
    if(Math.abs(x)<obstacle.width)assert.ok(y<obstacle.bottom)
    assert.ok(y>=0&&y<=groundAt(d,.5+x/d.w,0))
  }
})
test('walking checks the occupied and reserved foot positions on the route',()=>{
  const d=layout(false),a={u:.4,base:{position:{y:2}},height:2,size:.8}
  const b={u:.8,base:{position:{y:1}},height:2,size:.8}
  const route=()=>meadowPath(a,d,new Set([a,b]),()=>false,.52,depthAt(d,.52,2))
  close(route().dy,0)
  b.response={to:.5,depth:depthAt(d,.5,2)}
  assert.equal(route(),undefined)
  b.response={from:.62,to:.61,depth:depthAt(d,.61,2),fromY:2,dy:0}
  assert.ok(route())
  b.response={...b.response,from:.52,halfway:2}
  assert.equal(route(),undefined,'leaves the midpoint free for a planned rest')
  b.response=null
  b.u=.45
  b.base.position.y=2
  assert.equal(route(),undefined)
})
test('pickup, manual actions and occupied seats take priority over automatic ball play',()=>{
  const actor={index:0,size:1,fatigue:0,traits:{hobby:'Play'},base:{position:{x:0,y:1}}}
  const chosen=[]
  const focus={approachProp(a,task){chosen.push(task);a.response={task};return true},reset(a){a.response=null}}
  const activity=meadowActivity(new Set([actor]),focus,{canPlay:()=>false},()=>true,
    {position:{x:1,y:1}},()=>true,()=>{})
  actor.play=true
  activity.step(2,1,false)
  actor.play=false
  activity.step(3,1,false)
  actor.perch={}
  activity.step(6,1,false)
  actor.perch=null
  activity.defer(6.1)
  activity.step(9,1,false)
  assert.deepEqual(chosen,[])
  activity.step(11,1,false)
  assert.deepEqual(chosen,['ball'])
  activity.cancel('ball')
  assert.equal(actor.response,null)
})
