// Preview the same decisions, actors and prop contacts without touching the hill.
import * as T from 'three'
import { butterfly } from '../butterfly'
import { stripe } from './catch.mjs'
import { recordPlayer } from './instruments.mjs'
import { resident } from './resident.mjs'
import { residents } from './kit.mjs'
import { studioFloor } from './pose.mjs'
import { ballContact, ballPose, contactAt, track } from './encounter-pose.mjs'
import { restAt, villagePose } from './village-motion.mjs'
import { hold, smooth } from './behavior.mjs'

export function rehearsal(world){
  const props=new Map()
  const point=new T.Vector3()
  const radius=.186
  let visible
  function prepare(event){
    if(event==='butterfly'){
      const visitor=butterfly()
      return {root:visitor.body,visitor}
    }
    if(event==='music')return recordPlayer()
    if(event==='ball'){
      const root=stripe()
      root.scale.setScalar(radius)
      return {root}
    }
    const friend=resident({...residents.Tech,hat:'None',prop:'None',color:'Butter'},true)
    const floor=studioFloor()
    const root=new T.Group()
    root.add(friend,floor)
    root.rotation.y=-.56
    return {root,friend,floor}
  }
  function clear(){
    if(visible)visible.root.visible=false
    visible=null
  }
  function draw(rig,act,t,still){
    const {event,action,delay,time}=act
    if(event==='quiet'){
      villagePose(rig,action,t)
      return
    }
    if(!props.has(event)){
      const entry=prepare(event)
      props.set(event,entry)
      world.add(entry.root)
    }
    visible=props.get(event)
    const {root,visitor,friend,floor}=visible
    root.visible=true
    const age=t*time/1000
    const progress=T.MathUtils.clamp((time*t-delay)/(time-delay),0,1)
    const envelope=hold(t,0,1,.14)
    if(event==='ball'){
      ballPose(rig,action,progress,1,age)
      const hit=action==='nudge'
      const center=ballContact(rig,1,0,radius,1,point)
      const end=contactAt+.19/2.7
      let x
      if(!hit)x=1.74-3.48*t
      else if(progress<contactAt){
        const u=t/(contactAt+(1-contactAt)*delay/time)
        x=T.MathUtils.lerp(1.78,center.x,1-(1-u)**2)
      }else x=T.MathUtils.lerp(center.x,1.83,smooth((progress-end)/(1-end)))
      root.position.set(x,radius,.37)
      root.rotation.z=(1.78-x)/radius
    }else{
      if(t*time<delay)restAt(rig,age)
      else villagePose(rig,action,progress)
      if(visitor){
        const spin=t*Math.PI
        const x=still ? .92 : 1.74-2.94*t
        const flyOver=1-T.MathUtils.smoothstep(Math.abs(x),.37,.94)
        const y=rig.neck+.4+.42*Math.sin(spin*1.3)+.056*Math.sin(spin*6)
        root.position.set(x,y+flyOver*(action==='jump'?.82:.57),.82)
        root.rotation.z=.29*Math.cos(spin*2)
        visitor.flap(.65+.55*Math.sin(age*27))
      }else if(friend){
        root.position.set(.85,0,0)
        villagePose(friend.userData.rig,'wave',Math.min(1,t*1.7))
        floor.follow(friend.userData.rig)
      }else{
        root.position.set(1.01,0,.1)
        root.scale.setScalar(.81)
        visible.draw(true,Math.max(0,age-(act.elapsed||0)),still)
        act.elapsed=age
      }
    }
    if(action!=='rest'&&action!=='doze'){
      const target=event==='neighbor'?1.56:root.position.x
      const down=event==='neighbor'?0:rig.neck-root.position.y
      track(rig,target,down,envelope*(event==='music'?.31:.72),action==='peek')
    }
  }
  function dispose(){
    const owned=new Set()
    for(const {root,friend} of props.values()){
      if(friend){root.remove(friend);friend.userData.dispose()}
      root.traverse(o=>{
        if(!o.isMesh)return
        owned.add(o.geometry)
        for(const m of [o.material].flat())owned.add(m)
      })
      world.remove(root)
    }
    for(const item of owned)item.dispose()
    props.clear()
  }
  return {draw,clear,dispose}
}
