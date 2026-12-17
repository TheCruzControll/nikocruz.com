import {MathUtils} from 'three'
import {decide,hold,smooth} from './behavior.mjs'
import {guardBall,track,perchPose,seatedAttention} from './encounter-pose.mjs'
import {cadence,fatigueChange,seedValue} from './interests.mjs'
import {depthAt} from './ground.mjs'
import {sitOnGrass} from './seat.mjs'
import {approach,flowerPath,meadowPath} from './meadow-path.mjs'
import {wildlife,observe,examine,finishWildlife} from './wildlife.mjs'
import {transition} from './motion.mjs'
import {restAt,seconds,villagePose,travelPose,travelProgress,travelSeconds} from './village-motion.mjs'
import {paused} from '../motion'

const {clamp}=MathUtils
const {abs,min,max,sign,hypot}=Math
const position=a=>a.base.position
const distance=(a,point)=>hypot(position(a).x-point.x,position(a).y-point.y)/a.size
const travelling=action=>action==='walk'||action==='follow'

// One local decision maker for both saved guests and the home cast. The
// actual ball and bench solvers own their contacts and preempt a glance.
export function attention(people,active,talk,seat,follow,blockedByProp){
  let d,time=0,after=2.58,tick=0,flight
  const outside=wildlife()
  const eligible=a=>active(a)&&!a.encounter&&!talk.holds(a)&&(!a.perch||a.perch.settled)
  const nearby=(a,range=5)=>[...people.values()].filter(b=>b!==a&&eligible(b)&&distance(a,position(b))<range)
  // The walk owns the invitation. Cancelling it also frees the listener.
  function invited(a){
    for(const other of people.values()){
      const r=other.response
      if(r?.friend===a||r?.partner===a&&!r.replied)return true
    }
    return false
  }
  function company(a,reach){
    // Prefer a different face when two neighbors are about equally close.
    const rank=b=>distance(a,position(b))+
      (a.lastNeighbor===b.name||b.lastNeighbor===a.name?1.65:0)
    return nearby(a,reach).filter(b=>!b.response&&!b.perch?.welcome&&!invited(b)&&time>=(b.quietUntil??0))
      .sort((b,c)=>rank(b)-rank(c))
  }
  function releaseWing(){
    if (!flight) return
    flight.wing.busyUntil=time
    flight=null
  }
  function reset(a){
    if(flight?.actor===a)releaseWing()
    if(a.response){
      finishWildlife(a.response,time)
      a.rig.side=1
      a.response=null
      if(paused&&!a.play){
        a.neutral()
        if(a.perch)perchPose(a.rig,time-a.perch.at,a.index)
        else restAt(a.rig,time,a.index)
      }else transition(a,.22)
    }
  }
  function tumble(patient){
    // A stumble only lasts a second. Respond while the neighbor is
    // recovering, without interrupting a conversation or a prop action.
    const target=position(patient),reach=6
    const friends=[...people.values()].filter(a=>a!==patient&&a.traits?.personality==='Sisterly'&&
      !a.response&&!a.perch&&eligible(a)&&distance(a,target)<=reach)
      .sort((a,b)=>distance(a,target)-distance(b,target))
    for(const a of friends){
      if(!request(a,'tumble',target,{patient,reach}))continue
      after=max(after,time+1.6)
      return a
    }
  }
  function request(a,event,target,options={}){
    if(!a||!eligible(a))return false
    if(a.response){
      if(!options.direct || a.response.direct)return false
      reset(a)
    }
    const r=a.traits
    const gap=target?distance(a,target):0
    const reach=options.reach??(options.direct?Infinity:4)
    const ready=options.direct||!a.perch
    const seed=73*a.index+13*tick+(a.decisions||0)
    const action=decide(r,event,{seed,reach,distance:gap,
      active:a.response?.kind,tired:a.fatigue,avoid:a.avoid,
      mobile:!a.perch&&!a.placed,standing:!a.perch,terrain:abs(a.base.rotation.z)<=.115,
      hands:r.prop!=='Computer'||event!=='catch',hour:new Date().getHours(),
      nearby:!a.perch&&nearby(a,2.8).length>0,familiar:a.visits||0,observed:options.observed})
    if(action==='rest'||(!ready&&event==='quiet')||!seconds[action])return false
    const kind=a.perch&&action!=='peek'?'watch':action
    const side=options.side??(target?sign(target.x-position(a).x)||1:(seedValue(seed+6)>.5?1:-1))
    const delay=cadence(r,a.visits)+(options.delay||0)
    const response={...options,event,kind,target,side,start:time+delay,from:a.u}
    // An unplanned chase would end at an empty patch as soon as the
    // visitor flew away. Watch until a real destination becomes available.
    if(travelling(kind))response.kind='watch'
    a.response=response
    a.decisions=(a.decisions||0)+1
    a.quietUntil=time+(response.duration??seconds[response.kind])+delay+2.1+3*seedValue(seed+2)
    if(paused)pose(a,.52)
    return true
  }
  function approachProp(a,task,target,unit,arrive){
    if(!eligible(a)||a.placed||a.perch||a.response||invited(a)||paused)return false
    const path=approach(a,d,people,blockedByProp,task,target,unit)
    if(!path)return false
    return travel(a,path,{task,target,arrive})
  }
  function travel(a,path,goal){
    const start=time+.11+.44*cadence(a.traits,a.visits)
    // Only break into a jog for a reachable ball with room to run.
    // A short adjustment, a greeting or a trip to the bench stays a walk.
    const chase=goal.task==='ball'&&path.length>1.3&&a.traits.hobby==='Fitness'&&a.fatigue<.62
    const kind=chase?'follow':'walk'
    // Split a long, unhurried flower walk into two independent walks.
    // One response keeps the blossom reserved and makes pickup cancel
    // both the rest and the remaining walk together.
    // Let neighbors keep walking when someone has already planned a
    // break. Two similar routes otherwise produce matching sit cycles.
    const pause=goal.task==='flower'&&a.traits.quirk==='Sit halfway'&&path.length>=1.36&&
      time>=(a.nextPause??0)&&![...people.values()].some(b=>b.response?.halfway)
    const legs=pause?2:1
    const legTime=travelSeconds(a,kind,(path.to-path.from)*d.w/legs,path.dy/legs)
    const duration=pause?2*legTime+2.56+.84*(1-a.traits.energy/100):legTime
    a.response={...path,...goal,kind,start,duration,halfway:pause?legTime:null}
    a.quietUntil=start+duration+1
    return true
  }
  function visit(a){
    const fitness=a.traits.hobby==='Fitness'
    // Stop outside a neighbor's personal space, then greet them. A
    // seated neighbor can answer without giving up their seat.
    if(fitness||a.lastVisit==='flower'){
      for(const friend of company(a,4.9)){
        const target=position(friend)
        const side=sign(target.x-position(a).x)||1
        const u=friend.u-side*.895*(friend.size+a.size)/d.w
        if(abs(a.seedU-u)*d.w>3.13*a.size)continue
        const path=meadowPath(a,d,people,blockedByProp,u,depthAt(d,u,target.y-.16*a.size))
        if(!path||path.length<.72)continue
        const greeting={task:'greet',target,friend,arrive(){
          a.lastVisit='greet'
          a.response={kind:fitness?'joy':'wave',event:'neighbor',partner:friend,target,side,start:time,
            replied:friend.response?.partner===a}
        }}
        return travel(a,path,greeting)
      }
    }
    const spot=flowerPath(a,d,people,blockedByProp)
    if(!spot)return false
    const {path,bloom}=spot
    const side=sign(bloom.x-(path.to-.5)*d.w)||1
    return travel(a,path,{task:'flower',target:bloom,bloom,arrive(){
      a.lastBloom=bloom
      a.lastVisit='flower'
      const kind=a.traits.hobby==='Education'?a.rig.prop?'study':'examine':'sniff'
      a.response={kind,side,task:'flower',target:bloom,bloom,start:time,duration:kind==='examine'?3.58:seconds[kind]}
    }})
  }
  function cueRecord(a,target,play){
    // The needle drops at the bottom of the reach. If interrupted, the
    // response and its callback disappear together.
    a.response={kind:'cue',task:'music',target,side:sign(target.x-position(a).x)||1,
      start:time,duration:1.17,play,arrive(){
        a.response={kind:a.traits.hobby==='Music'?'dance':'listen',event:'music',target,start:time,
          side:sign(target.x-position(a).x)||1}
      }}
  }
  function signal(event,on,source,id,automatic=false){
    if(!on){
      for(const a of people.values())if(a.response?.event===event||a.response?.task===event)reset(a)
      return
    }
    if(!automatic){
      for(const a of people.values())if(a.response?.task===event)reset(a)
    }
    const hobby='Music'
    const pool=[...people.values()].filter(a=>eligible(a)&&(!id||a.name===id))
    const rank=a=>distance(a,source)-(a.traits.hobby===hobby?12:0)-
      (a.traits.personality==='Smug'?6:0)
    pool.sort((a,b)=>rank(a)-rank(b))
    let count=0
    for(const a of pool){
      if(automatic){
        if(a.response||a.perch?.welcome)continue
        if(request(a,event,source,{reach:Infinity,delay:.23+count*.41})&&++count>=1)break
        continue
      }
      if(!id && a.traits.hobby!==hobby && !a.perch && a.traits.personality!=='Smug')continue
      if(count && a.traits.hobby!==hobby && !a.perch)continue
      if(request(a,event,source,{direct:true,delay:count*.41})&&++count>=2)break
    }
  }
  function butterfly(a){
    // Borrow an existing visitor. Its normal path still updates each frame,
    // so easing back to that moving point leaves no discontinuity.
    const wing=d?.visitors.find(v=>v.body.visible&&!(time<v.busyUntil))
    if(!wing||!eligible(a)||flight||a.response?.direct)return false
    if(a.response)reset(a)
    const side=a.u>.5?-1:1
    flight={actor:a,wing,side,at:time,origin:wing.body.position.clone()}
    wing.busyUntil=time+4.1
    fly()
    request(a,'butterfly',wing.body.position,{flying:wing,side,direct:true,inPlace:!!a.perch})
    return true
  }
  function answer(a,partner){
    if(!partner||partner.response||!eligible(partner))return
    const observed=a.response?.event==='neighbor'?a.response.kind:undefined
    if(request(partner,'neighbor',position(a),{reach:5,partner:a,replied:true,observed})){
      a.lastNeighbor=partner.name
      partner.lastNeighbor=a.name
      a.visits=(a.visits||0)+1
      partner.visits=(partner.visits||0)+1
    }
  }
  function fly(){
    if(!flight)return
    const {actor:a,wing,side,at}=flight
    const age=paused?1.44:time-at
    if(!eligible(a)||age>=4.1||!wing.body.visible){
      flight=null
      return
    }
    const b=wing.body.position
    const close=hold(age,0,4.1,.8)
    // Lift into an arc above the ears before crossing the face.
    const offset=1.33-.637*age
    const x=position(a).x+side*a.size*offset
    const arch=smooth((1.22-abs(offset))/.59)
    const y=position(a).y+a.size*(a.rig.neck+.39+.153*Math.sin(age*3.28)+arch*.997)
    b.x+=(x-b.x)*close
    b.y+=(y-b.y)*close
    b.z+=(.81-b.z)*close
  }
  function step(layout,clock,dt){
    d=layout
    time=clock
    fly()
    for(const a of people.values()){
      if(a.response&&(!eligible(a)||paused))reset(a)
      if(!a.response&&a.rig.modern)a.fatigue=max(0,a.fatigue-dt*.021)
    }
    if(clock<after||paused)return
    after=clock+.53
    tick++
    const pool=[...people.values()].filter(a=>eligible(a)&&!a.response&&!invited(a))
    if(outside.notice(pool,d,clock))return
    // A newly planted flower precedes personal habits. One observer moves first.
    const rank=a=>seedValue(tick*13+a.index*61)
    pool.sort((a,b)=>rank(b)-rank(a))
    for(const a of pool){
      if(clock<(a.quietUntil??0))continue
      const flower=d.roots.findLast(f=>f.age>.28&&f.seed>a.lastSeed&&abs(f.u-a.u)*d.w<a.size*1.76&&abs(f.v*d.h-position(a).y)<a.size*1.44)
      const find=flock=>flock.find(b=>b.body.visible&&!(clock<b.busyUntil)&&distance(a,b.body.position)<3.1)
      const wing=find(d.visitors),bird=find(d.birds)
      let accepted=false
      if(flower){
        a.lastSeed=flower.seed
        accepted=request(a,'flower',{x:(flower.u-.5)*d.w,y:flower.v*d.h},{flower})
      }else if(!a.perch&&!a.placed&&clock>(a.walkAt??3+seedValue(a.index+53)*5)&&visit(a)){
        accepted=true
      }else if(wing||bird){
        const flying=wing||bird
        accepted=request(a,wing?'butterfly':'bird',flying.body.position,{flying})
        if(accepted&&a.response.kind==='jump')flying.busyUntil=a.response.start+seconds.jump
      }else if(!a.perch&&clock>5.2+seedValue(53*a.index)*8){
        const partner=company(a,4.7)[0]
        if(partner&&seedValue(71*tick+a.index)<a.traits.sociability/320){
          accepted=request(a,'neighbor',position(partner),{partner,reach:5})
        }else accepted=request(a,'quiet')
      }
      if(accepted){
        after=clock+1.37+1.28*seedValue(17*tick)
        return
      }
    }
  }
  function pose(a,still){
    const m=a.response
    if(!m)return false
    const {kind,target,side,start,partner,patient,flower,flying}=m
    const age=time-start
    const duration=m.duration??seconds[kind]
    const t=still??clamp(age/duration,0,1)
    if(!eligible(a)||(m.bloom&&!d.blooms.includes(m.bloom))||
      (m.friend&&(people.get(m.friend.name)!==m.friend||!eligible(m.friend)||m.friend.response?.to!=null))||
      (flying&&!flying.body.visible)||
      (partner&&(people.get(partner.name)!==partner||!eligible(partner)))||
      (patient&&(people.get(patient.name)!==patient||patient.obscured||distance(a,target)>m.reach||
        (patient.play&&patient.play.state!=='recover')||patient.response?.to!=null))||
      (flower&&!d.roots.includes(flower))){
      reset(a)
      return false
    }
    if(t>=1){
      finishWildlife(m,time)
      a.avoid=[kind,...a.avoid].slice(0,2)
      if(m.to!==undefined)a.walkAt=time+6.8+seedValue(11*a.index+tick)*5
      const rest=m.halfway?fatigueChange('rest',duration-2*m.halfway):0
      a.fatigue=clamp(a.fatigue+fatigueChange(kind,duration,m.length)+rest,0,1)
      a.quietUntil=max(a.quietUntil,time+1.45)
      // The butterfly finishes its arc after the resident has looked away.
      a.response=null
      a.rig.side=1
      transition(a,.22)
      m.arrive?.(a)
      return false
    }
    if(!m.started&&t>0){
      transition(a,.19)
      m.started=true
    }
    const rig=a.rig
    rig.side=side
    if(kind==='net'||kind==='birdwatch'){
      observe(a,m,t,time)
      return true
    }
    if(a.perch){
      seatedAttention(rig,m.event,t,side)
    }else{
      a.neutral()
      if(t<=0)restAt(rig,time,a.index)
      else{
        if(m.to!==undefined){
          const leg=m.halfway
          const sitting=leg&&age>=leg&&age<duration-leg
          const second=leg&&age>=duration-leg
          const phase=leg?(second?age-duration+leg:age)/leg:t
          const fraction=leg ? .5 : 1
          const progress=(second ? .5 : 0)+fraction*travelProgress(phase)
          a.u=MathUtils.lerp(m.from,m.to,progress)
          a.d=depthAt(d,a.u,m.fromY+progress*m.dy)
          a.offset=a.u-(a.seedU??a.u)
          seat(a,a.u,a.d)
          m.onGrass=!!sitting
          if(sitting){
            a.nextPause=time+24
            sitOnGrass(rig,(age-leg)/(duration-2*leg))
          }else{
            travelPose(a,kind,phase,(m.to-m.from)*d.w*fraction,m.dy*fraction)
          }
          follow(a)
          // An imitator needs to see the actual greeting. Others can
          // acknowledge the approach while the visitor is still walking.
          if(m.task==='greet'&&!m.noticed&&m.friend.traits.quirk!=='Imitate'&&m.duration-age<.53){
            m.noticed=true
            answer(a,m.friend)
          }
        }else if(kind==='examine'){
          examine(a,m,t)
          m.bloom.angle=-side*.285*hold(t,.2,.8,.26)
        }else if(kind==='cue'){
          const turn=side<0&&rig.prop
          if(turn)rig.side=1
          villagePose(rig,'nudge',t)
          // The deck is wider and higher than the ball. Lean across
          // its near corner with the free hand, leaving both feet down.
          const press=hold(t,.17,.79,.28)
          if(turn){
            a.model.rotation.y=-2.22*hold(t,0,1,.33)
            rig.arms[1].rotation.x-=.53*press
          }
          rig.torso.rotation.z-=rig.side*.099*press
          rig.arms[rig.side>0?1:0].rotation.z+=rig.side*.31*press
          rig.alignSpine()
          rig.holdFlower?.()
          if(t>=.49&&m.play){
            m.play()
            m.play=null
          }
        }else{
          const jump=villagePose(rig,kind,t)
          if(m.bloom){
            const dip=hold(t,.035,.958,.28)
            a.model.rotation.y+=side*(kind==='study'?.67:.89)*dip
            if(kind==='study'){
              rig.torso.rotation.x+=.156*dip
              rig.alignSpine()
            }
            m.bloom.angle=-side*.39*hold(t,.29,.84,.26)
          }
          a.dark.scale.x=1-.31*jump
        }
        if(flying&&kind==='jump'&&t<.6){
          const closest=rig.hands[side>0?1:0]
          if(closest)closest.getWorldPosition(m.palm??=target.clone())
          const reach=hold(t,.17,.58,.165)
          if(m.palm&&target.distanceTo(m.palm)<a.size*1.29)target.lerp(m.palm,reach)
        }
      }
    }
    if(target&&kind!=='doze'){
      // A fast responder can have less than 130 ms before the gesture.
      // Start the glance from the current gaze even on a short notice.
      m.seen??=time
      const lead=smooth(min(age+.13,time-m.seen)/.2)
      const focus=m.to!==undefined?lead*.74*(1-smooth(t/.2))+.5*smooth((t-.82)/.18):
        (still?1:lead)*(1-smooth((t-.73)/.25))
      const x=(target.x-position(a).x)/a.size
      // A resident's anchor is at ground level. Look into the other
      // face during the greeting, including when a friend is seated.
      const peer=patient??partner??m.friend
      const y=peer
        ? rig.neck+.47-(target.y+peer.size*(peer.rig.hinge.position.y+.47)-position(a).y)/a.size
        : rig.neck-(target.y-position(a).y)/a.size
      const near=kind==='examine'||kind==='study'||kind==='sniff'||kind==='listen'
      if(m.task==='ball'){
        // Keep looking down at the ball while the feet finish turning.
        // The walk rotates the entire model, including the neck.
        const sight=x-.22*Math.sin(a.body.rotation.y)
        const interest=.23+.75*smooth((time-m.seen)/.19)
        track(rig,sight,y,interest)
        const aim=rig.hinge.rotation.y-rig.home.y
        rig.hinge.rotation.y=rig.home.y+clamp(aim-.74*a.model.rotation.y*interest,-1.03,1.03)
        guardBall(rig,m.facing,interest)
      }else track(rig,x,y,focus*(near?.51:.78),kind==='peek')
      if(peer&&!a.perch&&!travelling(kind)){
        // Turn the shoulders into the conversation. The listener looks
        // back before answering, even when the answer is a small nod.
        const address=hold(t,0,.96,.193)
        const toward=clamp(Math.atan2(x,.82)-a.body.rotation.y,-1.16,1.16)
        rig.torso.rotation.y+=toward*.51*address
        rig.hinge.rotation.y=MathUtils.lerp(rig.hinge.rotation.y,rig.home.y+toward*.91,address)
        rig.alignSpine()
        rig.holdFlower?.()
      }
      if(kind==='peek'&&t>.695&&t<.84)rig.print?.(1)
      if(flower&&kind==='sniff'){
        const pull=hold(t,.18,.89,.21)
        flower.flower.angle=clamp(-side*.38*pull,-.53,.53)
      }
    }
    if(t>0&&kind==='nod'&&m.event==='neighbor'&&!a.perch){
      const nod=hold(t,.3,.76,.197)
      rig.torso.rotation.x+=.24*nod
      rig.hinge.rotation.x+=.14*nod
      if(a.traits.prop==='Computer'){
        // Lower the screen, give a curt salute with the free paw, then
        // steal a glance back at the device before going back to work.
        const salute=hold(t,.08,.7,.218)
        const read=hold(t,.585,1,.174)
        rig.arms[1].rotation.z+=1.16*salute
        rig.forearms[1].rotation.x-=.74*salute
        rig.arms[0].rotation.x-=1.04*read
        rig.forearms[0].rotation.x-=.81*read
        rig.hinge.rotation.x+=.322*read
        rig.hinge.rotation.y-=.338*read
      }
      rig.alignSpine()
      if(nod>.81)rig.print?.(1)
    }
    // Invite one idle neighbor to look at the flower. Keep the lens
    // beside the petals while the observer turns to share the find.
    if(m.bloom&&(kind==='examine'||kind==='study')&&t>.49){
      if(!m.offered){
        m.offered=true
        const witness=nearby(a,3.9).filter(b=>!b.response&&!b.perch?.welcome&&
          time>=(b.quietUntil??0)&&distance(b,m.bloom)<4.3)
          .sort((b,c)=>distance(b,m.bloom)-distance(c,m.bloom))[0]
        if(witness&&request(witness,'flower',m.bloom,{reach:4.3,delay:.12})){
          m.witness=witness
          witness.lastNeighbor=a.name
          a.lastNeighbor=witness.name
        }
      }
      if(m.witness&&people.get(m.witness.name)===m.witness&&eligible(m.witness)){
        const offer=hold(t,.54,.994,.124)
        const dir=sign(position(m.witness).x-position(a).x)
        rig.hinge.rotation.y=MathUtils.lerp(rig.hinge.rotation.y,rig.home.y+.734*dir,offer)
        rig.hinge.rotation.x-=.24*offer
        if(offer>.664)rig.print?.(2)
      }
    }
    if(t>0&&kind==='peek'&&m.event==='neighbor'&&!a.perch){
      // A reserved greeting holds one paw close to the chest, then
      // answers with a single, delayed nod.
      const pause=hold(t,.172,.851,.178)
      const nod=hold(t,.412,.64,.093)
      rig.hinge.rotation.x+=.294*nod
      rig.torso.rotation.y-=side*.45*pause
      rig.hinge.rotation.z+=side*.14*pause
      const paw=rig.prop?1:side>0?1:0
      rig.arms[paw].rotation.x-=1.02*pause
      rig.forearms[paw].rotation.x-=.691*pause
      rig.alignSpine()
      rig.holdFlower?.()
    }
    if(t>.245&&!m.replied){
      m.replied=true
      answer(a,partner)
    }
    return true
  }
  function layout(value){
    d=value
    releaseWing()
  }
  function undoFlight(){
    const current=flight
    return ()=>{
      if(!current || flight!==current)return
      if(paused)current.wing.body.position.copy(current.origin)
      if(current.actor.response?.flying===current.wing)reset(current.actor)
      else releaseWing()
    }
  }
  return {step,pose,request,tumble,approachProp,cueRecord,signal,reset,layout,fly,butterfly,undoFlight,
    visiting:()=>flight?.actor.name||null}
}
