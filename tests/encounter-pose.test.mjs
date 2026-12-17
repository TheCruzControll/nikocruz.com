import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3} from 'three'
import {footprints} from '../src/guys/footprints.mjs'
import {choose} from '../src/guys/interests.mjs'
import {resident} from '../src/guys/resident.mjs'
import {approachTiming,projectedDepth,restAt,restTiming,seconds,stepCount,travelPose,travelProgress,travelSeconds,villagePose} from '../src/guys/village-motion.mjs'
import {seatedHeight} from '../src/guys/seat.mjs'
import {suspend,landPose} from '../src/guys/carry.mjs'
import {residents} from '../src/guys/kit.mjs'
import {ballPose,ballContact,contactAt,perchPose,response,strikeReach,track} from '../src/guys/encounter-pose.mjs'
import {ballRadius} from '../src/guys/positions.mjs'

test('walking to the bench shortens only the stationary turns on long approaches',()=>{
  for(const length of [1.8,4.5,5.2,8]){
    const walk=approachTiming(length)
    const turn=Math.min(.54,.12*length)
    assert.ok(Math.abs(walk.seconds-2*turn-.76*length)<1e-9)
    assert.equal(walk.phase(0),0)
    assert.equal(walk.phase(walk.seconds),1)
    for(let i=0;i<=100;i++){
      const progress=walk.phase(turn+.76*length*i/100)
      assert.ok(Math.abs(progress-(.12+.76*i/100))<1e-9)
    }
  }
})

test('the reach used to approach a resting ball matches each visible hand at impact',()=>{
  for(const r of Object.values(residents)){
    const m=resident(r,false),rig=m.userData.rig
    const size=r.head==='Human'?1.065:r.head==='Squirrel'?.875:.915
    const body=new Group().add(m),base=new Group().add(body)
    base.position.set(1.2,.8,-2)
    base.scale.set(size,size,.26*size)
    body.rotation.set(.099,.08,0,'YXZ')
    const a={base,size,rig,neutral:()=>restAt(rig,0)}
    const reach=strikeReach(a,ballRadius)
    for(const [j,side] of [-1,1].entries()){
      assert.ok(reach[j]>0)
      const x=base.position.x+side*reach[j]
      const gap=t=>{
        a.neutral()
        ballPose(rig,'nudge',t,side,3)
        const hit=ballContact(rig,side,base.position.y,ballRadius,size)
        return side*(x-hit.x)
      }
      assert.ok(Math.abs(gap(contactAt))<1e-6)
      if(r.prop==='Flower'&&side===1){
        for(let i=40;i<51;i++)assert.ok(gap(i/100)>0,'paw passed through a stationary ball during wind-up')
      }
    }
    m.userData.dispose()
  }
})

test('both palms stay tangent to the stopped ball across the body plans',()=>{
  for(const r of Object.values(residents))for(const fine of [false,true]){
    const model=resident(r,fine),rig=model.userData.rig
    const unit=.79
    model.scale.set(unit,unit,.26*unit)
    model.position.set(3,.807,-2.3)
    for(const side of [-1,1]){
      for(let frame=48;frame<=56;frame++){
        ballPose(rig,'nudge',frame/100,side,2.4)
        const center=ballContact(rig,side,model.position.y,.186*unit,unit)
        const palm=rig.hands[side>0?1:0].getWorldPosition(new Vector3())
        assert.ok(Math.abs(center.y-model.position.y-.186*unit)<.0001)
        assert.ok((center.x-palm.x)*side>0)
        const mesh=rig.palms[side>0?1:0],point=new Vector3()
        const vertices=mesh.geometry.attributes.position
        let nearest=Infinity
        for(let i=0;i<vertices.count;i++){
          point.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld)
          nearest=Math.min(nearest,Math.hypot(center.x-point.x,center.y-point.y))
        }
        assert.ok(Math.abs(nearest-.186*unit)<1e-6,r.name+' contact '+frame)
      }
    }
    model.userData.dispose()
  }
})
test('a ball return transfers weight across two planted feet, then settles',()=>{
  for(const name of Object.keys(residents)){
    const model=resident(residents[name],false)
    const rig=model.userData.rig
    for(const side of [-1,1]){
      // Start in the resident's actual stance, including the boxer's lead foot.
      restAt(rig,0)
      const ground=rig.feet.map(foot=>foot.getWorldPosition(new Vector3()))
      for(let frame=0;frame<=100;frame++){
        ballPose(rig,'nudge',frame/100,side,2.4)
        const shift=side*rig.body.position.x
        if(frame===30)assert.ok(shift<-.032,name+' did not load the back leg')
        if(frame===55)assert.ok(shift>.032,name+' did not follow the stroke')
        if(frame===100)assert.equal(Math.abs(shift),0)
        for(const [j,foot] of rig.feet.entries()){
          const ankle=foot.getWorldPosition(new Vector3())
          assert.ok(ankle.distanceTo(ground[j])<1e-5,name+' slid at '+frame)
          const pad=foot.localToWorld(new Vector3(0,-.158,0))
          assert.ok(Math.abs(pad.y)<1e-5,name+' lifted a sole at '+frame)
          assert.ok(foot.getWorldDirection(new Vector3()).z>.9999)
        }
      }
    }
    model.userData.dispose()
  }
})

test('watching with one eye lasts through the moment of closest approach',()=>{
  const rig={home:{x:0,y:0},hinge:{rotation:{x:0,y:0}},print:i=>rig.index=i}
  for(const offset of [-2,-.07,0,.07,2]){
    rig.index=null
    track(rig,offset,.9,.86,true)
    assert.equal(rig.index,offset<0?7:4)
  }
})
test('the first ball roll gives three distinct choices from one signal',()=>{
  const reactions=['Fashion','Yuzu','Boh Boh'].map(id=>response(residents[id],'ball').action)
  assert.deepEqual(reactions,['watch','peek','nudge'])
})

// Return the stationary mark under the tread in its flat pose. During
// heel strike or push-off the ankle travels around the supporting edge.
function footprintMark(rig,j) {
  const foot=rig.feet[j]
  if(!rig.soles)return foot.localToWorld(new Vector3(0,-.158,0))
  const contact=new Vector3()
  let low=Infinity, depth=0
  for(const {y,z} of rig.soles[j]){
    const point=rig.body.worldToLocal(foot.localToWorld(new Vector3(0,y,z)))
    if(point.y<low){
      contact.copy(point)
      low=point.y
      depth=z
    }
  }
  contact.z-=depth
  return rig.body.localToWorld(contact)
}

test('a trip up to the seat faces the rise, keeps one foot down and ends with feet together',()=>{
  for(const recipe of Object.values(residents)){
    const model=resident(recipe,false)
    const body=new Group()
    body.add(model)
    body.rotation.y=-.51
    const rig=model.userData.rig
    const actor={model,rig,body,size:1}
    let prev
    for(let i=0;i<=180;i++){
      const t=i/180
      travelPose(actor,'walk',t,.42,2.17)
      const phase=travelProgress(t)
      const heading=model.rotation.y+body.rotation.y
      if(t>.22&&t<.78)assert.ok(Math.cos(heading)<-.88,'facing uphill')
      if(t===1)assert.ok(Math.abs(model.rotation.y)<.001)
      const feet=rig.feet.map((foot,j)=>{
        const p=model.worldToLocal(footprintMark(rig,j))
        return [p.z+phase*Math.hypot(.42,2.17/projectedDepth),p.y-rig.footing[j]]
      })
      assert.ok(Math.abs(Math.min(...feet.map(p=>p[1])))<.0001,recipe.name+' planted sole')
      if(prev&&phase>0&&phase<1){
        const shift=Math.min(...feet.map(([z],j)=>Math.abs(z-prev[j][0])))
        assert.ok(shift<.0025,recipe.name+' stance drift '+shift)
      }
      prev=feet
    }
    assert.ok(Math.abs(prev[0][0]-prev[1][0])<1e-5)
    model.userData.dispose()
  }
})

test('the supporting ankle stays on its mark from touchdown through the closing turn',()=>{
  for(const recipe of Object.values(residents)){
    const model=resident(recipe,false)
    const body=new Group()
    body.add(model)
    body.rotation.y=-.51
    const rig=model.userData.rig
    const actor={model,rig,body,size:1,perch:{}}
    const final=rig.feet.map(foot=>foot.getWorldPosition(new Vector3()))
    const dx=1.52,dy=1.28
    const steps=stepCount(rig,'walk',dx,dy,1)
    const pivot=1
    let lifted=0,turnSamples=0
    for(let i=120;i<=180;i++){
      const t=i/180,progress=travelProgress(t)
      if(Math.round(progress*steps)!==steps)continue
      body.position.set((progress-1)*dx,(progress-1)*dy,0)
      travelPose(actor,'walk',t,dx,dy)
      const planted=rig.feet[pivot].getWorldPosition(new Vector3())
      const swing=rig.feet[1-pivot].getWorldPosition(new Vector3())
      lifted=Math.max(lifted,swing.y-planted.y)
      assert.ok(Math.abs(planted.x-final[pivot].x)<.0001,recipe.name+' lateral drift '+(planted.x-final[pivot].x))
      assert.ok(Math.abs(planted.y-final[pivot].y)<.0001,recipe.name+' vertical drift '+(planted.y-final[pivot].y))
      if(progress<1)turnSamples++
      else assert.ok(planted.distanceTo(final[pivot])<.0001,recipe.name+' planted ankle')
    }
    assert.ok(turnSamples>6)
    assert.ok(lifted>.075,recipe.name+' step height '+lifted)
    model.userData.dispose()
  }
})

test('a planted foot holds its screen position on a level, uphill and downhill walk',()=>{
  for(const [name,recipe] of Object.entries(residents)){
    const model=resident(recipe,false)
    const body=new Group()
    body.add(model)
    body.rotation.set(.099,-.22,0,'YXZ')
    const rig=model.userData.rig,actor={model,rig,body,size:1}
    for(const [dx,dy] of [[2,0],[1.2,-1.74],[-1.42,1.6]]){
      const count=stepCount(rig,'walk',dx,dy,1)
      let last,mark
      for(let frame=0;frame<=240;frame++){
        const t=frame/240,progress=travelProgress(t)
        const contact=Math.round(progress*count)
        body.position.set(progress*dx,progress*dy,0)
        travelPose(actor,'walk',t,dx,dy)
        const inside=Math.sin(Math.atan2(dx,-dy/projectedDepth)-body.rotation.y)>0?1:0
        const foot=footprintMark(rig,(contact+inside)%2)
        assert.ok(Math.abs(foot.y-contact*dy/count)<.0001,name+' vertical slide at '+frame)
        if(contact!==last)mark=foot.x
        assert.ok(Math.abs(foot.x-mark)<.002,name+' lateral slide at '+frame)
        last=contact
      }
      villagePose(rig,'rest',.38)
      assert.deepEqual(rig.footing,[0,0])
    }
    model.userData.dispose()
  }
})

test('the walk keeps an unhurried beat and reaches with the foot, including short legs on a diagonal',()=>{
  for(const [name,recipe] of Object.entries(residents)){
    const model=resident(recipe,false),body=new Group()
    body.add(model)
    const rig=model.userData.rig,actor={model,rig,body,size:1}
    for(const [dx,dy] of [[2.1,0],[1.16,-1.7],[1.47,1.25],[-1.31,.46],[0,2.1],[-.18,-2.03],[.42,2.17]]){
      body.rotation.set(.099,-.22,0,'YXZ')
      const total=travelSeconds(actor,'walk',dx,dy)
      const steps=stepCount(rig,'walk',dx,dy,1)
      const bends=[]
      let last=0,fastest=0
      for(let frame=0;frame<=240;frame++){
        const t=frame/240,phase=travelProgress(t)*steps
        fastest=Math.max(fastest,(phase-last)*240/total)
        last=phase
        if(t<.22||t>.78)continue
        travelPose(actor,'walk',t,dx,dy)
        for(const calf of rig.calves)bends.push(calf.rotation.x)
        for(const thigh of rig.legs)assert.ok(-thigh.rotation.x<1.42,name+' knee reached hip height')
        if(Math.abs(phase-Math.round(phase))>.46)
          for(const calf of rig.calves)assert.ok(calf.rotation.x<.65,name+' knee folded at footfall')
      }
      assert.ok(fastest<=2.91,name+' rushed through '+fastest+' steps/s')
      bends.sort((a,b)=>a-b)
      assert.ok(bends[bends.length/2]<.61,name+' stayed crouched')
      assert.ok(bends.at(-1)<1.18,name+' folded a leg under the body')
      assert.ok(total>=travelSeconds(actor,'follow',dx,dy))
    }
    villagePose(rig,'rest',.5)
    assert.equal(rig.body.position.z,0)
    model.userData.dispose()
  }
})

test('the pelvis keeps moving across a support change, even when both feet are planted',()=>{
  for(const recipe of Object.values(residents)){
    const model=resident(recipe,false),body=new Group()
    body.add(model)
    const rig=model.userData.rig,actor={model,rig,body,size:1}
    const dx=5.22, duration=travelSeconds(actor,'walk',dx,0)
    for(const fps of [30,60,120]){
      let last
      for(let frame=Math.ceil(duration*fps*.25);frame<duration*fps*.75;frame++){
        const t=frame/(fps*duration)
        body.position.x=dx*travelProgress(t)
        travelPose(actor,'walk',t,dx,0)
        const hip=rig.body.getWorldPosition(new Vector3()).x
        if(last){
          const rate=(hip-last.hip)/(body.position.x-last.x)
          assert.ok(rate>.55 && rate<1.45,recipe.name+' stalled or surged at '+fps+' fps, ratio '+rate)
        }
        last={hip,x:body.position.x}
      }
    }
    model.userData.dispose()
  }
})

test('the first and last boot exchanges stay close to the cruising hip height',()=>{
  const model=resident(residents.Fashion,false),body=new Group()
  body.add(model)
  const rig=model.userData.rig,actor={model,rig,body,size:1},distance=5.22
  const steps=stepCount(rig,'walk',distance,0,1)
  const drop=Array(steps).fill(0)
  for(let i=0;i<=600;i++){
    const t=i/600,phase=travelProgress(t)*steps
    if(phase===steps)continue
    travelPose(actor,'walk',t,distance,0)
    const step=Math.floor(phase)
    drop[step]=Math.max(drop[step],-rig.body.position.y/rig.height)
  }
  const middle=Math.max(...drop.slice(1,-1))
  assert.ok(Math.max(drop[0],drop.at(-1))<middle+.025,JSON.stringify(drop))
  model.userData.dispose()
})

test('Niko rolls the boot from heel to toe, then clears the ground between steps',()=>{
  const model=resident(residents.Fashion,false),body=new Group()
  body.add(model)
  const rig=model.userData.rig, actor={model,rig,body,size:1}
  const distance=2.1
  const count=stepCount(rig,'walk',distance,0,actor.size)
  const high={heel:0,toe:0,swing:0}
  let flat=0
  for(let i=0;i<=300;i++){
    const t=i/300,p=travelProgress(t)
    if(p*count<1||p*count>count-1)continue
    body.position.x=distance*p
    travelPose(actor,'walk',t,distance,0)
    const mark=Math.round(p*count)
    const j=(mark+1)%2
    const contact=k=>rig.soles[k].map(({y,z})=>rig.feet[k].localToWorld(new Vector3(0,y,z)).y)
    const heights=contact(j),air=Math.min(...contact(1-j))
    assert.ok(Math.abs(Math.min(...heights))<1e-5,'stance heel or forefoot on grass')
    assert.ok(air>-.00001,'free boot clears grass')
    high.swing=Math.max(high.swing,air)
    if(p*count<mark-.36)high.toe=Math.max(high.toe,heights.at(-1))
    if(p*count>mark+.32)high.heel=Math.max(high.heel,heights[1])
    if(heights[1]<.003 && heights.at(-2)<.02)flat++
  }
  assert.ok(flat>16 && high.swing>.025 && high.toe>.069 && high.heel>.07,JSON.stringify({flat,high}))
  model.userData.dispose()
})

test('the hips rise and settle once per step and the free boot clears the exchange',()=>{
  for(const [name,recipe] of Object.entries(residents)){
    const model=resident(recipe,false),rig=model.userData.rig,body=new Group().add(model)
    const actor={model,rig,body,size:1}
    for(const action of ['walk','follow']){
      const distance=action==='walk'?5.22:10*rig.body.scale.z
      const steps=stepCount(rig,action,distance,0,1)
      const rate=steps*(travelProgress(.6)-travelProgress(.4))/.2
      const hips=[]
      for(let i=0;i<=60;i++){
        const t=.5+(i/60-.5)/rate
        travelPose(actor,action,t,distance,0)
        hips.push(rig.legs[0].getWorldPosition(new Vector3()).y/rig.height)
        if(rig.soles&&action==='walk'&&i===45){
          const free=(steps/2)%2
          const floor=rig.soles[free].map(({y,z})=>rig.feet[free].localToWorld(new Vector3(0,y,z)).y)
          assert.ok(Math.min(...floor)>.008,'Heel skims before finishing the reach')
        }
      }
      // From one exchange to the next the endpoints are at the same
      // height. Any travel beyond one rise and fall is an extra bob.
      const span=Math.max(...hips)-Math.min(...hips)
      const travel=hips.slice(1).reduce((sum,y,i)=>sum+Math.abs(y-hips[i]),0)
      assert.ok(span>.02&&Math.abs(travel-2*span)<.001,name+' '+action+' '+JSON.stringify({span,travel}))
    }
    model.userData.dispose()
  }
})

test('a steep uphill turn sweeps the foot without hiking the knee',()=>{
  for(const [name,recipe] of Object.entries(residents)){
    const model=resident(recipe,false),rig=model.userData.rig,body=new Group()
    body.add(model)
    body.rotation.set(.099,0,0,'YXZ')
    for(const action of ['walk','follow']){
      for(let frame=0;frame<=24;frame++){
        travelPose({model,rig,body,size:1},action,frame/200,.34,2.21)
        assert.ok(rig.calves.every(c=>c.rotation.x<1.58),name+' folded a knee at '+frame)
        assert.ok(rig.legs.every(leg=>-leg.rotation.x<1),name+' lifted a knee at '+frame)
      }
    }
    model.userData.dispose()
  }
})

test('a moving run lifts the back heel and carries the hips over each footfall',()=>{
  for(const [name,recipe] of Object.entries(residents)){
    const model=resident(recipe,false),rig=model.userData.rig,body=new Group()
    body.add(model)
    const actor={model,rig,body,size:1}
    const distance=10*rig.body.scale.z,steps=stepCount(rig,'follow',distance,0,1)
    // Invert the constant-speed middle of the trip by sampling two
    // steps around its midpoint, without resetting at the loop seam.
    const cruise=steps*(travelProgress(.6)-travelProgress(.4))/.2
    const hips=[]
    for(let frame=0;frame<=120;frame++){
      const t=.5+(frame/60-1)/cruise
      const phase=steps*travelProgress(t)
      body.position.x=phase*distance/steps
      travelPose(actor,'follow',t,distance,0)
      hips.push(rig.body.getWorldPosition(new Vector3()).y/rig.height)
      const feet=rig.feet.map((_,j)=>footprintMark(rig,j)).sort((a,b)=>a.x-b.x)
      if(frame%60===30){
        assert.ok(feet[1].y>.07*rig.height,name+' dragged the leading toe')
        assert.ok(feet[0].y>feet[1].y+.05*rig.height,name+' left both feet level in flight')
      }
      const plant=Math.round(phase)
      if(Math.abs(phase-plant)<.14){
        const sole=footprintMark(rig,(plant+1)%2)
        assert.ok(Math.abs(sole.y)<1e-5,name+' lost contact')
        assert.ok(Math.abs(sole.x-(plant*distance/steps+rig.legs[1].position.x*rig.body.scale.x))<.002,name+' slid')
      }
    }
    for(const peak of [30,90]){
      for(let i=1;i<=12;i++){
        assert.ok(hips[peak-i]<hips[peak-i+1] && hips[peak+i]<hips[peak+i-1],name+' paused in flight near '+peak)
      }
    }
    model.userData.dispose()
  }
})

test('a running approach carries head weight smoothly uphill and downhill',()=>{
  // Same 16 ms interval and projected limit as the meadow replay. Cover
  // longer, steeper paths than the default chase, with every outfit.
  for(const [name,recipe] of Object.entries(residents)){
    const model=resident(recipe,false),rig=model.userData.rig,body=new Group()
    body.add(model)
    const actor={model,rig,body,size:1}
    for(const [dx,dy,yaw] of [[.34,2.21,.71],[1.2,-1.74,-.22],[-1.56,-.59,.71]]){
      body.rotation.set(.099,yaw,0,'YXZ')
      const frames=Math.ceil(travelSeconds(actor,'follow',dx,dy)/.016)
      let previous
      for(let i=0;i<=frames;i++){
        const t=i/frames,p=travelProgress(t)
        body.position.set(p*dx,p*dy,0)
        travelPose(actor,'follow',t,dx,dy)
        const point=rig.hinge.getWorldPosition(new Vector3())
        if(previous){
          const delta=Math.hypot(point.x-previous.x,point.y-previous.y)
          assert.ok(delta<.055,name+' moved '+delta+' on frame '+i+' crossing '+dy)
        }
        previous=point
      }
    }
    model.userData.dispose()
  }
})

test('a run has two flight phases per stride while walking keeps a supporting foot',()=>{
  for(const recipe of Object.values(residents)){
    const model=resident(recipe,false)
    const rig=model.userData.rig
    for(const action of ['walk','follow']){
      let airborne=false,lifts=0
      for(let i=0;i<=120;i++){
        villagePose(rig,action,.5,Math.PI*(i/60-.5))
        const low=Math.min(footprintMark(rig,0).y,footprintMark(rig,1).y)
        if(low>.03&&!airborne)lifts++
        airborne=low>.03
      }
      assert.equal(lifts,action==='follow'?2:0,recipe.name+' '+action)
    }
    model.userData.dispose()
  }
})

test('the faster cycle lifts the trailing heel and extends the leading leg',()=>{
  assert.ok(6/seconds.follow<3.5)
  for(const recipe of Object.values(residents)){
    const model=resident(recipe,false),rig=model.userData.rig
    for(const action of ['walk','follow']){
      villagePose(rig,action,.5,0)
      assert.ok(rig.calves.every(c=>c.rotation.x<.4),'extended stride')
      assert.ok(rig.legs[0].rotation.x>0&&rig.legs[1].rotation.x<0)
      villagePose(rig,action,.5,Math.PI/2)
      assert.ok(rig.calves[1].rotation.x<.4,'support leg')
      assert.ok(rig.calves[0].rotation.x<1.31,'passing knee')
      assert.ok(rig.calves[0].rotation.x>rig.calves[1].rotation.x,'heel lift')
    }
    model.userData.dispose()
  }
})

test('the host lifts the near boot clear of a pass and leaves both boots down for a butterfly',()=>{
  const model=resident(residents.Fashion,false),rig=model.userData.rig
  const heights=()=>rig.feet.map(foot=>foot.localToWorld(new Vector3(0,-.158,0)).y)
  for(const side of [-1,1]){
    ballPose(rig,'watch',.51,side,0)
    const feet=heights()
    assert.ok(feet[side===1?1:0]>.16)
    assert.ok(Math.abs(Math.min(...feet))<.0001)
    const near=side===1?1:0
    assert.ok(rig.feet[near].getWorldPosition(new Vector3()).z<0,'heel should step back')
    for(const t of [.4,.615]){
      ballPose(rig,'watch',t,side,0)
      assert.ok(heights().every(y=>Math.abs(y)<.0001),'brief dodge, no suspended kick')
    }
    villagePose(rig,'watch',.51)
    assert.ok(heights().every(y=>Math.abs(y)<.0001))
  }
  model.userData.dispose()
})

test('a scholar follows the departing ball while a device owner checks the screen',()=>{
  const plain=resident(residents.Mitzi,false)
  const tech=resident(residents.Tech,false)
  for(const side of [-1,1]){
    const m=plain.userData.rig,s=tech.userData.rig
    ballPose(m,'watch',.447,side,0)
    assert.ok(m.torso.rotation.z*side<-.23)
    ballPose(m,'watch',.715,side,0)
    ballPose(s,'watch',.715,side,0)
    assert.ok(m.torso.rotation.z*side>.31)
    assert.ok(Math.abs(s.torso.rotation.z)<.1)
    assert.ok(s.arms[0].rotation.x< -1)
    assert.ok(s.forearms[1].rotation.x<-.75)
  }
  plain.userData.dispose()
  tech.userData.dispose()
})

test('with the same grip the calico tucks, the tabby pulls in and the observer looks down',()=>{
  const carries=['Boh Boh','Yuzu','Mitzi'].map(name=>{
    const model=resident(residents[name],false)
    const r=model.userData.rig
    const grip={age:.6,vx:0,vy:0,tilt:0,spin:0,head:0}
    suspend(r,grip,1/60,1,1)
    const bend=r.calves[0].rotation.x
    const reach=r.arms[1].rotation.z+r.forearms[1].parent.rotation.z
    const look=r.hinge.rotation.x-r.home.x
    grip.age=1.15
    suspend(r,grip,1/60,1,1)
    const fold=reach-(r.arms[1].rotation.z+r.forearms[1].parent.rotation.z)
    const turn=r.hinge.rotation.y-r.home.y
    model.userData.dispose()
    return {bend,fold,look,turn}
  })
  const [calico,tabby,observer]=carries
  assert.ok(calico.bend>Math.max(tabby.bend,observer.bend)+.2)
  assert.ok(tabby.fold>.7&&tabby.turn<-.55)
  assert.ok(Math.max(calico.fold,observer.fold)<.3)
  assert.ok(observer.look>Math.max(calico.look,tabby.look)+.1)
})

test('cat ear tips keep their own side of the head through a grass landing',()=>{
  for(const ears of ['Point','Tuft','Fold']){
    const model=resident({...residents.Yuzu,ears},false),r=model.userData.rig
    const tips=r.ears.map(ear=>{
      const vertices=ear.children[0].geometry.attributes.position
      let top=0
      for(let i=1;i<vertices.count;i++)if(vertices.getY(i)>vertices.getY(top))top=i
      return new Vector3().fromBufferAttribute(vertices,top)
    })
    for(let frame=0;frame<=60;frame++){
      landPose(r,{age:frame/60,kind:'paws',impact:1})
      for(const [i,ear] of r.ears.entries()){
        const tip=ear.parent.worldToLocal(ear.localToWorld(tips[i].clone()))
        assert.ok(tip.x/ear.position.x>.6,ears+' folded across the crown at frame '+frame)
      }
    }
    model.userData.dispose()
  }
})

test('both soles stay down while the hips take the landing and recover',()=>{
  for(const recipe of Object.values(residents)){
    const model=resident(recipe,false),r=model.userData.rig
    for(let frame=0;frame<=60;frame++){
      const done=landPose(r,{age:frame/60,kind:r.cat?'paws':'feet',impact:1})
      if(frame===9)assert.ok(r.body.position.y<-.1*r.height)
      if(frame===60)assert.ok(done&&Math.abs(r.body.position.y)<.0001)
      for(const foot of r.feet){
        const sole=model.worldToLocal(foot.localToWorld(new Vector3(0,-.158,0)))
        assert.ok(Math.abs(sole.y)<.0001,recipe.name+' foot height '+sole.y)
      }
    }
    model.userData.dispose()
  }
})

test('the two palms lift together through an ordinary idle while the boots stay still',()=>{
  const model=resident(residents.Fashion,false), rig=model.userData.rig
  const samples=[]
  for(let f=0;f<180;f++){
    restAt(rig,f/30,0)
    samples.push(rig.hands.map(hand=>hand.getWorldPosition(new Vector3()).y))
    for(const foot of rig.feet){
      assert.ok(Math.abs(foot.localToWorld(new Vector3(0,-.158,0)).y)<1e-5)
    }
  }
  const lift=samples.map(([l,r])=>(l+r)/2)
  const beats=lift.filter((v,i)=>v>lift[i-1]&&v>lift[i+1]).length
  const range=(Math.max(...lift)-Math.min(...lift))/2.35
  assert.ok(beats>=4&&beats<=7,'palms lift '+beats+' times in six seconds')
  assert.ok(range>.043&&range<.119,'relative palm travel '+range)
  model.userData.dispose()
})

test('the board supports the pose with the feet forward through each seated glance', () => {
  for(const [name,r] of Object.entries(residents))for(const fine of [true,false]){
    const model=resident(r,fine), rig=model.userData.rig
    const local=node=>rig.body.worldToLocal(node.getWorldPosition(new Vector3()))
    for(let i=0;i<=40;i++){
      perchPose(rig,i*6.48/40)
      model.updateMatrixWorld(true)
      for(let j=0;j<2;++j){
        const hip=local(rig.legs[j])
        const knee=local(rig.calves[j])
        const foot=local(rig.feet[j])
        const sole=new Vector3(0,-1,0).transformDirection(rig.feet[j].matrixWorld)
        assert.ok(knee.z-hip.z>.19 && foot.z-knee.z>.16,name+' shins should extend')
        assert.ok(sole.z>(r.head==='Human'?.8:.923), name+' sole should face out')
        assert.ok(foot.y<hip.y && foot.y>hip.y-.18, name+' ankle height')
      }
    }
    model.userData.dispose()
  }
})

test('the hill contact points follow each planted sole, independently of hill depth and pickup',()=>{
  const contact=footprints()
  for(const recipe of Object.values(residents)){
    const anchor=new Group(),body=new Group()
    const model=resident(recipe,false),rig=model.userData.rig
    anchor.add(body)
    body.add(model)
    anchor.position.set(1.9,.32,-3.61)
    anchor.rotation.z=-.11
    anchor.scale.set(.59,.59,.59*.26)
    const atRest=()=>{
      anchor.updateMatrixWorld(true)
      return contact.project(anchor,rig).map(p=>p.clone())
    }
    const pads=atRest()
    for(const pad of pads) assert.ok(Math.abs(pad.y)<1e-6)
    assert.ok(pads[0].x<0&&pads[2].x>0)
    assert.ok(pads[1].z>pads[0].z&&pads[3].z>pads[2].z)
    rig.feet[0].rotation.x=-.49
    const flex=atRest()
    const length=recipe.shoes==='Paws'?.112:recipe.shoes==='Wraps'?.14:.204
    assert.ok(Math.abs(flex[1].y-flex[0].y-length*rig.height*Math.sin(.49))<1e-6)
    assert.ok(flex[2].distanceTo(pads[2])<1e-6)
    rig.feet[0].rotation.x=0
    body.rotation.y=Math.PI/2
    const turned=atRest()
    assert.ok(turned[1].x>turned[0].x+.08)
    body.position.y=.88
    const lifted=atRest()
    for(const [i,p] of lifted.entries()){
      assert.ok(Math.abs(p.y-.88)<1e-6)
      assert.ok(Math.abs(p.x-turned[i].x)<1e-6&&Math.abs(p.z-turned[i].z)<1e-6)
    }
    model.userData.dispose()
  }
})


test('the handheld clears the feet in Studio and on the folded jacket',()=>{
  const point=new Vector3()
  for(const [name,recipe] of Object.entries(residents)){
    const model=resident({...recipe,prop:'Computer'},true)
    const rig=model.userData.rig
    const {prop}=rig
    for(const bench of [false,true])for(let i=0;i<=32;i++){
      if(bench)perchPose(rig,6.48*i/32)
      else villagePose(rig,'sit',i/32)
      model.updateMatrixWorld(true)
      if(bench){
        const base=seatedHeight(rig), folded=seatedHeight(rig,.62)
        assert.ok(Number.isFinite(base)&&folded>base && folded-base<.12,name+' bench clearance')
      }
      for(const foot of rig.feet){
        const mesh=foot.children.find(o=>o.isMesh)
        const p=mesh.geometry.attributes.position
        for(let j=0;j<p.count;j++){
          prop.worldToLocal(mesh.localToWorld(point.fromBufferAttribute(p,j)))
          assert.ok(prop.geometry.boundingBox.distanceToPoint(point)>.02,name+' foot and computer at '+i)
        }
      }
    }
    model.userData.dispose()
  }
})

test('quiet guests never chase absent targets or reach for a missing flower', () => {
  for (const recipe of Object.values(residents)) {
    for (const hobby of ['Nature', 'Play']) {
      const guest = {...recipe, hobby}
      for (let seed = 0; seed < 64; seed++) {
        const action = choose(guest, 'quiet', {seed, hour: seed % 24})
        assert.ok(!['follow', 'sniff', 'jump'].includes(action))
      }
    }
  }
  assert.equal(choose(residents.Yuzu, 'flower'), 'sniff')
  assert.equal(choose({...residents['Boh Boh'], energy: 95}, 'bird'), 'follow')
})

test('long glances lead hand gestures that resolve before the next look',()=>{
  for(const [slot,r] of Object.values(residents).entries()){
    let count=0,prior=0
    for(let i=0;i<3600;i++){
      const {habit,look}=restTiming(r,i/60,slot)
      if(habit>0&&prior===0){
        count++
        assert.ok(look>0)
      }
      assert.ok(Math.abs(habit-prior)<.06)
      prior=habit
    }
    assert.ok(count>0&&count<12)
  }
})

test('a quiet minute has individually timed blinks and glances with an eye lead',()=>{
  const r=residents.Fashion
  const starts=new Set()
  for(let slot=0;slot<8;slot++){
    let prior={}, looks=0, blinkAt=-1, eyeAt=-1
    const blinks=[]
    for(let frame=0;frame<1800;frame++){
      const t=restTiming(r,frame/30,slot)
      assert.deepEqual(t,restTiming(r,frame/30,slot))
      if(t.blink>.5&&!(prior.blink>.5)){
        blinks.push(frame)
        blinkAt=frame
      }
      if(prior.blink>.5&&t.blink<=.5&&blinkAt>0)assert.ok([2,3,4,5].includes(frame-blinkAt))
      if(t.attend>.1&&!(prior.attend>.1))eyeAt=frame
      if(t.look>.1&&prior.look<=.1){
        assert.ok(eyeAt>=0&&frame-eyeAt>=3)
        looks++
      }
      prior=t
    }
    assert.ok(looks>=4&&blinks.length>=11)
    assert.ok(new Set(blinks.slice(1).map((v,i)=>v-blinks[i])).size>7)
    starts.add(blinks.slice(0,3).join())
  }
  assert.equal(starts.size,8)
})
