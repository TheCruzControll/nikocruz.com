import { MathUtils, Vector3, Quaternion } from 'three'
import { equip, putAway } from './field-gear.mjs'
import { hold, smooth } from './behavior.mjs'
import { track } from './encounter-pose.mjs'
import { restAt, villagePose } from './village-motion.mjs'

const {sin,PI,abs}=Math
const {lerp}=MathUtils
const upAxis=new Vector3(0,1,0), originGrip=new Vector3(), delta=new Vector3()
const aimed=new Quaternion(), rotate=new Quaternion()
const origin=a=>a.base.position
const palm=(rig,i,v)=>rig.base.worldToLocal(rig.hands[i].getWorldPosition(v))
const tip=new Vector3(), left=new Vector3(), right=new Vector3()

// Only use wildlife present in the current landscape. A bird must have
// enough visible flight left to finish the look before it exits the view.
export function wildlife(){
  let nextBird=7.9,nextNet=12.7,lastBird,lastNet
  function notice(pool,d,time){
    const free=pool.filter(a=>!a.perch?.welcome&&time>(a.restAfterDrop??0))
    if(time>=nextBird){
      const bird=d.birds.find(b=>b.body.visible&&abs(b.body.position.x)<.46*d.w&&
        b.body.position.x*Math.sign(b.body.scale.x)<.04*d.w)
      // Naturalists follow the flight overhead. The other observers
      // keep their magnifier or handheld out for discoveries on the ground.
      const observers=free.filter(a=>a.traits.hobby==='Nature'&&!a.rig.prop)
      const observer=observers.find(a=>a.name!==lastBird)||observers[0]
      if(observer&&bird){
        const target=bird.body.position
        observer.response={kind:'birdwatch',task:'birds',start:time,duration:4.07,flying:bird,target,side:1}
        lastBird=observer.name
        nextBird=time+25.7
        return true
      }
    }
    if(time<nextNet)return false
    const catchers=free.filter(a=>!a.perch&&['Nature','Play'].includes(a.traits.hobby)
      &&(a.rig.holdFlower||!a.rig.prop)&&a.u<1-1.74*a.size/d.w)
    const a=catchers.find(b=>b.name!==lastNet)||catchers[0]
    if(!a)return false
    const x=origin(a).x+a.size*1.39
    const wing=d.visitors.filter(b=>b.body.visible&&!(time<b.busyUntil)&&b.body.position.z<0)
      .sort((a,b)=>abs(a.body.position.x-x)-abs(b.body.position.x-x))[0]
    if(!wing)return false
    const duration=4.78
    a.response={kind:'net',task:'catch',side:1,start:time,duration,flying:wing,target:wing.body.position}
    wing.busyUntil=time+duration
    lastNet=a.name
    nextNet=time+24.6
    return true
  }
  return {notice}
}

export function finishWildlife(m,time){
  if(m?.kind==='net')m.flying.busyUntil=time
  putAway(m)
}

// The little glass is carried to the blossom. The look precedes the
// crouch, and the petals spring back before the hand comes down.
export function examine(a,m,t){
  const {rig}=a
  const {side}=m
  const lean=hold(t,.05,.78,.23)
  villagePose(rig,'sniff',t)
  const i=side>0?1:0
  // A small double take, then show the discovery with the free paw.
  const notice=hold(t,.39,.67,.108)
  const share=hold(t,.622,.982,.143)
  rig.hinge.rotation.z+=side*(.213*notice-.14*share)
  rig.hinge.rotation.y+=side*(.17*notice-.25*share)
  rig.hinge.rotation.x-=.261*share
  rig.torso.rotation.y=side*(.43*lean-.19*share)
  rig.arms[1-i].rotation.z-=side*.77*share
  rig.arms[1-i].rotation.x-=.485*share
  rig.forearms[1-i].rotation.x-=.31*share
  rig.torso.rotation.z=-side*.184*lean
  rig.alignSpine()
  rig.arms[i].rotation.set(-.315*lean,-side*.176*lean,-side*.108*lean,'YXZ')
  rig.forearms[i].rotation.x=-.66*lean-.53*notice
  const gear=m.gear??=equip(rig,'lens')
  palm(rig,i,gear.position)
  gear.scale.setScalar(hold(t,.024,.972,.12))
  gear.rotation.set(-.21,-.14*side,-side*(.64-.24*lean+.16*sin(t*PI*5)))
  rig.print?.(share>.61?2:side<0?5:6)
}

function watch(a,m,t){
  const {rig}=a
  const {hinge}=rig
  const x=(m.target.x-origin(a).x)/a.size
  const y=rig.neck-(m.target.y-origin(a).y)/a.size
  const lift=hold(t,.07,.948,.184)
  const aim=hold(t,0,1,.155)
  track(rig,x,y,aim)
  hinge.rotation.x+=.056*aim
  hinge.rotation.y*=1-.36*lift
  const gear=m.gear??=equip(rig,'birdwatch')
  for(let i=0;i<2;i++){
    const s=i?1:-1
    const arm=rig.arms[i].rotation
    arm.x=lerp(arm.x,-1.314,lift)
    arm.z=lerp(arm.z,-s*.44,lift)
    arm.y=lerp(arm.y,hinge.rotation.y*.65,lift)
    rig.forearms[i].rotation.x=lerp(rig.forearms[i].rotation.x,-1.054,lift)
  }
  // Lift from between the palms, then track the face on both standing
  // and seated bodies. The binoculars lower before the gaze returns.
  const look=tip.set(0,.352,.49).multiply(hinge.scale).applyQuaternion(hinge.quaternion).add(hinge.position)
  gear.position.lerpVectors(palm(rig,0,left),palm(rig,1,right),.5)
  gear.position.z+=.065
  gear.position.lerp(look,lift)
  gear.quaternion.copy(hinge.quaternion)
  gear.rotateX(.62*(1-lift))
  const size=hold(t,.046,.969,.115)*rig.hinge.scale.y
  gear.scale.setScalar(size)
  if(size<.02)return
  for(let i=0;i<2;i++){
    const s=i?1:-1
    const arm=rig.arms[i],link=gear.children[i]
    // Solve in shoulder space. Keep both links at their actual length
    // as the bird crosses from one side of the face to the other.
    const dest=tip.set(s*.216,-.14,.122)
    arm.parent.worldToLocal(gear.localToWorld(dest)).normalize()
    arm.parent.worldToLocal(rig.hands[i].getWorldPosition(delta)).normalize()
    rotate.setFromUnitVectors(delta,dest)
    aimed.copy(arm.quaternion).premultiply(rotate)
    arm.quaternion.slerp(aimed,lift)
    const end=gear.worldToLocal(rig.hands[i].getWorldPosition(delta))
    originGrip.set(s*.215,-.084,.121)
    link.position.lerpVectors(end,originGrip,.5)
    link.scale.y=end.distanceTo(originGrip)
    link.quaternion.setFromUnitVectors(upAxis,end.sub(originGrip).normalize())
  }
}

function sweep(a,m,t){
  const {rig}=a
  const raise=hold(t,.097,.856,.18), swing=hold(t,.286,.665,.133)
  const show=hold(t,.444,.842,.18)
  const recoil=hold(t,.405,.56,.076)
  const gear=m.gear??=equip(rig,'net')
  const wind=hold(t,.083,.414,.144)
  rig.torso.rotation.set(.32*swing-.09*wind,.41*swing-.21*wind,-.137*swing+.116*wind,'YXZ')
  rig.alignSpine()
  rig.arms[1].rotation.set(-.21-.54*swing,-.34*raise,.63*raise+.39*wind-.41*swing,'YXZ')
  rig.forearms[1].rotation.x=-.12-.46*show
  rig.holdFlower?.()
  palm(rig,1,gear.position)
  gear.scale.setScalar(hold(t,.071,.91,.094))
  gear.rotation.set(-.19+.146*show,.48-.76*swing,-.65+.42*wind-.74*swing+.16*recoil+.29*show,'ZXY')
  // The butterfly's underlying orbit is recomputed before every pose.
  // Draw it into the moving mouth of the net and let the same insect go.
  const hoop=gear.localToWorld(tip.set(0,1.068,.047))
  const visitor=m.target
  const arc=hold(t,.005,.976,.325)
  const caught=hold(t,.305,.848,.112)
  const up=Math.max(0,1-caught)
  const x=origin(a).x+a.size*(1.44+.157*sin(10*PI*t))
  const y=origin(a).y+a.size*(1.45+.19*sin(t*17)+.62*smooth((t-.7)/.18))
  visitor.x=lerp(visitor.x,lerp(x,hoop.x+.04*a.size*sin(t*49),caught),arc)
  visitor.y=lerp(visitor.y,lerp(y,hoop.y+.055*a.size*sin(t*34),caught),arc)
  visitor.y+=a.size*up*.51*sin(PI*arc)
  visitor.z=lerp(visitor.z,lerp(.74,hoop.z+.048,caught),arc)
  track(rig,(visitor.x-origin(a).x)/a.size,rig.neck-(visitor.y-origin(a).y)/a.size,hold(t,0,1,.184))
  if(t>.46&&t<.612)rig.print?.(2)
  if(t>.32&&t<.405)rig.print?.(3)
}

export function observe(a,m,t,time){
  if(!a.perch){
    a.neutral()
    restAt(a.rig,time,a.index)
  }
  if(m.kind==='net')sweep(a,m,t)
  else watch(a,m,t)
}
