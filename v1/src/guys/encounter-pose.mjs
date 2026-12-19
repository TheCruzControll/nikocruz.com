import { Vector3, MathUtils } from 'three'
import { restTiming, seconds, villagePose } from './village-motion.mjs'
import { cadence, choose } from './interests.mjs'

const { clamp, smoothstep } = MathUtils
export const contactAt = .51
export function response(recipe, event, needs) {
  const action = choose(recipe, event, needs)
  const delay = cadence(recipe,needs?.familiar)
  return {event,action,delay,seconds:seconds[action] ?? seconds.watch}
}

// A signed offset along the ground is more useful than a raw pointer
// coordinate. Close to the feet the eyes can track faster than the head.
export function track(rig, horizontal, vertical, amount, glance=false) {
  const angle = Math.atan2(horizontal,.88)
  const incline = clamp(Math.atan2(vertical,1.43+Math.abs(horizontal)),-.39,.48)
  rig.hinge.rotation.y = MathUtils.lerp(rig.hinge.rotation.y,rig.home.y+.5*angle,amount)
  rig.hinge.rotation.x = MathUtils.lerp(rig.hinge.rotation.x,rig.home.x+incline,amount)
  if (amount>.19 && (glance||Math.abs(horizontal)>.084) && !(rig.eyes?.[0].scale.y<.52)) {
    rig.print?.(glance ? (horizontal<0?7:4) : (horizontal<0?5:6))
  }
}

export function perchPose(rig,time,index=0) {
  const cycle=(time/(7.24-.009*rig.recipe.energy)+index*.173)%1
  const timing=restTiming(rig.recipe,time,index)
  villagePose(rig,'sit',.48-.25*Math.cos(cycle*2*Math.PI),undefined,timing)
  const peek = Math.sin(cycle*Math.PI*2)*.48+timing.look*.52
  rig.hinge.rotation.x+=.06*peek
  rig.hinge.rotation.y-=.103+.108*peek
  // Rest the far paw on the seat and let the near one hang over its edge.
  rig.arms[0].rotation.x-=.365
  rig.arms[0].rotation.z+=.231
  rig.arms[1].rotation.x-=.14
  rig.arms[1].rotation.z+=.388
  rig.forearms[1].rotation.x-=.15
  // Different ways of settling in the same seat. Keep the leg contacts
  // and the fabric support calculation independent of the upper body.
  if(rig.recipe.personality==='Snooty'){
    rig.hinge.rotation.z-=.111+.068*peek
    rig.arms[1].rotation.x+=.102*timing.sway
    rig.forearms[0].rotation.x-=.186*timing.attend
    // Flick one white toe out of time with the tail and the hanging paw.
    rig.feet[1].rotation.z+=.19*timing.rock
    if(rig.tail)rig.tail.rotation.y+=.26*timing.sway
  }else if(rig.recipe.personality==='Jock'){
    rig.hinge.rotation.x+=.071*timing.rock
    for(let j=0;j<2;j++){
      rig.arms[j].rotation.x-=.47+.14*(j?1:-1)*timing.rock
      rig.forearms[j].rotation.x-=.45
    }
  }else if(rig.recipe.personality==='Lazy'){
    rig.hinge.rotation.x+=.124-.071*timing.breath
    rig.hinge.rotation.z+=.11
  }
  rig.holdFlower?.()
  if(timing.blink>.47)rig.print?.(1)
  else if(rig.recipe.personality==='Snooty')rig.print?.(timing.attend>.18?7:0)
}

// Stay on the seat. A visitor on the next cushion gets a look before
// the sitter leans over. A passing ball gets just the eyes and an ear.
export function seatedAttention(rig,event,t,side) {
  const pulse=(a,b,c,d)=>smoothstep(t,a,b)*(1-smoothstep(t,c,d))
  const company=event==='neighbor'
  const cool=rig.recipe.personality==='Snooty'
  const interest=pulse(.045,.26,.59,.94)
  const lean=pulse(.19,.406,.54,.805)
  const flick=pulse(.11,.183,.24,.39)
  const arm=side>0?1:0
  const lookingUp=event==='butterfly'||event==='bird'
  const swing=(company?.157:lookingUp?.089:.046)*lean*side
  rig.torso.rotation.z-=swing
  rig.alignSpine()
  rig.hinge.rotation.z-=swing
  if(company){
    rig.hinge.rotation.y+=side*.53*interest
    rig.hinge.rotation.x-=(cool?.143:.064)*interest
    rig.arms[arm].rotation.z+=side*(cool?.28:.68)*lean
    rig.forearms[arm].rotation.x-=.59*lean
    rig.holdFlower?.()
  }else if(lookingUp){
    rig.hinge.rotation.x-=.176*interest
    rig.arms[arm].rotation.x-=.29*lean
    rig.holdFlower?.()
  }else if(event==='ball'&&cool){
    // One ear follows the roll. Keep the lounging paw draped over
    // the edge while a toe lifts clear, then let the head sink back.
    const tuck=pulse(.29,.426,.54,.793)
    const relax=pulse(.59,.762,.818,.99)
    rig.calves[arm].rotation.x-=.28*tuck
    rig.feet[arm].rotation.x+=.226*tuck
    rig.hinge.rotation.z+=side*(.16*tuck-.198*relax)
    if(rig.tail)rig.tail.rotation.y-=side*.32*relax
  }
  if(rig.ears[arm])rig.ears[arm].rotation.z+=side*(.29*flick+.105*interest)
  if(rig.tail)rig.tail.rotation.y+=.24*side*(lean-flick)
  if(event==='ball'&&cool&&t>.71&&t<.885)rig.print?.(1)
  else if(interest>.35){
    if(cool)rig.print?.(side>0?4:7)
    else if(company&&t>.36)rig.print?.(2)
  }
}

// The hips remain supported by the board. Let the spine absorb the drop,
// then follow with the head and the paws a fraction of a beat later.
export function settleSeat(rig, age) {
  const style=rig.recipe.personality
  const sleepy=style==='Lazy', composed=style==='Snooty'
  const t=age/(sleepy?1.13:style==='Jock'?.72:.94)
  if(age<=-.36||t>=1)return
  const peak=(a,b,c)=>smoothstep(t,a,b)*(1-smoothstep(t,b,c))
  // Brace before touching down. Let the paws float for a beat after
  // the hips stop, then fold in while the head and ears catch up.
  const brace=smoothstep(age,-.36,-.06)*(1-smoothstep(t,0,.24))
  const dip=peak(0,.22,.57)-.34*peak(.405,.656,.931)
  const nod=peak(.032,.292,.668)-.31*peak(.541,.735,1)
  const settle=peak(.24,.59,1)
  rig.hinge.rotation.x+=.312*nod-.106*brace
  rig.hinge.rotation.z+=(sleepy?.215:composed?-.18:.07)*settle
  rig.torso.rotation.x+=.598*dip-.167*brace
  rig.alignSpine()
  for(let j=0;j<2;j++){
    const s=j?1:-1
    // Let the knees ride up on contact. The feet follow the body's recoil.
    rig.calves[j].rotation.x+=.098*brace-.33*dip+.144*nod
    rig.feet[j].rotation.x-=.25*nod+.32*(composed&&j?settle:brace)
    const free=j||!rig.prop
    rig.arms[j].rotation.z+=s*((free?.76:.39)*brace+.37*nod-.26*dip)
    rig.forearms[j].rotation.x-=.19*nod+(sleepy?.61:.23)*settle
    if(rig.ears[j])rig.ears[j].rotation.z+=s*(.26*nod-.182*brace)
  }
  if(t>.06&&t<(sleepy?.688:.34))rig.print?.(1)
  else if(composed&&t>.46&&t<.93)rig.print?.(7)
  rig.holdFlower?.()
}

// Keep the far glove near the chin during the approach. Retain a little
// of the ordinary arm swing and ease out as the reaching pose takes over.
export function guardBall(rig,side,amount){
  if(rig.recipe.prop!=='Gloves')return
  const j=side>0?0:1
  const arm=rig.arms[j].rotation,elbow=rig.forearms[j].rotation
  arm.x=MathUtils.lerp(arm.x,-.675+.235*arm.x,amount)
  arm.z=MathUtils.lerp(arm.z,side*.32,amount)
  elbow.x=MathUtils.lerp(elbow.x,-.945,amount)
}

export function ballPose(rig, action, t, side, time, perched=false,index=0) {
  rig.side=side
  if(perched){
    perchPose(rig,time,index)
    if(action!=='rest')seatedAttention(rig,'ball',t,side)
    return
  }
  // Compress the stroke around impact, leaving the approach and the
  // final return to rest at their usual tempo.
  if(action==='nudge')t+=.043*smoothstep(t,.48,.556)*(1-smoothstep(t,.59,.89))
  villagePose(rig,action==='watch'?'pass':action,t)
  // A curious observer sinks low to follow the stripes and uncurls
  // towards the departing ball. A device owner checks the screen instead.
  if(rig.modern&&action==='watch'&&rig.recipe.hobby==='Education'){
    const device=rig.recipe.prop==='Computer'
    const lean=smoothstep(t,.145,.417)*(1-smoothstep(t,.566,.783))
    const check=smoothstep(t,.482,.654)*(1-smoothstep(t,.843,.975))
    const turn=device?lean:lean-1.51*check
    rig.torso.rotation.z-=side*(device?.158:.285)*turn
    rig.torso.rotation.y+=side*.365*turn
    rig.torso.rotation.x+=(device?.182:.39)*lean
    rig.alignSpine()
    rig.hinge.rotation.z+=side*(device?.156:.331)*turn
    if(device){
      if(rig.recipe.tail==='Curl')rig.tail.rotation.x+=.137*lean-.068*check
      rig.hinge.rotation.x+=.324*check
      rig.hinge.rotation.y-=.368*check
      rig.arms[0].rotation.x-=1.144*check
      rig.arms[0].rotation.z+=.458*check
      rig.forearms[0].rotation.x-=1.02*check
      const tap=check*smoothstep(t,.608,.706)*(1-smoothstep(t,.726,.849))
      rig.arms[1].rotation.z-=.674*tap
      rig.arms[1].rotation.x-=.54*tap
      rig.forearms[1].rotation.x-=.863*tap
    }else{
      const paw=side>0?0:1
      // Trace the departing stripes with one paw, then draw both
      // hands in under the chin. The observer never redirects the ball.
      const trace=smoothstep(t,.43,.62)*(1-smoothstep(t,.66,.795))
      const delight=smoothstep(t,.665,.786)*(1-smoothstep(t,.845,.978))
      rig.arms[paw].rotation.z-=side*(.92*trace+.21*lean)
      rig.arms[paw].rotation.x-=.51*trace
      rig.arms[1-paw].rotation.x-=.92*lean
      rig.forearms[1-paw].rotation.x-=.83*lean
      rig.hinge.rotation.z-=side*.293*delight
      for(let j=0;j<2;j++){
        rig.arms[j].rotation.z-=(j?1:-1)*.64*delight
        rig.arms[j].rotation.x-=.94*delight
        rig.forearms[j].rotation.x-=1.14*delight
      }
      if(delight>.58)rig.print?.(2)
    }
    rig.holdFlower?.()
  }
  // Intercept from the side with a bent elbow and roll through the tap.
  if (action==='nudge') {
    const hand=side>0?1:0
    const close=smoothstep(t,.22,.47)*(1-smoothstep(t,.63,.81))
    const gloves=rig.recipe.prop==='Gloves'
    // Draw the striking arm back while the ball is still approaching.
    // Release the elbow into the stroke before the wrist reaches it.
    const gather=smoothstep(t,.234,.375)*(1-smoothstep(t,.394,.515))
    const sweep=smoothstep(t,.51,.617)
    // Keep the free paw visible outside the sweater. Gather it high,
    // bring it down beside the knee, then push along the grass.
    const paw=rig.cat?smoothstep(t,.162,.296)*(1-smoothstep(t,.54,.699)):0
    const lift=.65*gather*(1-smoothstep(t,.359,.443))
    rig.arms[hand].rotation.z+=side*((.144+.23*sweep)*close-.26*gather+paw*(.141+lift))
    rig.arms[hand].rotation.x+=(.39-.52*paw)*gather
    rig.forearms[hand].rotation.x-=.28*close+(gloves?.73:.52)*gather
    // Follow the ball for a beat with the paw that sent it. The other
    // arm keeps its grip. Start after the contact solver has let go.
    const rest=rig.recipe.personality==='Lazy'
    const follow=smoothstep(t,rest?.627:.603,.711)*(1-smoothstep(t,.738,.951))
    // The far arm balances the swing. Let the body tip into the
    // return, then the paw falls while the gaze stays with the ball.
    const balance=smoothstep(t,.587,.681)*(1-smoothstep(t,.737,.903))
    rig.torso.rotation.z-=side*(rest?.264:.171)*balance
    rig.torso.rotation.y-=side*(rest?.256:.435)*follow
    rig.alignSpine()
    rig.arms[hand].rotation.z+=side*(rest?.369:gloves?.13:.579)*follow
    rig.arms[hand].rotation.x-=(rest?.245:gloves?.51:.752)*follow
    if(gloves){
      // Keep the other elbow tucked while the punching shoulder turns.
      const guard=smoothstep(t,.18,.45)*(1-smoothstep(t,.72,.94))
      rig.arms[1-hand].rotation.z+=side*.48*guard
      rig.forearms[1-hand].rotation.x-=.91*guard
    }else rig.arms[1-hand].rotation.z-=side*(rig.prop?.18:.41)*balance
    rig.hinge.rotation.z-=side*(rest?.27:.11)*follow
    if(rest){
      // One quick bat, then curl the free paw in for a sleepy blink.
      const curl=smoothstep(t,.715,.829)*(1-smoothstep(t,.866,.995))
      rig.hinge.rotation.x+=.182*curl
      rig.hinge.rotation.z+=side*.196*curl
      rig.arms[hand].rotation.x-=.936*curl
      rig.arms[hand].rotation.z-=side*.418*curl
      rig.forearms[hand].rotation.x-=1.28*curl
      if(t>.791&&t<.939)rig.print?.(1)
    }
    rig.holdFlower?.()
  }
}

// A tilted glove and a tapered paw have different contact profiles.
// Find the farthest ball centre tangent to the projected hand at floor
// height. The prop and arm stay out of this test, even with a full grip.
export function ballContact(rig,side,ground,radius,unit,point=new Vector3()) {
  const index=side>0?1:0
  const hand=rig.hands[index]
  const palm=rig.palms?.[index]
  if(palm){
    palm.updateWorldMatrix(true,false)
    const vertices=palm.geometry.attributes.position
    let edge=-Infinity
    for(let i=0;i<vertices.count;i++){
      point.fromBufferAttribute(vertices,i).applyMatrix4(palm.matrixWorld)
      const dy=point.y-ground-radius
      if(Math.abs(dy)>radius)continue
      edge=Math.max(edge,point.x*side+Math.sqrt(radius*radius-dy*dy))
    }
    if(Number.isFinite(edge))return point.set(edge*side,ground+radius,0)
  }
  // Aim towards the hand while it's still above the top of the ball.
  hand.getWorldPosition(point)
  const reach=rig.recipe.prop==='Gloves'?.141:rig.cat?.058:rig.head==='Squirrel'?.049:.102
  const distance=radius+unit*reach*.89
  const dy=clamp(point.y-ground-radius,-distance,distance)
  point.x+=side*Math.sqrt(Math.max(0,distance*distance-dy*dy))
  point.y-=dy
  return point
}

// Measure contact once per layout, while the character is being set up.
// Walk to the ball with the same arm length, viewing angle and glove
// surface that will send it away. A resting ball can't roll into a hand.
export function strikeReach(a,radius){
  const {rig,base,size}=a
  const reach=[-1,1].map(side=>{
    a.neutral()
    ballPose(rig,'nudge',contactAt,side,0)
    const hit=ballContact(rig,side,base.position.y,radius,size)
    return side*(hit.x-base.position.x)
  })
  a.neutral()
  rig.side=1
  return reach
}
