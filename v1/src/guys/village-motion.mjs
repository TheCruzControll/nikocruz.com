import { personalityOf } from './kit.mjs'
import { seedValue } from './interests.mjs'

const { sin, cos, PI, max, min, acos, atan2, hypot } = Math
const tau = PI * 2
const clamp = x => max(0,min(1,x))
function ease(x) {
  const a = clamp(x)
  return a*a*(3-2*a)
}
const pulse = (t,start,peak,release,end) =>
  ease((t-start)/(peak-start)) * (1-ease((t-release)/(end-release)))

// A performance can be scrubbed, interrupted by a pickup or sampled into a clip.
// Distances and durations use the same units in Studio and on the hill.
export const seconds = {
  peek:3.2, sit:5.8, warm:3.3, sleeve:2.83, study:3.38, listen:3.72, nudge:2.7, check:2.24, nod:1.7, flourish:2.34,
  rest: 4, wave: 1.9, joy: 2.64, surprise: 1.36, walk: 2.64, follow: 1.88,
  dance: 3.2, doze: 3.9, watch: 2.68, jump: 1.64, sniff: 2.36, duck: 1.68, copy: 2.3,
}
export const reactions = {wave:'Wave', joy:'Joy', surprise:'Surprise', walk:'Walk', dance:'Dance', doze:'Doze'}
export function supportsVillageMoves(r){
  if(r.version===3)return true
  // Legacy recipes can stand after a change of shoes or bottoms. The
  // original seated legs and separate boxing elbows require their own rig.
  const seated=['Tech','Boh Boh','Yuzu'].includes(r.outfit)&&r.bottoms==='Matching'&&r.shoes==='Matching'
  return r.head==='Village'&&!seated&&r.outfit!=='Muay Thai'
}
export const canPerform = r => r.village && !r.sitting && !r.elbows.length

export function pastime(recipe){
  const favorite = {
    Niko:'dance', Normal:'watch', Peppy:'joy', Lazy:'doze', Jock:'walk',
    Cranky:'doze', Smug:'dance', Snooty:'watch', Sisterly:'wave',
  }[personalityOf(recipe)]
  return favorite || (recipe.energy<25?'doze':recipe.sociability>70?'wave':recipe.curiosity>70?'watch':'walk')
}

export function expression(rig,happy=false,gasp=false,asleep=false){
  if(rig.modern){
    rig.print?.(asleep ? 1 : happy ? 2 : gasp ? 3 : rig.eyes[0].scale.y<.52 ? 1 : 0)
    return
  }
  const close=happy || rig.recipe.expression==='Happy'
  for(const {open,closed,sleep} of rig.lids){
    open.visible=!close&&!asleep
    closed.visible=close&&!asleep
    sleep.visible=asleep
  }
  if (rig.gasp) {
    rig.mouth.visible=!gasp
    rig.gasp.visible=gasp
  }
}

// Solve both links to a point relative to the hip and keep the requested
// angle of the sole as the pelvis rises and falls.
function plant(rig,j,drop,forward,up,toe,lateral=0){
  const a=rig.modern?.21:.185, b=rig.modern?.213:.186
  const down=a+b-drop-up
  const h=lateral?hypot(down,lateral):down
  const reach=min(a+b,max(.01,hypot(forward,h)))
  const bend=acos(min(1,max(-1,(reach*reach-a*a-b*b)/(2*a*b))))
  const thigh=-atan2(forward,h)-atan2(b*sin(bend),a+b*cos(bend))
  // Lean the solved leg back under the shifting hip. Unwind that
  // angle below the ankle so the sole stays level on the grass.
  const lean=lateral?-atan2(lateral,down):0
  rig.legs[j].rotation.set(thigh,0,lean,'ZXY')
  rig.calves[j].rotation.set(bend,0,0)
  rig.feet[j].rotation.set(toe-thigh-bend,0,-lean)
}

// Vertical loss of reach as a straight leg swings away from the hip.
function shortening(length,forward){
  return length-Math.sqrt(max(0,length*length-forward*forward))
}

// A unit of travel away from the viewer covers less screen space than
// one across the field. Recover that depth before aiming the stride.
// Only the anchor follows the painted hill, including old saved positions.
export const projectedDepth = .58

// At contact the feet and hips form an isosceles triangle. Project its
// altitude along the stride to find the hip offset for two extended legs.
function hipOffset(reach,run,rise){
  const span=hypot(run,rise)
  return span ? rise/span*Math.sqrt(max(0,reach*reach-span*span/4)) : 0
}

// Blend the two reach constraints without a corner in the vertical path
// as support changes. Always leave room for the longer of the two legs.
function smoothDrop(a,b){
  const overlap=max(0,.021-Math.abs(a-b))
  return max(a,b)+overlap*overlap/(4*.021)
}

// Rotate around the part of the tread that is touching the ground.
// Translate the ankle by the opposite displacement before solving the
// leg, so the cloth, ankle and sole all follow the same pivot.
function rollBoot(sole,angle){
  const c=cos(angle), s=sin(angle)
  let bottom=Infinity,pivot
  for(const point of sole){
    const y=point.y*c-point.z*s
    if(y<bottom){bottom=y;pivot=point}
  }
  return {angle,up:-.158-bottom,forward:pivot.z*(1-c)-pivot.y*s}
}

// Give the turn, walk and stop separate intervals. Cruise at constant
// speed between the two short ramps. The last step brings the feet level.
const turnTime=.12, ramp=.12, moving=1-2*turnTime
// For a long approach the actor would swivel on one foot for almost
// a second at each end. Shorten only the two stationary turns, leaving
// the time and speed of every travelling footstep unchanged.
export function approachTiming(duration){
  const pivot=min(.54,turnTime*duration)
  const saved=turnTime*duration-pivot
  const seconds=duration-2*saved
  return {seconds,phase(age){
    if(age<=0)return 0
    if(age>=seconds)return 1
    if(!saved)return age/duration
    const turns=ease(age/pivot)+ease((age-seconds+pivot)/pivot)
    return (age+saved*turns)/duration
  }}
}
export function travelProgress(t){
  const u=clamp((t-turnTime)/moving)
  if(u<ramp)return u*u/(2*ramp*(1-ramp))
  if(u>1-ramp)return 1-(1-u)**2/(2*ramp*(1-ramp))
  return (u-ramp/2)/(1-ramp)
}

// Limit both the leg swing and the change in ground height per step.
// Short legs need more steps than long ones on the same steep path.
export function stepCount(rig,action,dx,dy,size){
  const reach=rig.body.scale.z*(rig.soles?(action==='follow'?.57:.53):action==='follow'?.485:.43)
  // A diagonal step spends part of its reach on each axis.
  const count=hypot(dx/reach,dy/(.256*rig.height))/size
  // Complete the stride pair so both turns can share the inside foot.
  return 2*max(1,Math.ceil(count/2))
}

// Budget time for the actual footfalls. The turn and the two speed
// ramps take part of the trip, so counting them as cruise time would
// make the shortest legs hurry most on the way up to the bench.
export function travelSeconds({rig,size},action,dx,dy){
  const steps=stepCount(rig,action,dx,dy,size)
  const energy=rig.recipe.energy/100
  // Let a sleepy stroll take longer than an athlete's approach, while
  // covering the same distance on the same set of planted footprints.
  const rate=action==='follow'?3.24:2.29+.59*energy
  return max(1.5,steps/(rate*moving*(1-ramp)))
}
export function travelPose(actor,action,t,dx,dy){
  const {rig,body,model,size}=actor
  // Depth in the orthographic meadow is painted up the screen. A walk
  // toward the ridge should show the back even if it barely moves in x.
  // The actor's outer transform applies pitch before yaw. Undo both
  // here so a change of height cannot nudge a planted foot sideways.
  const {x:pitch,y:yaw}=body.rotation
  const depth=-dy/projectedDepth
  const right=dx*cos(yaw)-depth*sin(yaw)
  const along=(dx*sin(yaw)+depth*cos(yaw))*cos(pitch)-dy*sin(pitch)
  const turn=atan2(right,along)
  // For a half-turn the shoulders begin unwinding on the last two steps.
  // The face leads the torso, which follows the shift onto the support foot.
  const pivot=Math.abs(turn)/PI
  const distance=hypot(right,along)/(size*rig.body.scale.z)
  const steps=stepCount(rig,action,dx,dy,size)
  const stride=distance/steps
  const phase=travelProgress(t)*steps
  const contact=Math.round(phase)
  const pivotFoot=turn>0?1:0
  const support=(contact+pivotFoot)%2
  // Don't unwind the hips until the last plant. Finish the turn with
  // the free leg in a single swing, before bending for the seat.
  const halfStep=.5*(1-ramp)/steps
  const plantTime=turnTime+moving*(halfStep<ramp/2?Math.sqrt(2*ramp*halfStep):halfStep+ramp/2)
  const turnSpan=min(plantTime,.17+.1*pivot)
  // Pick the free foot up before the pelvis rotates, and lower it only
  // after the turn finishes. The inside sole stays on its original mark.
  const turning=ease(t/turnSpan)*ease((1-t)/turnSpan)
  const opening=ease((t/turnSpan-.12)/.88)
  const closing=ease((t-1+turnSpan)/(.88*turnSpan))
  const facing=opening*(1-closing)
  const step=phase-contact
  // Leave a brief double support as the weight crosses to the next
  // foot. The run can push off as soon as the new heel comes down.
  const passing=contact===0?step*2:contact===steps?1+step*2:step+.5
  const swing=action==='follow'?passing:clamp((passing-.012)/.976)
  const rise=sin(PI*swing)**2
  // Begin the opposite arm swing on the passing pose. The arm reaches
  // its furthest point when the opposite foot touches down.
  villagePose(rig,action,t,PI*(phase+pivotFoot-.5))
  model.rotation.y=facing*turn
  rig.hinge.rotation.y+=max(-.74,min(.74,turn))*(pulse(t,0,.087,.656,.887)-facing)
  rig.torso.rotation.z-=.135*sin(turn*.51)*pulse(t,.716,.835,.873,.977)
  const weight=pulse(t,.04,.162,.84,.968)
  // Let the hips rise as the planted leg straightens. Keep the thigh
  // long enough to reach its footprint even on the longest stride.
  const rush=action==='follow'
  const transfer=clamp(pivot*2.2)*4*turning*(1-turning)
  // Load the hop on the final plant. Hold that compression through
  // takeoff so there is no separate dip and stand before the seat.
  const crouch=!actor.perch?0:actor.perch.leaving!==undefined
    ? pulse(t,0,.043,.061,.139):ease((t-.914)/.085)
  // The arc of the supporting hip already gives the body its bounce.
  // A second downbeat here leaves the knees folded for the entire step.
  const settle=.003+.002*weight*rise+.019*transfer+.104*crouch
  const stepSway=(rig.cat?.128:.085)*weight*cos(PI*(phase+pivotFoot))
  rig.torso.rotation.z+=stepSway
  rig.hinge.rotation.z-=.49*stepSway
  rig.torso.rotation.x+=.25*crouch
  rig.hinge.rotation.x+=.14*crouch
  // Approach the last footprint from the correct side. Shifting the
  // whole stance after the foot lands makes it skate sideways. Keep
  // that leg's remaining stride in the direction of travel while the
  // shoulders turn back toward the viewer.
  const offset=rig.legs[pivotFoot].position.x*rig.body.scale.x
  const remaining=(contact-phase)*stride*rig.body.scale.z
  model.position.x=offset*(1-cos(model.rotation.y))+remaining*(sin(turn)-sin(model.rotation.y))
  model.position.z=offset*sin(model.rotation.y)+remaining*(cos(turn)-cos(model.rotation.y))
  rig.torso.rotation.z+=(pivotFoot?-.105:.105)*transfer
  // Keep one sole fixed on its footprint as the other passes it. The
  // landing velocity reaches zero before exchanging support legs.
  const back=max(0,contact-1), ahead=min(steps,contact+1)
  const heel=cos(PI*swing)
  // Wide cuffs obscure the crossing. Ease out of the rear print a
  // little longer, then bring the free boot through while it is high.
  const bootWalk=rig.soles&&!rush
  // On steep grades the legs already span the height difference.
  // Keep the wider weight shift there and the flat pivot at a seat.
  const risePerStep=(dy/(steps*size)+sin(pitch)*stride*rig.body.scale.z*cos(turn))/(cos(pitch)*rig.height)
  const levelWalk=bootWalk&&!actor.perch?1-ease(Math.abs(risePerStep)/.11):0
  const sweep=ease(swing)+(bootWalk?-.022:.014)*sin(tau*swing)*sin(PI*swing)
  const target=back+(ahead-back)*sweep
  // A step along the hill also moves up or down the screen. Solve for
  // each footprint at its own point on the path, including the outer
  // camera tilt. Keep the height of the grass separate from toe lift.
  const ground=rig.footing??=[0,0]
  // Roll off the rear toe, pass low under the hips, then reach with
  // a long leg. The run has a higher heel behind the body.
  // In a turn the free foot sweeps back before it comes through. Keep
  // lift relative to leg length, including on the shortest residents.
  // Keep extra clearance on the last step before hopping onto the bench.
  const mounting=actor.perch&&actor.perch.leaving===undefined&&contact===steps
  const pivotLift=mounting?.081/rig.height:.042
  let swingLift=rise*(rush?.046:rig.cat?.023:.015)*(1+.84*heel)*(1-transfer)+transfer*pivotLift
  let stanceZ=(contact-phase)*stride, freeZ=(target-phase)*stride-.118*transfer
  let stanceToe=0,freeToe=(rush?.29:.145)*rise*heel
  // Keep the recovering heel behind the planted ankle as the hips
  // cross it. The foot unfolds into the reach just before touchdown.
  const recover=rush?weight*facing*rise*(1-transfer):0
  freeZ-=.106*recover
  swingLift+=.054*recover
  const reach=rig.modern?.423:.371
  const leg=rig.stepLift??=[0,0]
  for(let j=0;j<2;j++){
    const forward=j===support?stanceZ:freeZ
    const z=model.position.z+forward*rig.body.scale.z*cos(model.rotation.y)
      -rig.legs[j].position.x*rig.body.scale.x*sin(model.rotation.y)
    ground[j]=((j===support?contact:target)-phase)*dy/(steps*size)
    const level=(ground[j]+sin(pitch)*z)/cos(pitch)
    leg[j]=level/rig.height
  }
  let contactSpan=stride, contactRise=0, contactCenter=0, heelLift=0
  if(rig.soles){
    // A heel leads, the tread settles, then the back heel peels up.
    // Keep both feet flat for the pivot into or out of a seat.
    // A flat boot at the first and last full split forces the hips
    // down to span both prints. Roll through those contacts too, then
    // settle onto the flat sole for the stationary part of the pivot.
    const edge=.5-.37*levelWalk
    const span=.5-.15*levelWalk
    const moving=ease((phase-edge)/span)*ease((steps-edge-phase)/span)
    const roll=(rush?.415:.38)*moving, landing=-.281*moving
    stanceToe=landing*(1-ease((step+.5)/.346))+roll*ease((step-.04)/.46)
    // Carry the raised heel forward before the ankle rolls through
    // neutral. The trouser hem otherwise hides most of the toe-off.
    freeToe=roll+(landing-roll)*ease((swing-.075)/.847)+.024*rise*heel*moving
    const backFoot=rollBoot(rig.soles[support],stanceToe)
    freeToe+=.09*transfer
    const frontFoot=rollBoot(rig.soles[1-support],freeToe)
    stanceZ+=backFoot.forward
    freeZ+=frontFoot.forward
    leg[support]+=backFoot.up
    leg[1-support]+=frontFoot.up
    // Keep daylight under the heel until its forward travel ends.
    // A narrow lift at mid-swing makes the heel skim near the ground.
    swingLift+=(rush?.007*rise**5:.015*rise)*moving
    const toe=rollBoot(rig.soles[support],roll)
    const heelStrike=rollBoot(rig.soles[1-support],landing)
    heelLift=heelStrike.up
    contactSpan+=heelStrike.forward-toe.forward
    contactRise=heelStrike.up-toe.up
    contactCenter=(heelStrike.forward+toe.forward)/2
  }
  freeToe+=.435*recover
  // Solve balance from consecutive *footprints*. If the pelvis follows
  // the midpoint of two moving ankles, it stalls every time both plant.
  // The two sides have slightly different heights in the pitched view.
  const grade=hipOffset(reach,stride,risePerStep)
  const across=offset*sin(turn)*Math.tan(pitch)/rig.height
  const lateral=2*across*sin(PI*phase)
  const hip=hipOffset(reach,contactSpan,risePerStep+contactRise+lateral)-contactCenter
  const shift=.042-.03*levelWalk
  const balance=weight*facing*(max(-.23,min(.23,hip))-shift*stride*sin(tau*phase))
  leg[1-support]+=swingLift
  const required=smoothDrop(
    shortening(reach,stanceZ+balance)-leg[support],
    shortening(reach,freeZ+balance)-leg[1-support],
  )
  const center=shortening(reach,max(-.23,min(.23,grade)))
  const low=shortening(reach,hip+contactCenter+.5*contactSpan)-.5*(risePerStep+lateral)-heelLift
  const dip=sin(PI*phase)**2
  // Cushion the exchange with a single dip. The rear boot rolls up
  // before the knee needs to bend to keep up with the moving hip.
  // A height difference between the prints already loads one knee.
  const cushion=bootWalk?max(0,.016-.25*Math.abs(risePerStep)-.66*Math.abs(across)):0
  const curve=center+(low-center+.008)*dip*(.53+.47*dip)+cushion*dip-across
  // In a run the lowest point is over the loaded foot. Letting the
  // stance leg straighten there adds a small second bounce on landing.
  const running=rush?ease(phase)*ease(steps-phase):0
  const compression=curve+running*smoothDrop(0,center+.035*(1-dip)-curve)
  const drop=settle+smoothDrop(required,compression*weight*facing-.005)
  if(rush){
    // The foot solver has already lowered the hips to reach this pair
    // of footprints. Carry the pelvis through a single arc in the air,
    // then let the next stance take over as the leading foot lands.
    const drive=weight*facing*running
    const elapsed=Math.abs(step)
    // Take off from the standing height on this grade. Blending over
    // the full push and landing keeps a downhill step from snapping up.
    const flight=drive*ease((elapsed-.14)/.28)
    const arc=.10-center-.8*(.5-elapsed)**2
    rig.base.position.y=rig.height*flight*smoothDrop(0,drop+arc)
    // Follow the same trailing heel across the change of support. It
    // clears the ground behind the body before swinging under the hips.
    const push=drive*pulse(step<0?step+1:step,.218,.514,.546,.913)
    const back=(rig.soles?.093:.065)*push
    const peel=(rig.soles?.52:.69)*push
    if(step>0){
      stanceZ-=back
      stanceToe+=peel
    }else{
      freeZ-=back
      freeToe+=peel
    }
    leg[step>0?support:1-support]+=.128*push
  }
  rig.body.position.y=-drop*rig.height
  rig.body.position.z=-balance*rig.body.scale.z
  rig.torso.rotation.x+=grade*.80*weight*(1-transfer)
  rig.alignSpine?.()
  plant(rig,support,drop,stanceZ+balance,leg[support],stanceToe)
  plant(rig,1-support,drop,freeZ+balance,leg[1-support],freeToe)
}

// Seconds, independent of render rate. A resident can look twice between
// blinks, or blink without looking away. Scrubbing samples the same take.
export function restTiming(r,elapsed,index=0){
  const key=173*index+41
  const pace=.88+r.energy*.002+seedValue(key)*.09
  const time=elapsed*pace
  const body=(time/(4.37+.93*seedValue(key+1))+index*.173)%1
  const breath=sin(tau*(time/2.46+seedValue(key+2))+.27*sin(time*.97))
  const watch=time+(index?5.1*seedValue(key+3):0)
  const turn=Math.floor(watch/5.1)
  const start=.42+1.96*seedValue(key+turn*7+4)
  const eyeTime=watch-turn*5.1-start
  const linger=.67+.98*seedValue(key+turn*7+5)
  const far=seedValue(key+turn*7+6)>.22
  const attend=pulse(eyeTime,0,.083,linger,linger+.112)
  const look=far?pulse(eyeTime,.12,.48,linger+.039,linger+.53):0
  // Let a longer glance lead a small habitual gesture. Keep the
  // hands behind the eyes and let them settle last.
  const habit=far&&linger>1.04?pulse(eyeTime,.29,.78,linger+.09,linger+.65):0
  const interval=3.58+seedValue(key+8)*.77+(r.personality==='Lazy'?.7:r.personality==='Peppy'?-.42:0)
  const lids=time+interval*seedValue(key+7)
  const cycle=Math.floor(lids/interval)
  const beat=lids-cycle*interval-.42-2.15*seedValue(key+cycle*11+8)
  const close=r.personality==='Lazy'?.26:r.personality==='Snooty'?.194:.119
  const blink=pulse(beat,0,.049,close,close+.061)
  const twitch=pulse(eyeTime,.077,.139,.209,.422)
  // In the quiet gameplay at 4m58s the palms rise and fall together
  // about once a second. The head, gaze and breathing run independently.
  const period=1.21-.0021*r.energy+.105*seedValue(key+9)
  const phase=tau*(elapsed/period+seedValue(key+10))+.261*breath
  const strength=(.91+.09*sin(.89*time))*(1-.26*look)
  const rock=sin(phase)*strength
  const sway=sin(phase*.5-.41)*strength
  return {body,breath,attend,look,blink,twitch,rock,sway,habit}
}

export function restAt(rig,elapsed,index=0,still=false){
  const timing=restTiming(rig.recipe,elapsed,index)
  if(still)return villagePose(rig,'rest',0,undefined,{
    still:true,blink:timing.blink,breath:.25*timing.breath,twitch:0,
  })
  return villagePose(rig,'rest',timing.body,undefined,timing)
}

export function villagePose(rig,action,t,travelPhase,timing) {
  rig.footing?.fill(0)
  const {body,hinge,home,arms,torso,recipe:r,base}=rig
  body.position.z=0
  const passing=action==='pass'
  if(passing)action='watch'
  const grass=action==='grassSit'
  if(grass)action='sit'
  const energy=r.energy/100, outgoing=r.sociability/100, curious=r.curiosity/100
  const weight=pulse(t,0,.15,.84,1)
  const breath=timing?.breath??sin(t*tau*(action==='rest'?2:1))
  const look=action==='rest'?(timing?.look??pulse(t,.16,.33,.57,.749)):0
  const attend=action==='rest'?(timing?.attend??pulse(t,.11,.149,.56,.625)):0
  const rocking=rig.modern&&action==='rest'&&timing&&!timing.still
  const rock=rocking?timing.rock:0
  const shift=rocking?timing.sway:0
  const habit=rocking?timing.habit:0
  let pitch=.023*breath, yaw=(.11+.23*curious)*look, roll=.052*look
  let bow=0, turn=0, sway=0, drop=.007-.005*breath, lift=0, height=0, lateral=0
  let eyes=1-.94*(timing?.blink??max(pulse(t,.119,.138,.147,.17),pulse(t,.788,.807,.814,.836)))
  let happy=false, gasp=false, asleep=false
  const wave=action==='wave'||action==='flourish'||action==='check'
  const walking=action==='walk'||action==='follow'
  const dancing=action==='dance'||action==='copy'
  const leaping=action==='joy'||action==='jump'
  const big=action==='jump'
  // A greeting has two beats. Keep the jump short, then invite the other
  // person over with one paw while standing firmly on both feet.
  const invite=action==='joy'&&r.personality==='Peppy'?pulse(t,.41,.54,.812,.976):0
  const beckon=invite*sin(tau*(t-.55)*4.65)
  let reach=0, swing=0
  const beat=tau*t*(action==='copy'?2:3)
  const stride=travelPhase??tau*t*(action==='follow'?3:2)
  const reachZ=walking?(action==='follow'?.242:.202)*cos(stride)*weight:0
  if (wave) {
    const settle=pulse(t,.012,.095,.112,.24)
    reach=pulse(t,.075,.258,.734,.968)
    swing=sin((t-.251)*tau*3.68)*pulse(t,.212,.321,.664,.83)
    pitch+=.15*settle-.067*reach
    yaw-=.105*reach
    roll+=(.102+.061*outgoing)*reach+.032*swing
    turn=.086*reach
    sway=.04*reach
    drop+=.047*settle+.019*pulse(t,.778,.863,.881,.98)
    happy=outgoing>.53 && t>.246 && t<.677
  } else if (leaping) {
    const hopTime=big?t:clamp(t*seconds.joy/1.46)
    const crouch=pulse(hopTime,.025,.139,.155,.246)
    const land=pulse(hopTime,.597,.692,.701,.852)
    const arc=clamp((hopTime-.234)/.394)
    lift=4*arc*(1-arc)
    height=lift*(big?.435:.255)*(.78+.32*energy)
    drop+=.099*crouch+.079*land+.019*(invite-beckon)
    reach=pulse(hopTime,.086,.37,.511,.823)
    pitch+=.183*crouch+.14*land-.139*reach-.131*big*weight
    bow=.197*crouch+.124*land
    yaw+=big*(.46-.64*t)*weight
    roll-=.108*reach+.153*invite
    turn-=.195*invite
    sway-=.089*invite+.037*beckon
    happy=!big && ((hopTime>.177&&hopTime<.801)||invite>.41)
    gasp=big && t>.153 && t<.58
  } else if (walking) {
    const rush=action==='follow'
    swing=sin(stride)*weight
    turn=.114*cos(stride)*weight
    bow=(rush?.449:.053)*weight
    // At speed the trailing toe leaves the ground before the next heel
    // arrives. Move the whole root so the hands, clothes and head rise
    // together. Weight-bearing phases still use the planted foot solver.
    if(rush)height=.146*rig.height*weight*ease((Math.abs(cos(stride))-.56)/.44)
    pitch+=.034*weight*cos(stride*2-.58)
    roll-=.042*swing
    yaw+=.13*pulse(t,.29,.45,.61,.79)
    drop=shortening(rig.modern?.423:.371,reachZ)+.005
  } else if (dancing) {
    swing=sin(beat)*weight
    reach=weight*(.68+energy*.41)
    const bounce=(1-cos(beat*2-.35))*.5*weight
    drop+=.06*bounce
    sway=.105*swing
    turn=.24*sin(beat-.43)*weight
    pitch+=.117*bounce
    yaw+=.224*sin(beat-.77)*weight
    roll+=.152*sin(beat-.27)*weight
    happy=t>.19&&t<.75
  } else if (action==='surprise'||action==='duck') {
    const duck=action==='duck'
    const pop=pulse(t,.071,.172,.215,.384)
    reach=pulse(t,.084,.208,.54,.883)
    drop+=duck?.147*reach:.047*pulse(t,.265,.371,.4,.531)
    height=duck?0:.091*pop
    bow=(duck?.288:-.103)*reach
    yaw+=(duck?.466:-.17)*pulse(t,.365,.58,.69,.945)
    pitch+=(duck?.18:-.11)*reach-.087*pop
    eyes=1+.145*reach
    gasp=t>.111&&t<.76
  } else if (action==='doze') {
    const nod=pulse(t,.32,.46,.51,.57)+pulse(t,.586,.719,.758,.809)
    const wake=pulse(t,.76,.831,.855,.94)
    asleep=t>.196&&t<.782
    eyes=asleep ? .93 : 1-.75*pulse(t,.095,.202,.76,.798)+.1*wake
    pitch+=.19*weight+.165*nod-.164*wake
    roll-=.15*weight
    drop+=.013*nod
    bow=.077*weight
    gasp=t>.8&&t<.878
  } else if (action==='sniff') {
    bow=.38*weight
    pitch+=.32*weight+.06*sin(5*tau*t)*weight
    drop+=.118*weight
    yaw-=.114*weight
    happy=t>.32&&t<.75
  } else if(action==='watch') {
    reach=pulse(t,.029,.201,.773,1)
    yaw+=(.51-.92*ease((t-.157)/.66))*reach
    pitch-=(.135+.169*sin(PI*t))*reach
    roll+=.16*reach
    gasp=t>.2&&t<.423
  }
  const notice=pulse(t,.012,.11,.77,.97)
  const focus=pulse(t,.08,.29,.71,.96)
  const touch=pulse(t,.27,.5,.548,.76)
  const side=rig.side||1
  // A passing ball is below the knees. A butterfly uses the same
  // attention cycle above eye level, with no need to guard a shoe.
  const careful=passing&&rig.modern&&(r.hobby==='Fashion'||r.personality==='Smug')
  const clear=careful?pulse(t,.401,.49,.507,.612):0
  const cuff=careful?pulse(t,.568,.722,.844,.99):0
  if(careful){
    const brace=pulse(t,.328,.449,.498,.648)
    sway+=side*(.285*brace-.072*cuff)
    turn-=side*(.391*clear+.42*cuff)
    bow+=.226*cuff
    roll-=side*(.18*clear-.22*cuff)
    drop+=.079*brace-.049*clear+.056*cuff
    happy=t>.698&&t<.85
  }
  const perch=rig.modern&&action==='sit' ? .21*(1-cos(1.31*weight)) : 0
  if(action==='sleeve'||action==='study'){
    pitch+=focus*.32
    yaw-=focus*.22
    roll+=.117*focus
    bow+=.105*focus
    drop+=.028*focus
  }else if(action==='warm'||action==='listen'){
    const pace=action==='warm'?1:r.personality==='Smug'?.91:.74
    const shift=sin(beat)*weight
    sway=.103*pace*shift
    turn=.263*pace*shift
    pitch+=.088*pace*(1-cos(beat*2))*weight
    roll+=.123*shift
    drop+=.058*pace*weight*(.5+.5*cos(beat*2))
    if(action==='listen'){
      yaw+=side*(.25+.153*shift)*weight
      happy=t>.34&&t<.66
      roll+=.085*shift
    }
  }else if(action==='nod'||action==='check'||action==='flourish'){
    pitch+=pulse(t,.31,.49,.55,.83)*.232
    roll+=.06*weight
  }else if(action==='peek'){
    const turnAway=pulse(t,.49,.69,.81,.974)
    yaw+=side*(.38*focus-.61*turnAway)
    pitch-=.136*focus+.098*turnAway
    roll-=side*.17*focus
    turn-=side*.344*turnAway
    sway+=side*.105*focus
  }else if(action==='sit'){
    pitch+=.114*weight
    roll+=.08*weight
    bow+=.064*weight
    // Hip descent follows the shorter of the two knee arcs. A linear
    // descent drove the feet through the floor halfway into the seat.
    drop=rig.modern?perch+drop*(1-weight):drop+.179*weight
    asleep=r.personality==='Lazy'&&t>.37&&t<.81
  }else if(action==='nudge'){
    const active=r.personality==='Jock'
    const gather=pulse(t,.07,.2,.246,.411)
    const release=pulse(t,.52,.64,.702,.928)
    if(rig.modern){
      // Load the opposite leg on approach, drive over the striking
      // side and let the weight return after the paw has passed.
      const load=pulse(t,.118,.285,.317,.503)
      const drive=pulse(t,.337,.558,.641,.868)
      lateral=side*(active?.078:.049)*(drive-load)
    }
    pitch+=.27*focus
    yaw+=side*.26*focus
    bow+=.227*touch+(active?.24:.095)*gather
    drop+=.242*touch+(active?.11:.034)*gather
    turn+=side*((active?.37:.17)*gather-(active?.32:.108)*release)
    sway-=side*(.207*touch-.07*gather+.045*release)
    roll+=side*(active?-.08:.13)*release
    happy=t>.65&&t<(active?.83:.76)
  }
  // Preserve a resident's resting attitude on either side of an action.
  const relaxed=rig.modern ? (action==='rest'?1:1-weight) : 0
  if(relaxed){
    const shift=sin(t*tau)
    if(r.personality==='Smug'){
      yaw+=(.078+.203*look)*relaxed
      roll+=(.044+.074*look)*relaxed
      turn+=(-.13+.214*look)*relaxed
      sway+=.053*relaxed*look
    }else if(r.personality==='Lazy'){
      pitch+=(.134-.145*look)*relaxed
      yaw+=.254*look*relaxed
      sway+=.045*relaxed
    }else if(r.personality==='Snooty'){
      pitch-=.089*relaxed
      yaw-=(.17+.31*look)*relaxed
      roll+=.072*relaxed
    }else if(r.personality==='Cranky'){
      pitch+=(.016+.27*look)*relaxed
      yaw-=.103*relaxed
    }else if(r.personality==='Jock'){
      turn+=(.038+.118*shift)*relaxed
      sway+=.052*shift*relaxed
      drop+=(.014+.009*breath)*relaxed
      pitch-=.047*relaxed
      yaw+=.103*relaxed
    }
  }
  if(rig.modern&&action==='rest'){
    pitch+=.012*sin(t*tau*4)
    yaw-=.05*look
    // Move the weight over the planted legs. The shoulder beat is larger
    // than the dip at the knees, and smaller for a sleepy or absorbed guest.
    if(rocking){
      const amplitude=.64+.39*energy
      drop+=.035*(1-rock)*amplitude
      turn+=.102*shift
      sway+=.078*shift*amplitude
      pitch-=.042*rock
      roll-=.052*shift
      if(r.personality==='Peppy'){
        pitch-=.048
        sway+=.028*shift
        drop+=.014*(1-rock)
      }else if(r.personality==='Sisterly'){
        turn-=.09
        roll+=.049
      }else if(r.personality==='Lazy'){
        bow+=.049*(1-look)
        roll-=.23*habit
        pitch+=.147*habit
        eyes*=1-.954*ease((habit-.82)/.18)
      }else if(r.personality==='Normal'){
        bow+=.147*habit
        roll+=.163*habit
        pitch-=.094*habit
      }else if(r.personality==='Jock'){
        turn+=.266*shift*habit
        drop+=.026*(1-rock)*habit
        bow+=.124*habit
      }else if(r.personality==='Cranky'){
        bow+=.036+.088*look
        pitch+=.18*habit
        yaw-=.38*habit
      }
    }
  }
  const hop=rig.pose==='Hop'?.135*(action==='rest'?1:1-weight):0
  base.position.y=height+hop
  base.rotation.z=hop*.867
  body.position.x=lateral*body.scale.x
  body.position.y=-drop*rig.height
  torso.rotation.set(bow,turn,sway,'YXZ')
  if(rig.modern)rig.alignSpine()
  else{
    torso.position.set(.54*sin(sway),.54*(1-cos(bow)*cos(sway)), -.54*sin(bow))
    hinge.position.set(-.67*sin(sway),rig.neck+rig.height*(.01*breath-drop-.68*(1-cos(bow))),.67*sin(bow))
  }
  hinge.rotation.set(home.x+pitch,home.y+yaw,home.z+roll,'YXZ')
  for(let j=0;j<2;j++){
    const s=j?1:-1
    let x=-.028+.024*breath, z=.023*breath, y=0, up=0, forward=0, toe=0
    if (wave) {
      if(!j){
        z+=reach*(1.526+.188*outgoing)+.238*swing
        y=.41*reach
        x-=.14*reach
      }else z+=.144*reach
    }else if (leaping) {
      z+=reach*(1.23+.22*energy+s*.18)
      z+=j?1.18*invite+.37*beckon:.27*invite
      x-=reach*.174
      x-=j?.41*invite:.22*invite
      y-=s*reach*.29
      up=lift*(j?.079:.046)
      forward=lift*s*.109
      toe=lift*(j?-.18:.208)
    }else if(walking) {
      const rush=action==='follow'
      const lift=max(0,-s*swing)**2
      forward=s*reachZ
      up=(rush?.072:.026)*lift*(1-.84*s*cos(stride))
      toe=rush?.48*lift:-s*.15*cos(stride)*lift
      if(rig.soles && travelPhase===undefined){
        const roll=rollBoot(rig.soles[j],(-s*cos(stride))*(rush?.36:.275)*weight)
        toe=roll.angle
        forward+=roll.forward
        up+=roll.up
      }
      const pump=s*cos(stride)*weight
      x+=pump*(rush?.85+.19*energy:.51+.21*energy)
      z-=(rush?.34:.125)*weight
    }else if(dancing) {
      x-=reach*.392+s*swing*.46
      z+=.581*reach+s*.455*swing
      up=.086*max(0,s*swing)**2
      forward=.068*up/.086
      toe=-.16*up/.086
    }else if(action==='duck'||action==='surprise') {
      x-=reach*.573
      z+=reach*.68
    }else if(action==='sniff') x+=.56*weight
    else if(action==='watch'&&j) x-=.381*reach
    if(rig.modern){
      if(careful){
        // Steer one toe clear and check the cuff once it has passed.
        if(s===side){
          up=.203*clear
          forward=-.146*clear
          toe=.34*clear
          z+=.274*clear
        }else z+=.21*clear
      }
      if(relaxed){
        z+=relaxed*(.021*sin(t*tau*4+.48*j)-.046)
        if(rocking){
          const occupied=!j&&['Computer','Flower','Record','Keys'].includes(r.prop)
          const spring=r.personality==='Peppy'?.195:r.personality==='Lazy'?.091:.153
          z+=(occupied?.32:1)*(spring*rock-.013+s*.032*shift)
          x+=s*(occupied?.034:.105)*shift
          if(r.personality==='Peppy')z+=.147
          if(r.personality==='Snooty'&&j)x-=.26
          if(r.personality==='Jock')x-=.114*(1+s*shift)
        }
        if(r.personality==='Lazy'){x-=.18*relaxed;z-=.204*relaxed}
        if(r.personality==='Snooty'){x+=s*.31*relaxed;z-=(j?.115:.147)*relaxed;y-=.12*relaxed}
        if(r.personality==='Smug'){
          // At the gameplay camera the hand centres stay nearly a head
          // width apart. Carry the asymmetry in the bend and shoulders.
          const settle = timing?.look??pulse(t,.19,.38,.62,.82)
          x+=(s*.118 + (j ? -.094 : .042)*settle)*relaxed
          z+=((j?.067:.12) + (j ? .018 : -.017)*settle)*relaxed
          y-=.059*relaxed
        }
        if(r.prop==='Gloves'){
          x-=(.058+.073*s+.068*sin(t*tau*2+j))*relaxed
          z+=(.079-.065*look)*relaxed
        }else if(!j&&r.prop==='Computer'){
          x-=(.104+.31*look)*relaxed
          y+=.218*relaxed
          z-=.139*relaxed
        }
      }
      const covered=r.prop==='Gloves', device=!j&&r.prop==='Computer'
      if(covered)forward+=.057*s*(action==='nudge'?1:relaxed)
      let flex=covered?(.32+.212*s+.284*look):device?.52+.41*look:.13
      if(r.personality==='Smug'&&!covered){
        flex+=j?.345+.158*look:.234
        x+=(j?.197:-.012)*relaxed
        z+=(j?.059:.055)*relaxed
      }
      if(r.personality==='Lazy'&&!covered){
        flex+=.571-.166*look
        z-=.214*relaxed
        y+=s*.546*relaxed
      }
      if(r.personality==='Snooty'&&!covered){
        flex+=j?.08:.147+.23*look
        x+=j?-.26*relaxed:.11*relaxed
        y+=j?0:-.154*relaxed
      }
      const pump=action==='follow'?.73-.35*s*cos(stride):.18-.073*s*cos(stride)
      const curl=relaxed*flex+(action==='sleeve'||action==='study'?.516*focus:wave&&!j?.28*reach:walking?pump*weight:.06*weight)
      const inward=covered?.128:r.personality==='Smug'&&!device?(j?.076:.061):0
      rig.forearms[j].rotation.set(-curl,0,-inward*s*relaxed)
      if(habit){
        if(r.personality==='Lazy'&&j){
          // A sleepy cheek rub leaves the other hand free for a flower.
          x-=(.822+.076*rock)*habit
          z-=.12*habit
          y+=.084*habit
          rig.forearms[j].rotation.x-=.86*habit
        }else if(r.personality==='Normal'&&(j||!rig.prop)){
          x-=.85*habit
          z-=.58*habit
          rig.forearms[j].rotation.x-=.96*habit
        }else if(r.personality==='Jock'&&(covered||j||!rig.prop)){
          // Shift the guard from one shoulder to the other.
          const guard=habit*(.85+.15*s*rock)
          x-=.77*guard
          z-=.44*guard
          rig.forearms[j].rotation.x-=.89*guard
        }else if(r.personality==='Cranky'&&device){
          x-=.244*habit
          z+=.207*habit
          rig.forearms[j].rotation.x-=.125*habit
        }
      }
      if(careful&&s===(rig.prop?1:side)){
        x-=.75*cuff
        z-=.49*cuff
        rig.forearms[j].rotation.x-=.88*cuff
      }
      if(invite&&j)rig.forearms[j].rotation.x-=.42*invite+.23*beckon
      rig.wrists[j].rotation.set(covered?-.035*relaxed:device?.486*relaxed:0,
        covered?.346*s*relaxed:device?-.244*relaxed:0,device?-.33*relaxed:0)
      if(action==='sleeve'||action==='study'){
        // Lift the sleeve first. Only once it is up does the free hand
        // brush the cuff and travel back towards the elbow.
        const inspect=action==='sleeve'
        const lift=inspect&&j?pulse(t,.213,.383,.613,.802):focus
        x-=(j?.84:1.34)*lift
        y+=(j?-.87:.64)*lift
        z-=.494*lift
        if(inspect&&j){
          x-=.18*touch
          y-=.29*touch
          rig.forearms[j].rotation.x-=.24*touch
        }
      }
      if(action==='nudge'&&s===side){
        z-=(.57-.32*ease((t-.52)/.18))*touch
        x-=.12*focus
        z+=(r.personality==='Jock'?.43:.19)*pulse(t,.55,.665,.69,.85)
      }else if(action==='nudge'){
        x-=touch*(r.personality==='Jock'?1.08:.28)
        z+=.25*touch
      }
      if(action==='listen'){
        // Let a free hand mark the off-beat. A quiet listener rocks on
        // the heels while the showier one snaps a cuff up on the beat.
        const pulse=weight*(.5-.5*cos(beat*2-.28))
        const showy=r.personality==='Smug'||r.hobby==='Music'
        const lead=j||!r.prop
        z+=s*.21*weight*sin(beat)
        if(lead){
          x-=(showy?.49:.22)*pulse
          z+=(showy?.43:.17)*pulse
          rig.forearms[j].rotation.x-=(showy?.67:.31)*pulse
        }
        if(showy)up=.059*weight*max(0,s*sin(beat))**2
      }
      if(action==='warm'){
        const jab=.5+.5*s*sin(beat)
        x-=weight*(.5+.94*jab**3)
        z-=weight*.206
        rig.forearms[j].rotation.x-=weight*(1-jab)*.8
      }
      if(action==='peek'&&s===side){
        x-=.38*focus
        rig.forearms[j].rotation.x-=.64*focus
      }
      if(action==='flourish'&&!j){
        x-=.39*reach
        rig.forearms[j].rotation.x-=.42*reach
      }
      if(action==='check'){
        x-=.679*focus
        z-=j?.33*focus:.73*focus
      }
      if(action==='sit'){
        x-=j?.04*weight:.32*weight
        z-=(j?.56:.33)*weight
        // Lift the occupied paw above the rising knee while keeping
        // the terminal on the same grip through the seated turn.
        if(device){
          x-=.202*weight
          z+=.224*weight
          rig.forearms[j].rotation.x-=.17*weight
        }
      }
      if(wave&&!j)z-=.401*reach
      if(rig.ears[j]){
        const twitch=timing?timing.twitch*(j?.33:1):pulse(t,.196+.06*j,.272+.06*j,.31+.06*j,.443+.06*j)
        const tuck=r.personality==='Lazy'?.26:r.personality==='Normal'?-.157:0
        rig.ears[j].rotation.z=s*(.049*breath+.189*twitch+tuck*habit)
      }
      if(rig.tail&&!j){
        const swing=(.074+.106*energy)*sin(t*tau)
        if(r.tail==='Curl'){
          // Sweep around the haunches. Counter the backward lean of
          // the skull, so a raised chin never passes into the plume.
          const follow=.81*min(0,pitch)+.226*min(0,roll)
            -.76*min(.118,max(0,bow))+.7*max(0,bow-.191)
          // The base of the curl leads the tip when Tech looks up.
          const perk=rocking?.036+.029*rock+.074*attend:0
          // Counter the moving shoulder so the curl trails the stride
          // and stays clear of the back of the head.
          if(walking)rig.tail.rotation.set(-.76*bow,-.09*weight*sin(stride-.52),.052*weight*sin(stride))
          else rig.tail.rotation.set(.031*breath+follow+perk,-.119+.14*sin(t*tau-.43),.031+.21*swing-.049*lift)
        }else{
          rig.tail.rotation.set(.076*breath,(r.markings==='Calico'?-.4:0)+.14*sin(t*tau-.43),swing+.217*lift)
        }
      }
    }
    arms[j].rotation.set(x,y,s*z,'YXZ')
    if(action==='sit'&&rig.modern&&weight>0){
      // The seat supports the hip. Swing the shin forward after the
      // thigh clears the front board and tip the sole toward the viewer.
      // Boots need extra room under the cuff compared with small paws.
      plant(rig,j,drop-perch,forward,0,0)
      const boots=r.shoes==='Moc toes'||r.shoes==='Boots'||r.shoes==='Combat boots'
      const bend=weight*(1.452+.046*s)
      const extend=weight*weight
      const rock=sin(tau*t*2+j*1.33)
      const shin=extend*(grass?1.32:(boots?.971:rig.head==='Human'?1.098:1.297)+.071*rock)
      // A long, flat boot must leave the floor before the heel can roll.
      const sole=extend*(boots?weight:1)*(grass?1.13:(boots?1.018:1.348)+.052*rock)
      rig.legs[j].rotation.x-=bend
      rig.calves[j].rotation.x+=bend-shin
      rig.feet[j].rotation.x+=shin-sole
      rig.feet[j].rotation.y=.047*s*weight
    }else plant(rig,j,drop,forward,up,toe,lateral)
    rig.eyes[j].scale.y=rig.eyes[j].userData.s*eyes
  }
  rig.holdFlower?.()
  expression(rig,happy,gasp,asleep)
  if(rig.modern){
    if(action==='rest'&&attend>.18&&eyes>.52)rig.print?.(r.personality==='Lazy'?5:r.personality==='Snooty'||r.prop==='Computer'?5:6)
    else if(action==='peek'&&notice>.28)rig.print?.(t>.695?1:side<0?7:4)
    // A passing ball already steers the pupils in track(). Don't snap
    // back to the approach side between following it and smiling.
    else if(!passing&&!happy&&!gasp&&!asleep&&eyes>.52&&notice>.45&&['study','watch','nudge','sleeve','nod'].includes(action))
      rig.print?.(action==='study'||action==='sleeve'||side<0?5:6)
  }
  return lift
}
