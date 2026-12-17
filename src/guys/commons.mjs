import * as T from 'three'
import { paused, onPause } from '../motion'
import { view } from '../edition.mjs'
import { attention } from './attention.mjs'
import { meadowActivity } from './meadow-activity.mjs'
import { approach } from './meadow-path.mjs'
import { fieldTools } from './field-tools.mjs'
import { makeBench, seatOffset } from './perch.mjs'
import { depthAt, groundAt, layerAt, pathDepth, passBend, passHeight, rollAway, rollPast } from './ground.mjs'
import { ballRadius, carryDepth, meadowUnit } from './positions.mjs'
import { seatedHeight, seatDepth, seatLevel, seatArc, coatThickness } from './seat.mjs'
import { stripe } from './catch.mjs'
import { shadow } from './pose.mjs'
import { hold, smooth } from './behavior.mjs'
import { transition } from './motion.mjs'
import { Reservations } from './interests.mjs'
import { ballContact, ballPose, contactAt, guardBall, perchPose, response, seatedAttention, settleSeat, track } from './encounter-pose.mjs'
import { approachTiming,projectedDepth,restAt,seconds,travelPose,travelProgress,travelSeconds } from './village-motion.mjs'

const { clamp, lerp, damp } = T.MathUtils
const { abs, min, max, sign } = Math
// The initial stop lasts through the push. A return starts on the last
// frame of hand contact, with the speed of that hand along the ground.
const pushSeconds=.132
// A tap can start a short exchange. Each return still needs a free,
// interested player. A roll addressed to one resident ends with them.
const rallyReturns=2

function bounce(age){
  if(age<0||age>=.47)return 0
  const first=age<.32
  const phase=first?age/.32:(age-.32)/.15
  return (first?.8:.18)*4*phase*(1-phase)
}

function control(id,label,click) {
  const el = document.createElement('button')
  el.type='button'
  el.dataset.prop=id
  el.setAttribute('aria-label', label)
  el.title=label
  el.onclick=click
  document.querySelector('#top .neighbors').prepend(el)
  return el
}
function place(el,{x,y},d,width,height){
  const w=max(width*d.scale,46), h=max(height*d.scale,46)
  if(el.style.width!==w+'px')el.style.width=w+'px'
  if(el.style.height!==h+'px')el.style.height=h+'px'
  el.style.transform='translate3d('+((x+d.w/2)*d.scale-w/2).toFixed(2)+'px,'+((d.h-y)*d.scale-h/2).toFixed(2)+'px,0)'
}

export function commons(scene, people, dimensions, talk, seat, follow, queue) {
  const bench=makeBench(), ball=stripe(), shade=shadow()
  const spin=new T.Quaternion(), rollAxis=new T.Vector3()
  ball.rotation.z=-.69
  scene.add(bench.root,ball,shade)
  const tools=fieldTools(scene,control,place,queue)
  const seats=['bench:left','bench:right']
  const slots=new Reservations()
  const available = a => !!a && a.rig.modern && !a.catching && !a.obscured &&
    a.directionSettings.react!==false && !view.editing &&
    (!a.directionSettings.sequence || a.directionSettings.sequence.join()==='original')
  const active = a => available(a) && !a.play
  const free = a => active(a) && !talk.holds(a)
  const focus=attention(people,active,talk,seat,follow,blocked)
  tools.connect(focus.signal)
  const at = a => a.base.position
  let d, unit, radius, clock=0, turn=0, trip=null
  const activity=meadowActivity(people,focus,tools,free,ball,a=>planRoll(a).move.action==='nudge',(a,returns=rallyReturns)=>{
    if(trip||paused||!free(a))return
    // The player already decided to strike before walking over. Fatigue
    // from the walk must not change that decision into a silent rest.
    roll(a,returns,true,true)
    lastRoll=a.name
  })
  const point=new T.Vector3()
  const lawn = (u,depth) => groundAt(d,u,depth)
  const along = x => x/d.w+.5
  const project = u => (u-.5)*d.w
  const occupied = key => slots.slots.get(key)?.who
  const ballButton=control('ball','Roll the ball',()=>request('ball'))
  const benchButton=control('bench','Invite a neighbor to the bench',()=>request('bench'))
  const targetX = i => bench.root.position.x+(i?1:-1)*seatOffset*unit

  // A walker must leave room for a tap on the ball, deck or bench.
  function blocked(a,u,depth=a.d,goal,moving=false){
    if(!bench.root.visible)return false
    const x=project(u), y=lawn(u,depth)
    // A resident passing by only needs space for the silhouette. At a
    // stopping place, keep the center of every control within easy reach.
    const room=moving?a.size*.42:max(a.size*.62,19/d.scale)
    return [ball.position,...tools.anchors,bench.root.position].some(p=>{
      if(p===goal)return false
      const extent=p===bench.root.position?2*seatOffset*unit:p===ball.position?radius:unit*.45
      const extra=moving?extent:max(extent,16/d.scale)
      const py=p.y+(tools.anchors.includes(p)?.32*max(unit,32/d.scale):0)
      // Test the full projected bench. Its feet are well below the plank
      // and a grass landing behind it can otherwise look like a third seat.
      const top=p===bench.root.position?py+unit*(seatLevel+coatThickness):py
      if(abs(x-p.x)>=room+extra||top<=y-room*.48||py>=y+a.height)return false
      // A ball may have just rolled up to a resident's feet. Always
      // leave a way out of an overlap instead of trapping them there.
      return !moving||abs(at(a).x-p.x)>=room+extra||top<=at(a).y-room*.48||py>=at(a).y+a.height
    })
  }
  function interrupt(a) {
    focus.reset(a)
    if (trip?.actor===a) {
      groundBall()
      trip=null
    }
    slots.release(a)
    if(a.perch){
      if(a.perch.drop) a.button.removeAttribute('data-motion')
      bench.support(a.perch.i,0)
      a.perch=null
      a.dark.visible=true
    }
    if(a.encounter) {
      a.encounter=null
      transition(a)
    }
    a.rig.side=1
  }
  function reset() {
    for(const a of people.values()){
      a.savedSeat=a.perch?.placed ? a.perch.i : null
      interrupt(a)
    }
    trip=null
    slots.slots.clear()
  }

  function groundBall(){
    if(ball.position.y!==shade.position.y+radius)putBall(ball.position.x,shade.position.y)
  }
  function putBall(x,y,lift=0,rolling=false) {
    // The shadow follows the pitch. Neither the bounce nor the draw layer
    // should spin the stripe. A pass into depth rolls around the other axis.
    if(rolling){
      const dx=x-ball.position.x, dz=(shade.position.y-y)/projectedDepth
      const length=Math.hypot(dx,dz)
      if(length>1e-7)ball.quaternion.premultiply(
        spin.setFromAxisAngle(rollAxis.set(dz,0,-dx).divideScalar(length),length/radius))
    }
    // Roll past the feet or behind the person. In a crowded field no
    // alternative path may clear all silhouettes, especially on a phone.
    let z=-.41
    for(const a of people.values()){
      if(a.play||a.obscured||abs(x-at(a).x)>a.size+radius)continue
      if(y>at(a).y+.28*a.size)z=min(z,at(a).z-a.base.scale.z-radius)
    }
    ball.position.set(x,y+radius+lift,z)
    shade.position.set(x,y,z-.11)
    shade.scale.set(1.83*radius-.28*lift,1.51*radius-.23*lift,radius)
    place(ballButton,ball.position,d,radius*2.4,radius*2.4)
  }
  function layout() {
    d=dimensions()
    focus.layout(d)
    unit=meadowUnit(d)
    const show=!view.editing && [...people.values()].some(a=>a.rig.modern)
    bench.root.visible=ball.visible=shade.visible=show
    ballButton.hidden=benchButton.hidden=!show
    if(!show){
      tools.layout(d,unit,false,[])
      return
    }
    const u=d.tall?.854:.9
    const depth=d.tall?.155:.146
    const x=project(u)-unit*seatOffset, y=lawn(u,depth)
    bench.root.position.set(x,y,layerAt(depth)+.078)
    bench.root.scale.set(unit,unit,unit*.26)
    bench.jacket.scale.y=1
    place(benchButton,{x,y:y+unit*.29},d,4*seatOffset*unit,.75*unit)
    for(const a of people.values()){
      if(a.savedSeat!=null && active(a) && invite(a,a.savedSeat,true))a.perch.placed=true
      a.savedSeat=null
    }
    const cat = people.get('Yuzu')
    if (free(cat) && !cat.moved && !cat.placed && cat.traits.head==='Cat' &&
        response(cat.traits,'bench').action==='sit') invite(cat,1,true)
    radius=unit*ballRadius
    ball.scale.setScalar(radius)
    // At phone scale a clear visual gap may still hide part of a button.
    // Measure candidate locations against the actual resized hit boxes.
    const candidates=d.tall?[[.443,.719],[.465,.787],[.465,.844],[.36,.634],[.707,.46],[.504,.426],[.809,.563],[.296,.565],[.197,.755],[.46,.841],[.549,.883],[.381,.533],[.129,.655],[.737,.887],[.938,.586],[.08,.441]] :
      [[.557,.70],[.406,.588],[.432,.603],[.716,.638],[.297,.658],[.514,.497]]
    const [start,depth0]=candidates.find(([u,v])=>{
      const x=u*d.width, y=d.height-(lawn(u,v)+radius)*d.scale
      return [...people.values()].every(({box:b})=>
        abs(b.x-x)>b.width/2+25 || y<b.y-25 || y>b.y+b.height+25)
    }) || candidates[0]
    putBall(project(start),lawn(start,depth0))
    const boxes=[...people.values()].map(a=>a.box)
    for(const el of [benchButton,ballButton]){
      const b=el.getBoundingClientRect(), parent=el.parentElement.getBoundingClientRect()
      boxes.push({x:b.x+b.width/2-parent.x,y:b.y-parent.y,width:b.width,height:b.height})
    }
    tools.layout(d,unit,true,boxes)
  }
  // A release above either half of the board claims a place immediately.
  // Accept the pointer on the board too, even when held by an ear and the
  // feet hang below it. A release further downhill stays a grass landing.
  function receive(a,hand) {
    if(!bench.root.visible || !available(a))return false
    const {x,y}=bench.root.position
    const top=y+seatLevel*unit
    const edge=2*seatOffset*unit
    const onBoard=abs(hand.x-x)<=edge && abs(hand.y-top)<=max(.49*unit,23/d.scale)
    const center=at(a).x
    if(!onBoard && (abs(center-x)>edge || hand.bottom<top-.32*unit))return false
    const first=(onBoard?hand.x:center)<x?0:1
    const i=occupied(seats[first])?1-first:first
    if(occupied(seats[i]))return false
    const drop={x:center,y:hand.bottom,tilt:a.body.rotation.z}
    if(!invite(a,i,true,paused?null:drop))return false
    a.perch.placed=true
    a.button.removeAttribute('data-landing')
    if(paused){a.fade=null;a.button.removeAttribute('data-motion')}
    else a.button.dataset.motion='falling'
    return true
  }
  // Turn on the grass in front of the plank, then push back and up.
  // Approach, takeoff, touchdown and departure all share that footprint.
  const benchFront = () => max(0,bench.root.position.y-.44*unit)
  function timeToSeat(a,i) {
    return travelSeconds(a,'walk',targetX(i)-at(a).x,benchFront()-at(a).y)
  }
  function invite(a,i,initial=false,drop=null) {
    const dest=targetX(i)
    const walk=approachTiming(initial||paused?0:timeToSeat(a,i))
    const travel=walk.seconds
    const until=initial?Infinity:clock+travel+9.8
    if(!slots.reserve(seats[i],a,until+travel+.4))return false
    focus.reset(a)
    const perch=a.perch={i,until,fromX:at(a).x,fromY:at(a).y,at:clock,travel,walk}
    if(drop){
      perch.drop=drop
      transition(a)
    }else if (initial) {
      a.u=along(dest)
      a.d=1-bench.root.position.y/lawn(a.u,0)
      if(i===1)bench.jacket.scale.y=.62
    } else transition(a)
    perch.fromDepth=depthAt(d,along(perch.fromX),perch.fromY)
    // Preserve the held pose until the first physics tick can blend it.
    if(!drop)seatPose(a)
    return true
  }

  function seatPose(a) {
    const p=a.perch, elapsed=clock-p.at
    const x=targetX(p.i)
    const ground=benchFront()
    const board=bench.root.position.y
    if(p.leaving!==undefined){
      // Stand in front of the bench before taking the first step.
      const age=clock-p.leaving
      const phase=p.walk.phase(age-.385)
      const progress=travelProgress(phase)
      const drop=clamp(age/.385,0,1)
      a.neutral()
      a.u=along(lerp(x,p.fromX,progress))
      a.d=pathDepth(d,a.u,ground,p.fromY,progress)
      seat(a,a.u,a.d)
      a.dark.visible=age>.2
      bench.support(p.i,1-drop)
      at(a).y+=(board-ground+p.rise+unit*.621*drop)*(1-drop)
      const front=bench.root.position.z+.38*bench.root.scale.z+.76*a.base.scale.z
      const seated=bench.root.position.z+seatDepth*bench.root.scale.z
      at(a).z=lerp(seated,max(front,at(a).z),smooth(age/.11))
      travelPose(a,'walk',phase,p.fromX-x,p.fromY-ground)
      if(phase===1){
        interrupt(a)
        seat(a,a.u,a.d)
        transition(a,.24)
      }
      follow(a)
      return
    }
    const phase=p.travel?p.walk.phase(elapsed):1
    const t=travelProgress(phase)
    const dst=x-p.fromX
    const mount=.57
    if(p.impact===undefined && p.travel && phase===1){
      transition(a,mount*.91)
      p.impact=p.at+p.travel+mount
    }
    a.neutral()
    a.u=along(p.fromX+dst*t)
    a.d=pathDepth(d,a.u,p.fromY,ground,t)
    seat(a,a.u,a.d)
    // The path to a seat is on the near side of the board. Preserve that
    // depth until the hips rise above the front lip, then settle back.
    const front = bench.root.position.z + .38 * bench.root.scale.z + .76 * a.base.scale.z
    if(phase<1){
      at(a).z = max(front, at(a).z)
      travelPose(a,'walk',phase,dst,ground-p.fromY)
    }else{
      a.base.rotation.z=0
      a.dark.visible=false
      if(a.encounter?.event!=='ball')perchPose(a.rig,elapsed,a.index)
      if(!paused && !a.encounter){
        if(p.impact!==undefined)settleSeat(a.rig,clock-p.impact)
        if(p.travel && p.until-clock<.386){
          // Tip over the feet before pushing away from the board.
          const lean=smooth(1-(p.until-clock)/.386)
          a.rig.torso.rotation.x+=.36*lean
          a.rig.hinge.rotation.x+=.192*lean
          a.rig.alignSpine()
          for(const shin of a.rig.calves)shin.rotation.x+=.52*lean
        }
      }
      // The pelvis has already rotated into the seat. Solve the support
      // height against the top board or the compressed coat.
      const rise=p.rise=unit*seatedHeight(a.rig,p.i?bench.jacket.scale.y:0,a.size/unit,a.body)
      const drop=p.drop
      if(drop){
        const dest=bench.root.position.y+rise
        if(drop.seconds===undefined){
          Object.assign(drop,seatArc(drop.y,dest,a.height))
          // Tuck both legs on the approach, leaving time to brace before
          // the hips land. Keep the knee bend separate from the rebound.
          if(a.fade)a.fade.seconds=drop.seconds*.84
          p.impact=p.at+drop.seconds
        }
        const t=paused?1:min(1,elapsed/drop.seconds)
        if(t<1){
          const u=smooth(t)
          at(a).set(lerp(drop.x,x,u),lerp(drop.y,dest,t)+drop.arc*t*(1-t),carryDepth)
          a.body.rotation.z=drop.tilt*(1-u)
          a.u=along(at(a).x)
          follow(a)
          return
        }
        p.drop=null
        a.button.removeAttribute('data-motion')
        a.seedU=a.u
        a.offset=0
      }
      const lift=p.travel?clamp((elapsed-p.travel)/mount,0,1):1
      if(!p.settled&&lift===1){
        p.settled=true
        const neighbor=occupied(seats[1-p.i])
        if(!paused&&(p.impact!==undefined||p.travel)&&neighbor?.perch?.settled){
          // The seated neighbor notices the new arrival first. Link the
          // two claims so a pickup or a change of sitter ends the exchange.
          neighbor.perch.welcome={other:p,at:p.impact+.12}
          p.welcome={other:neighbor.perch,at:p.impact+.62}
          neighbor.lastNeighbor=a.name
          a.lastNeighbor=neighbor.name
        }
        // Each sitter owns one half of the bench, even for broad tails.
        p.span=2*seatOffset*unit*d.scale
      }
      if(p.welcome){
        const {other,at:start}=p.welcome
        const t=(clock-start)/(a.traits.personality==='Snooty'?2.59:2.12)
        if(t>=1||!other.settled||other!==occupied(seats[1-p.i])?.perch)p.welcome=null
        else if(t>0&&!a.response&&!a.encounter)seatedAttention(a.rig,'neighbor',t,p.i?-1:1)
      }
      bench.support(p.i,smooth((lift-.83)/.17))
      const seated = bench.root.position.z + seatDepth * bench.root.scale.z
      // After pushing off, coast up and back over the lip. Only the last
      // part of the arc rests on the board. The spine absorbs the landing.
      const arc=unit*1.35*lift*(1-lift)
      at(a).set(x,lerp(ground,board+rise,lift)+arc,lerp(front,seated,smooth((lift-.23)/.77)))
      a.d=depthAt(d,a.u,lerp(ground,board,lift))
    }
    follow(a)
  }

  // A passing ball can attract another player. Re-evaluate interest at
  // release so a player picked up or spoken to in the meantime is skipped.
  function receiver(b){
    const from=b.actor
    const candidates=[...people.values()].filter(a=>{
      if(a===from||!free(a)||a.perch||a.encounter||a.response?.direct||a.response?.task)return false
      const dx=(at(a).x-b.hit)*b.side
      if(dx<unit*1.32||dx>unit*11||abs(at(a).y-at(from).y)>unit*3)return false
      if(a.rig.holdFlower&&b.side>0)return false
      return planRoll(a).move.action==='nudge'
    })
    return candidates.sort((a,b)=>abs(at(a).x-ball.position.x)-abs(at(b).x-ball.position.x))[0]
  }
  function planRoll(a){
    const origin=ball.position.x
    // A flower stays in the right paw. Let a ball arriving on that
    // side roll past the body before the free paw turns it back.
    const side=a.rig.holdFlower?1:sign(origin-at(a).x)||1
    const opts={seed:turn,hands:a.traits.prop!=='Computer'||side>0,mobile:!a.perch,
      tired:a.fatigue,avoid:a.avoid,familiar:a.visits||0}
    const move=response(a.traits,'ball',opts)
    return {move,side,origin}
  }
  function route(a,x,y,endX,endY){
    const obstacles=[]
    for(const other of people.values()){
      if(other===a||other.play||other.obscured)continue
      const foot=at(other)
      obstacles.push({x:foot.x,width:other.size*.75,bottom:foot.y-2.42*radius,top:foot.y+other.height,walker:true})
    }
    const gap=max(.68*unit,26/d.scale)
    for(const p of tools.anchors){
      obstacles.push({x:p.x,width:gap,bottom:p.y-gap-radius,top:p.y+gap-radius})
    }
    return passBend(d,x,y,endX,endY,unit,obstacles)
  }
  function roll(a,returns=0,ambient=false,committed=false){
    const {move,side,origin}=planRoll(a)
    if(committed){
      move.action='nudge'
      move.seconds=seconds.nudge
    }
    const strike=move.action==='nudge'
    const fromY=ball.position.y-radius
    const dest=at(a).x
    // An angled approach crosses the near foot before reaching the
    // resident's centre. Leave more room for a pass coming downhill.
    const downhill=clamp((fromY-at(a).y)/max(unit,abs(origin-dest)),0,1)
    const clearance=a.perch?2.34:3.07+downhill*1.33
    const floor=strike?lawn(a.u,a.d):max(0,(a.perch?bench.root.position.y:at(a).y)-clearance*radius)
    const reach=Math.hypot(origin-dest,fromY-floor)/unit
    const duration=clamp(.79+.158*reach,1.12,2.9)
    // A nearby player has time to look up and gather while the ball
    // is rolling. Don't slow the ball down to wait for a full idle beat.
    const windup=move.seconds*(strike?.76:1)
    const before=move.delay*(strike?.37:1)+contactAt*windup
    const aim=strike?dest+side*a.size*(a.traits.prop==='Gloves'?.61:.52):dest
    const bend=route(a,origin,fromY,aim,floor)
    // A player who walked over has already spotted the stationary ball.
    // Blend the last step directly into the gather, keeping the full push.
    const approach=committed?(contactAt-.195)*windup:max(before,duration)
    trip={actor:a,side,origin,move,strike,returns,ambient,committed,fromY,bend,
      dest,aim,windup,floor,at:clock,approach,touch:false}
    focus.reset(a)
    a.encounter=trip
    transition(a)
    turn++
    if(paused){
      ballFrame(trip,trip.approach)
      trip=null
      a.encounter=null
    }
  }
  // Pick a clear resting spot once at contact. Vary the runout and the
  // downhill drift, keeping the ball off feet and other tap targets.
  function coast(b,limit){
    const dir=b.strike?b.side:-b.side
    // A tap near the margin still needs an exit. Use the visible edge
    // for the bank, then find a reachable resting spot back on the hill.
    const bank=b.strike&&limit-dir*b.hit<.8*unit
    const edge=bank?dir*(d.w/2-radius*1.32):undefined
    const players=b.strike&&(bank||b.ambient)&&[...people.values()].filter(a=>free(a)&&!a.placed&&!a.perch&&
      (a.traits.hobby==='Play'||a.traits.hobby==='Fitness'||a.traits.personality==='Jock'))
    // Test a future resting spot without treating the ball's current
    // position as a second obstacle. The path is fixed at release.
    const clear=(a,u,z,goal,moving)=>blocked(a,u,z,ball.position,moving)
    let best,cost=Infinity
    // On the last exchange, aim within a step of the waiting partner.
    // The usual obstacle checks still win over a longer return.
    const friend=b.partner
    const reach=bank?2.46:friend&&friend.encounter?.followThrough===b
      ? clamp((dir*(at(friend).x-b.hit)-1.39*friend.size)/unit,1.55,4.15):1.55
    const spans=bank?[reach,3.4,4.15,2.04]:[reach,1.15,2.04,2.6,.81,3.4]
    // On a crowded phone a short rebound can leave the ball between
    // two spectators. Also try a spot one step from a free teammate.
    if(bank)for(const player of players){
      if(player===b.actor)continue
      const hand=player.strikeReach[dir>0?1:0]
      spans.push(clamp(((edge-at(player).x)*dir-hand-.64*player.size)/unit,2.04,6.25))
    }
    for(const span of spans){
      const x=clamp(bank?edge-dir*unit*span:b.hit+dir*unit*span,-limit,limit)
      const surface=lawn(along(x),0)
      for(const drift of [0,.49,.91,-.43,1.32]){
        const floor=clamp(b.floor-drift*unit,.111*surface,.94*surface)
        const y=floor+radius
        let score=abs(span-reach)+abs(drift)
        for(const a of people.values()){
          if(a.play)continue
          const occupied=(cx,cy)=>abs(x-cx)<max(.88*a.size,27/d.scale)+radius&&y>cy-1.4*radius&&y<cy+a.height+2*radius
          const walk=a.response
          if(occupied(at(a).x,at(a).y)||walk?.to!=null&&occupied(project(walk.to),lawn(walk.to,walk.depth)))score+=9
        }
        for(const p of tools.anchors){
          if(abs(x-p.x)<max(unit*.88,43/d.scale)&&abs(y-p.y-.32*unit)<max(unit*.83,41/d.scale))score+=11
        }
        const benchAt=bench.root.position
        if(abs(x-benchAt.x)<unit*1.66&&abs(y-benchAt.y)<unit*1.1)score+=10
        if(players&&score<cost){
          // Leave the next approach open, preferably to a playmate.
          let penalty=5
          for(const a of players){
            if(!approach(a,d,people,clear,'ball',{x,y},unit))continue
            if(a!==b.actor){penalty=0;break}
            penalty=1.45
          }
          score+=penalty
        }
        if(score<cost){best={x,floor,edge};cost=score}
        if(score===0)return best
      }
    }
    return best
  }
  function ballFrame(b,age) {
    const {actor:a,origin,side,dest,move,approach,strike}=b
    const elapsed=age-approach
    const t=clamp(contactAt+elapsed/(elapsed<0?b.windup:move.seconds),0,1)
    const face=hold(t,.02,.985,.18)
    a.neutral()
    ballPose(a.rig,move.action,t,side,a.perch?clock-a.perch.at:clock,!!a.perch,a.index)
    if(b.committed&&t<.43)guardBall(a.rig,side,1-smooth((t-.25)/.18))
    const floor=b.floor
    // Leave room to tap the ball again at the end of a roll.
    const limit=d.w/2-max(radius*1.32,23/d.scale)
    const stop=strike&&t>.42&&b.release===undefined?ballContact(a.rig,side,floor,radius,a.size,point).x:dest
    let x,y,lift=0
    if(!strike){
      if(!b.end){
        b.hit=dest
        const end=b.end=coast(b,limit)
        end.bend=route(a,dest,floor,end.x,end.floor)
        const speed=.67*Math.hypot(dest-origin,floor-b.fromY)/approach
        end.seconds=clamp(2*Math.hypot(end.x-dest,end.floor-floor)/max(.01,speed),.74,1.75)
      }
      const path=rollPast(b,elapsed)
      x=path.x
      y=path.y
      b.touch=elapsed>=0
    }else if(b.committed&&elapsed<0){
      x=origin
      y=b.fromY
    }else if(elapsed<0){
      const u=age/approach
      // Keep momentum until the receiver actually stops the ball.
      const start=b.launch??1.04, finish=.93
      const f=u*(start+(3-2*start-finish)*u+(start+finish-2)*u*u)
      // Aim at the resting contact point, then meet the actual palm.
      // Tracking a lowering wrist too early makes the ball look glued on.
      const intercept=lerp(b.aim,stop,smooth((t-.42)/.09))
      x=lerp(origin,intercept,f)
      y=passHeight(b.fromY,floor,f,b.bend)
      if(b.hop)lift=radius*bounce(age)
    }else{
      if(!b.touch){
        b.touch=true
        b.hit=stop
        d.impact(stop,floor,.41,-side)
      }
      if(b.release===undefined){
        // The impulse comes from the fastest outward part of the stroke.
        // Sampling only the last frame loses it as the wrist slows down.
        if(b.sampleAt!==undefined&&clock>b.sampleAt){
          const speed=side*(stop-b.hit)/(clock-b.sampleAt)
          b.speed=side*max(side*(b.speed??0),speed)
        }
        b.sampleAt=clock
        b.hit=x=stop
        y=floor
        if(elapsed>=pushSeconds){
          b.release=elapsed
          // The rising ball needs lateral clearance under the curved
          // glove. Carry the same impulse into a pass or an open roll.
          if(a.traits.prop==='Gloves')b.speed=(b.speed??0)+side*radius*1.6
        }
      }else{
        const freeTime=elapsed-b.release
        const end=b.end??=coast(b,limit)
        // Match the palm's exit speed, then slow to rest.
        if(end.seconds===undefined){
          const start=end.edge??b.hit
          const run=abs(start-b.hit)+abs(end.x-start)
          end.seconds=end.edge==null?clamp(run/unit*.36,1.28,1.54):clamp(run/unit*.5,1.6,2.12)
          end.bend=route(a,start,floor,end.x,end.floor)
          // Come back in front of the hitter's feet.
          if(end.edge!=null)end.bend=min(end.bend,-min(unit*.52,floor*.61))
        }
        const roll=rollAway(b.hit,floor,end,b.speed??0,end.seconds,freeTime)
        if(a.traits.prop==='Gloves')lift=radius*bounce(freeTime)
        x=roll.x
        y=roll.y
      }
    }
    // A hand can extend past the margin on a narrow screen.
    const edge=strike?d.w/2-radius*1.32:limit
    x=clamp(x,-edge,edge)
    if (strike&&b.end?.edge==null) {
      // Keep the ball on the planted foot line throughout palm contact.
      const contact = smooth((t - .384) / .126) * (1 - smooth((elapsed - .19) / .67))
      const surface = lawn(along(x), 0)
      y = lerp(y, min(floor, surface), contact)
    }
    putBall(x,clamp(y,0,lawn(along(x),0)),lift,true)
    if(strike&&b.returns&&b.release!==undefined){
      const next=receiver(b)
      if(next){
        a.visits=(a.visits||0)+1
        next.visits=(next.visits||0)+1
        a.lastNeighbor=next.name
        next.lastNeighbor=a.name
        lastRoll=next.name
        roll(next,b.returns-1,b.ambient)
        b.followThrough=trip
        if(!trip.returns)trip.partner=a
        trip.hop=a.traits.prop==='Gloves'
        const run=trip.aim-trip.origin
        trip.launch=abs(run)>.001?clamp((b.speed??0)*trip.approach/run,.47,1.86):1
      }
      b.returns=0
    }
    if(move.action!=='rest'){
      const signalled=b.committed?1:smooth((t-.085)/.136)
      const localX=(x-at(a).x)/a.size-.22*Math.sin(a.body.rotation.y)
      const finish=move.action==='watch'&&a.traits.hobby==='Education'?1-.84*smooth((t-.56)/.25):
        move.action==='watch'&&(a.traits.hobby==='Fashion'||a.traits.personality==='Smug')?1-smooth((t-.536)/.177):
        strike&&a.traits.personality==='Lazy'?1-smooth((t-.698)/.108):1
      track(a.rig,localX,a.rig.neck-(y-at(a).y)/a.size,finish*face*(.44+.54*signalled),move.action==='peek')
    }
    if(elapsed>=max(1.5,(b.release??0)+(b.end?.seconds??0),(1-contactAt)*move.seconds)){
      b.finished=true
      endRoll(b)
    }
  }
  function endRoll(b){
    const {actor:a,move,strike}=b
    a.avoid=[move.action,...a.avoid].slice(0,2)
    a.fatigue=min(1,a.fatigue+(strike?.12:.02))
    a.encounter=null
    a.rig.side=1
    if(b===trip){
      groundBall()
      trip=null
      // A player who went to collect the last return is done. Mark
      // the finish before an idle punch can look like another attempt.
      if(b.finished&&b.committed&&strike&&free(a)){
        a.response={kind:'nod',side:b.side,start:clock+.17}
        a.quietUntil=max(a.quietUntil??0,clock+6.5)
      }
    }
    transition(a,.25)
    if(!trip&&!b.ambient&&b.watching&&b.followThrough?.finished)activity.retrieve(a,unit)
  }

  function request(event,id) {
    if(!ball.visible || view.editing)return false
    activity.defer(clock)
    const pool=[...people.values()].filter(a=>id?active(a)&&a.name===id:free(a))
    if(event==='butterfly'||event==='neighbor'){
      if(!id||!pool.length)return false
      const a=pool[0]
      if(talk.holds(a))talk.hush(a)
      if(event==='butterfly'){
        if(!focus.butterfly(a))return false
      }else if(!focus.request(a,event,null,{direct:true}))return false
    }else if(event==='ball'){
      if(!pool.length||trip&&!trip.ambient)return false
      activity.cancel('ball')
      // Manual rolls always win over a self-started pass, including the
      // previous player's follow-through. Preserve other visitors' rolls.
      for(const a of people.values())if(a.encounter?.ambient)endRoll(a.encounter)
      const candidates=pool.filter(a=>!a.encounter&&(!a.perch || (a.perch.settled&&a.perch.until>clock+5)))
        .sort((a,b)=>abs(at(a).x-ball.position.x)-abs(at(b).x-ball.position.x))
      if(!candidates.length)return false
      const a=candidates.find(a=>a.name!==lastRoll)||candidates[0]
      if(talk.holds(a))talk.hush(a)
      roll(a,!id&&!paused?rallyReturns:0)
      lastRoll=a.name
    }else if(event==='bench'){
      const i=seats.findIndex(key=>!occupied(key))
      if(i<0)return false
      // On a narrow hill the nearest resident in x may be a long climb
      // below the bench. An unnamed invitation goes to the shortest trip.
      const candidates=pool.filter(a=>!a.encounter && !a.perch && !a.placed && abs(targetX(i)-at(a).x)<5*a.size)
      candidates.sort((a,b)=>timeToSeat(a,i)-timeToSeat(b,i))
      const a=candidates[0]
      if(!a)return false
      if(talk.holds(a))talk.hush(a)
      if(!invite(a,i))return false
    }else return tools.request(event,id)
    queue()
    return true
  }
  let lastRoll
  // Chat triggers the same public interactions as the prop buttons. Undo
  // releases only this invitation, never a later guest's seat or pickup.
  function visit(action,id){
    if(!ball.visible||view.editing)return {error:'The meadow props are unavailable right now.'}
    const changed=(label,reverse)=>({label,undo:()=>{reverse();queue()}})
    if(action==='playRecord'||action==='stopRecord'){
      const on=action==='playRecord'
      if(tools.inspect().music===on)return {error:on?'The record is already playing.':'The record is already stopped.'}
      if(request('music'))return changed(on?'The record is spinning':'The record stopped',()=>{
        if(tools.inspect().music===on)request('music')
      })
      return {error:'I can’t reach the record player.'}
    }
    const actor=id && people.get(id)
    if(id && !active(actor))return {error:'That neighbor is unavailable right now.'}
    if(action==='rollBall'){
      const x=along(ball.position.x), depth=1-shade.position.y/lawn(x,0)
      const rotation=ball.quaternion.clone(), previous=lastRoll
      if(!request('ball',id))return {error:'The ball or its receiver is busy.'}
      const hit=trip, serial=turn
      return changed('Rolling the ball toward '+lastRoll,()=>{
        if(serial!==turn||!ball.visible)return
        if(hit&&trip===hit)endRoll(hit)
        putBall(project(x),lawn(x,depth))
        ball.quaternion.copy(rotation)
        lastRoll=previous
        turn--
      })
    }
    if(action==='visitButterfly'&&actor){
      if(!request('butterfly',id))return {error:'No butterfly is free to visit right now.'}
      return changed('Sent a butterfly near '+id,focus.undoFlight())
    }
    if(action==='inviteBench'){
      if(actor?.perch)return {error:id+' already has a seat.'}
      const index=seats.findIndex(key=>!occupied(key))
      if(index<0)return {error:'Both seats are taken.'}
      if(!request('bench',id))return {error:'No available neighbor is close enough to sit there.'}
      const guest=occupied(seats[index]), claim=guest.perch
      return changed('Invited '+guest.name+' to the bench',()=>{
        if(guest.perch!==claim||people.get(guest.name)!==guest)return
        interrupt(guest)
        guest.u=along(claim.fromX)
        guest.d=claim.fromDepth
        seat(guest,guest.u,guest.d)
        follow(guest)
        transition(guest,.25)
      })
    }
    return {error:'That interaction isn’t available here.'}
  }
  function step(dt){
    clock+=dt
    if(!ball.visible)return
    tools.step(dt)
    focus.step(d,clock,dt)
    if(!paused)activity.step(clock,unit,!!trip)
    const right=occupied(seats[1])
    const down=right?.perch.settled&&clock>=(right.perch.impact??0)
    bench.jacket.scale.y=damp(bench.jacket.scale.y,down?.62:1,down?11:5.2,dt)
    for(const key of seats){
      const a=occupied(key)
      if(!a)continue
      const p=a.perch
      if(active(a)&&p.travel&&p.until<=clock&&p.leaving===undefined){
        focus.reset(a)
        p.settled=false
        p.leaving=clock
        p.span=null
        transition(a,.362)
      }else if(!active(a)||(!p.travel&&clock>=p.until)){
        interrupt(a)
        seat(a,a.u,a.d)
        follow(a)
        transition(a,.24)
      }
    }
    if(trip && !free(trip.actor)) interrupt(trip.actor)
    // A departing sitter still owns the spot until their feet clear it.
    slots.expire(clock)
  }
  function pose(a){
    if(a.perch)seatPose(a)
    if(a.encounter?.followThrough){
      const b=a.encounter
      const t=contactAt+(clock-b.at-b.approach)/b.move.seconds
      if(!free(a))endRoll(b)
      else if(t>=1 && trip && trip===b.followThrough && !trip.returns){
        // Stay with the last return until it rolls to rest. A nod to the
        // sender finishes the exchange before another walk can start.
        if(!b.watching){
          b.watching=true
          transition(a,.24)
        }
        const age=clock-trip.at-trip.approach
        const ack=hold(age,.36,1.18,.28)
        a.neutral()
        restAt(a.rig,clock,a.index)
        const target=lerp(ball.position.x,at(trip.actor).x,ack)
        track(a.rig,(target-at(a).x)/a.size,1.42-1.4*ack,.92)
        a.rig.hinge.rotation.x+=.26*hold(age,.46,.64,.18)
        if(a.traits.prop==='Gloves'){
          const hand=b.side>0?1:0
          a.rig.arms[hand].rotation.x-=1.23*ack
          a.rig.forearms[hand].rotation.x-=.94*ack
        }
        if(ack>.67)a.rig.print?.(2)
        return true
      }
      else if(t>=1)endRoll(b)
      else{
        a.neutral()
        ballPose(a.rig,b.move.action,t,b.side,clock,false,a.index)
        track(a.rig,(ball.position.x-at(a).x)/a.size,1,hold(t,.51,.98,.18))
        return true
      }
    }
    // An arrival can start the strike on this very frame. Give it the
    // pose before the outer scene can insert a frame of ordinary idle.
    if(a.rig.modern&&!a.encounter&&focus.pose(a))return true
    if(a.encounter===trip && trip){
      ballFrame(trip,clock-trip.at)
      return true
    }
    return !!a.perch
  }
  function inspect(){
    return { ...tools.inspect(),butterfly:focus.visiting(),visible:ball.visible, residents:[...people.keys()],
      leaving:seats.map(key=>occupied(key)).filter(a=>a?.perch.leaving!==undefined).map(a=>a.name),
      seats:seats.map(key=>occupied(key)?.name||null),
      ball:trip?.actor.name||null, passing:!!trip?.touch,
      contact:!!trip?.touch && trip.strike && trip.release===undefined,
      actions:Object.fromEntries([...people.values()].map(a=>[a.name,
        a.encounter?.move.action||(a.response?.onGrass?'sit':a.response?.kind)||a.hostMove||(a.perch?'sit':a.current)])) }
  }
  onPause(()=>{
    if(paused)for(const a of people.values()){
      if(a.encounter)interrupt(a)
      if(a.perch?.drop){
        a.fade=null
        if(a.perch.i===1)bench.jacket.scale.y=.62
        seatPose(a)
        queue()
      }
    }
  })
  return {layout,reset,step,pose,interrupt,request,inspect,receive,blocked,still:focus.fly,tumble:focus.tumble,visit}
}
