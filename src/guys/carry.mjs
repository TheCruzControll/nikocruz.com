import { MathUtils } from 'three'
import { spring } from './physics.mjs'

const {sin,cos,abs} = Math
const {clamp,smoothstep,damp} = MathUtils

// The cursor carries the whole rig. Only the joints below the grip lag
// behind. A still hand lets the limbs hang, including the occupied paw.
export function suspend(r,p,dt,size,index) {
  const time=p.age
  const {personality,hobby}=r.recipe
  // Both Lazy variants blink slowly. A draws its arms in, B curls its knees up.
  const sleepy=personality==='Lazy'
  const lazy=sleepy&&r.recipe.subtype==='B', aloof=personality==='Snooty'||(sleepy&&!lazy)
  const curious=hobby==='Education', guard=r.recipe.prop==='Gloves'
  const effort=r.recipe.energy*.01
  // Catch up with the grip, then react. A sleepy resident curls in, an
  // observer looks for the ground and a more active one paddles at the air.
  const react=smoothstep(time,.105,.43)
  const tuck=react*(1-smoothstep(time,lazy?1.02:.56,lazy?1.62:1.12))
  const glance=react*(.6+.4*cos((time-.6)*(aloof?2.6:4.2)))
  // The head turns first. The free arms change their grip or reach
  // after the first swing, even when the pointer has stopped moving.
  const second=smoothstep(time,.67,.98)*(1-smoothstep(time,1.54,1.91))
  const reachBack=second*(.74+.26*cos(8.2*time))
  const stretch=(aloof?.55:lazy?.1:curious?.21:.45)*tuck
  const active=clamp(Math.hypot(p.vx,p.vy)/(size*5),0,1)
  // A quick tug starts a short pendulum swing. Sideways reversals
  // add momentum to the same spring, so the collar stays connected.
  const tug=(index%2?1:-1)*.147*Math.exp(-time*5.1)
  const impulse=clamp(-p.vx/(size*10.3),-.479,.479)
  spring(p,impulse+tug+.022*sin(time*3.6+index),dt)
  const sway=p.tilt
  const lag=clamp(.087*p.spin,-.27,.27)
  const step=time*(lazy?4.8:aloof?3.9:5.2+3.58*effort)+index
  const kick=(.26+.3*effort)*Math.exp(-time*1.18)+.242*active+
    (guard?.31:aloof?.063:lazy?.092:.147)*react
  const bob=sin(time*2.91+index)
  const lift=clamp(p.vy/(size*7),-.55,.68)
  p.head=damp(p.head,-sway*.51-.22*lag,9,dt)
  r.torso.rotation.set(.043+.044*lift+.155*tuck,.024*bob+.12*glance,-.12*sway,'YXZ')
  r.hinge.rotation.set(r.home.x+.082+.027*bob+(curious?.26:.089)*glance,r.home.y-.193*sway+(aloof?-.32:.11)*glance,
    r.home.z+p.head+.021*bob+(lazy?.14:curious?-.12:.04)*tuck,'YXZ')
  if(aloof)r.hinge.rotation.y-=.48*second
  else if(curious)r.hinge.rotation.z-=.258*second
  else if(lazy)r.hinge.rotation.x+=.214*second
  for(let j=0;j<2;j++){
    const s=j?1:-1
    const swing=s*kick*sin(step)
    const loaded=!j&&r.prop
    // There is already an outward angle in the upper arm's bind pose.
    // Let gravity take it back toward the side instead of adding a second arc.
    const angle=r.forearms[j].parent.rotation.z
    const spread=(loaded?.54:guard?.59:.408)+.17*active+.044*bob+(loaded?.17:stretch)+s*.109*glance
    r.arms[j].rotation.set(-.16+(.46*swing-.092*lift)*(loaded?.48:1),
      -.08*s,s*spread-angle-.41*sway-.54*lag,'YXZ')
    r.forearms[j].rotation.x=-(guard?.59:loaded?.378:.226)-.31*swing-(guard?.38:lazy?.39:.16)*tuck
    if(loaded&&r.recipe.prop==='Computer')r.wrists[j].rotation.x=.31
    const bend=.261+.152*effort+.15*lift+.42*swing+(lazy?.63:guard?.42:aloof&&j?.59:.241)*tuck
    r.legs[j].rotation.set(-.63*bend+.92*swing,0,s*(.065+stretch*.43)+.46*lag+.10*swing)
    r.calves[j].rotation.x=bend
    r.feet[j].rotation.x=.103-.21*swing
    if(aloof){
      // Draw the paws in and keep one foot pointed away from the other.
      if(!loaded){
        r.arms[j].rotation.x-=.675*second
        r.forearms[j].rotation.x-=.86*second
        r.arms[j].rotation.z-=s*.272*second
      }
      if(j)r.legs[j].rotation.x-=.71*second
    }else if(lazy){
      if(!loaded)r.arms[j].rotation.z+=s*.43*tuck
      r.legs[j].rotation.x-=.675*tuck
      r.calves[j].rotation.x+=.29*tuck
    }else if(curious&&!loaded&&j){
      r.arms[j].rotation.z+=.91*reachBack
      r.arms[j].rotation.x-=.56*second
    }else if(guard){
      r.arms[j].rotation.x-=.39*second
      r.forearms[j].rotation.x-=.48*second
    }
    if(r.ears[j])r.ears[j].rotation.z=s*(.112+.16*kick*sin(step-.68))
  }
  if(r.tail){
    r.tail.rotation.x=.17*sin(step*.57)*kick+.095*lift+(lazy?.44:curious?-.18:0)*second
    r.tail.rotation.y=.102*bob+.41*sway+(aloof?.49*sin(time*7.82):.18)*second
  }
  const blink=sleepy?time>.47&&time<1.02:time>1.09+effort*.4&&time<1.24+effort*.4
  const alert=time<.42&&r.recipe.personality!=='Snooty'
  r.print?.(blink?1:alert?3:aloof&&glance>.74?7:abs(sway)>.08?(sway<0?6:5):0)
  r.alignSpine()
  r.holdFlower?.()
}

// Bend the knees in flight, bring the soles level just before contact.
// The takeoff pose blends into this pose, independent of frame rate.
export function descend(r,clearance) {
  const ready=1-smoothstep(clearance,0,.46)
  const reach=(r.cat?.23:.39)*(1-.78*ready)
  r.hinge.rotation.x=r.home.x+.135+.068*ready
  r.torso.rotation.x=.062+.066*ready
  for(let j=0;j<2;j++){
    const s=j?1:-1
    const bend=(.36+.11*s)*(1-ready)
    r.legs[j].rotation.set(-bend*.61,0,.048*s*(1-ready))
    r.calves[j].rotation.x=bend
    r.feet[j].rotation.x=-.39*bend
    r.arms[j].rotation.set(-.197-.11*ready,0,s*reach)
    r.forearms[j].rotation.x=-.22
    if(r.ears[j])r.ears[j].rotation.z=s*.18*(1-ready)
  }
  // Keep the reaction through release. The first blink belongs to the
  // landing, so the face should not reset to surprise on the way down.
  const {personality,hobby}=r.recipe
  const eyes=personality==='Snooty'?7:personality==='Lazy'?1:hobby==='Education'?0:3
  r.print?.(ready>.84?1:eyes)
  r.alignSpine()
  r.holdFlower?.()
}

// Use the hip and knee lengths to take the weight of a landing. Keep
// the body scale, the jacket length and the distance to the collar fixed.
export function landPose(r,{age:t,kind,impact=1}) {
  const cat=kind==='paws', hard=kind==='stumble', sit=kind==='sit'
  const pulse=(a,b,c,d)=>smoothstep(t,a,b)*(1-smoothstep(t,c,d))
  const {personality,hobby}=r.recipe
  const lazy=personality==='Lazy', alert=personality==='Snooty'
  const rise=lazy?.605:alert?.43:hobby==='Fitness'?.393:.505
  const absorb=pulse(0,.126,lazy?.232:.159,rise)
  const settle=pulse(rise-.1,rise+.039,rise+.085,rise+.277)
  const follow=pulse(.047,.193,.227,rise+.047)
  const strength=.64+.36*impact
  const seated=sit?pulse(.057,.32,1.31,1.74):0
  const wobble=hard?sin(12*t)*pulse(0,.172,.33,.9)*.168:0
  const knee=(cat?.987:hard?.955:.81)*absorb*strength+.263*settle
  const thigh=-r.calves[0].position.y
  const shin=-r.feet[0].position.y
  const ankle=Math.asin(thigh*sin(knee)/shin)
  const sink=thigh*(1-cos(knee))+shin*(1-cos(ankle))
  r.body.position.y=-r.height*(sink*(1-seated)+.366*seated)
  r.torso.rotation.set(.373*absorb*strength-.093*seated,.068*wobble,-.54*wobble,'YXZ')
  r.hinge.rotation.set(r.home.x+.311*follow-.105*settle,r.home.y+
    seated*(.33*pulse(.36,.55,.76,.958)-.376*pulse(.94,1.1,1.28,1.42)),r.home.z+.62*wobble+(lazy?.162:alert?-.14:.04)*settle,'YXZ')
  for(let j=0;j<2;j++){
    const s=j?1:-1
    r.legs[j].rotation.x=-knee*(1-seated)-1.46*seated
    r.calves[j].rotation.x=(knee+ankle)*(1-seated)+.18*seated
    r.feet[j].rotation.x=-ankle*(1-seated)+.14*seated
    r.arms[j].rotation.set(-.097-.24*absorb+.42*seated,0,s*((alert?.69:.52)*follow+.38*seated)-wobble)
    r.forearms[j].rotation.x=-.193-.168*absorb
    // The long tips trail the head outwards on impact, then spring
    // back. Rotating them inwards as far as round ears crosses the crown.
    if(r.ears[j])r.ears[j].rotation.z=s*(r.cat
      ? -.194*follow*strength+.085*settle
      : .438*absorb-.183*settle)
  }
  if(r.tail)r.tail.rotation.y=.358*pulse(.086,.184,.329,.596)
  if(r.skirt)r.skirt.rotation.x=-1.21*seated
  r.print?.(t<(lazy?.379:.208)?1:hard&&t<.452?3:alert&&t<.625?7:0)
  r.alignSpine()
  r.holdFlower?.()
  return t>(sit?1.78:hard?.97:rise+.285)
}
