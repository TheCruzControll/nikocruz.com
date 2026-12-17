// A personality changes the timing and social response. An activity is a
// preference, independent of the model, clothing and name.
export const social={
  Normal:['wave',.54,7,'Oh, hi.','Want to sit?','Nice seeing you again.'],
  Peppy:['joy',.09,8,'Over here!','Another round?','Come dance!'],
  Sisterly:['check',.21,10,'You good?','Need a hand?','I saved you a seat.'],
  Snooty:['peek',.68,9,'Hm?','That one bloomed.','You again. Hi.'],
  Lazy:['doze',.82,11,'Five more minutes.','Found a warm spot.','One more roll. Then a nap.'],
  Jock:['warm',.11,6,'Ready?','Last one there!','Time me again?'],
  Cranky:['nod',.73,5,'One second.','Knew it.','I took another look.'],
  Smug:['flourish',.32,10,'Hey.','Raw denim. Always.','Good record.'],
}
export const favorite={Fashion:'sleeve',Nature:'sniff',Play:'follow',Education:'study',Fitness:'warm',Music:'listen'}
export function familiarLine(r,visits){
  return social[r.personality][visits>=3?(r.subtype==='B'?5:4):3]
}
export function cadence(r,count=0){
  return Math.max(.04,social[r.personality][1]+(.6-r.sociability/100)*.33-(count>=3?.09:0))
}
// Travel costs depend on the distance covered in units of the resident's
// scale. Watching, reading and other quiet responses let them catch a breath.
export function fatigueChange(kind,duration,distance=0){
  if(kind==='walk'||kind==='follow')return distance*(kind==='follow'?.081:.035)
  if(kind==='doze')return -.14
  if(['warm','net','dance','joy','jump'].includes(kind))return .072
  return -.012*duration
}
export function seedValue(n){
  let x=Math.imul(n^0x5bf03635,0x45d9f3b)
  x=Math.imul(x^(x>>>16),0x45d9f3b)
  return ((x^(x>>>16))>>>0)/4294967296
}
export function choose(r,event,needs={}){
  const {distance=0,reach=Infinity,tired=0,active,avoid=[],hour=13,nearby=false,
    familiar=0,seed=0,terrain=true,hands=true,available=true,mobile=true,standing=mobile,observed}=needs
  const [socialMove,,wake]=social[r.personality]
  const energy=r.energy/100, interest=r.curiosity/100, ext=r.sociability/100, nerve=r.bravery/100
  const time=((hour-wake+24)%24)
  const sleepy=time>16&&r.personality!=='Cranky'?.35:0
  const engaged=distance<=reach && available
  const scores=new Map()
  let n=seed
  function score(kind,amount,allowed=true){
    if(!allowed||!kind)return
    // An in-place warmup keeps both soles planted, even on a bank
    // too steep for a step. A seated character can still follow by eye.
    if(kind==='warm'&&!standing)return
    if(['follow','walk','jump','nudge','sniff'].includes(kind)&&(!terrain||!mobile))return
    if(['nudge','sleeve','catch','check'].includes(kind)&&!hands)return
    const recent=avoid.includes(kind)&&kind!=='rest'
    const cost=kind==='rest'||kind==='doze'?0:.22*Math.min(distance/Math.max(reach,.001),1)
    const value=amount-cost-(recent?.47:0)+(active===kind?.06:0)+seedValue(++n)*.068
    scores.set(kind,Math.max(value,scores.get(kind)??-Infinity))
  }
  score('rest',.27+tired*.72+sleepy+(1-energy)*.1)
  if(engaged){
    if(event==='quiet'){
      score('rest',.5+tired*.41+(r.quirk==='Daydream'?.09:0))
      // Walking requires a destination and an arrival action on the hill.
      const idle = ['Play','Nature'].includes(r.hobby) ? 'watch' : favorite[r.hobby]
      score(idle,.71+energy*.17-tired*.57)
      score('doze',.44+sleepy+.22*(1-energy),r.personality==='Lazy'||sleepy>0)
      score(socialMove,ext*.61+(r.personality==='Peppy'?.39:.02),nearby)
    }else if(event==='neighbor'||event==='tumble'){
      score('watch',.46+.31*(1-ext))
      score(socialMove,.43+ext*.57+Math.min(.18,familiar*.05)+(r.personality==='Snooty'?.21:0))
      score('nod',.88,r.personality==='Cranky')
      score('check',1.3,event==='tumble'&&r.personality==='Sisterly')
      score('flourish',1.08,r.personality==='Smug')
      score('joy',1.06,r.personality==='Peppy')
      // Echo a gesture already in view, never a prop action or an injury.
      // Use the listener's own pose, energy and cooldown for the reply.
      if(event==='neighbor'&&r.quirk==='Imitate'&&standing&&
        ['wave','nod','joy','flourish','warm'].includes(observed)&&!avoid.includes(observed)){
        score(observed,1.27+.13*ext-.82*tired,observed!=='joy'||terrain&&mobile)
      }
      // A familiar greeting can be quieter than the first one without
      // sending both the reserved and the eager neighbor back to watching.
      if(event==='neighbor'&&avoid[0]===socialMove){
        if(r.personality==='Peppy')score('wave',1.13)
        if(r.personality==='Snooty')score('nod',1.02)
      }
    }else if(event==='ball'||event==='catch'){
      score('watch',.41+interest*.26)
      score('peek',1.03,r.personality==='Snooty')
      // Lazy A watches with one eye even off the bench. A Play hobby
      // still wins when the resident can reach the ball.
      score('peek',.79,r.personality==='Lazy'&&(!mobile||r.subtype==='A'))
      score('nudge',1.2-tired*.62,r.hobby==='Play')
      score(event==='catch'?'catch':'nudge',.54+energy*.39+nerve*.18,r.hobby==='Fitness'||r.personality==='Jock')
      score('catch',.14+ext*.57+energy*.34,event==='catch')
    }else if(event==='music'){
      score('listen',r.hobby==='Music'?1.26:r.personality==='Smug'?.98:.27+interest*.43)
      score('peek',.78,r.personality==='Snooty'||r.personality==='Lazy')
      score('dance',1.29,r.hobby==='Music'&&ext>.86)
    }else if(event==='timer'){
      score('warm',r.hobby==='Fitness'?1.3:energy*.66)
      score('wave',.77,r.personality==='Peppy')
    }else if(event==='bench'){
      score('sit',r.personality==='Lazy'||r.personality==='Snooty'?1.28:.79)
      score('sleeve',1.14,r.hobby==='Fashion')
    }else{
      score('watch',.45+interest*.27)
      score('surprise',.6+.19*(1-nerve),event==='bird')
      score('sniff',1.16,event==='flower'&&r.hobby==='Nature')
      score('study',1.14,r.hobby==='Education')
      score('peek',1.08,r.personality==='Snooty'&&event!=='flower')
      score('jump',nerve*.49+energy*.58+(r.quirk==='Chase butterflies'?.32:0),event==='butterfly')
      score('follow',.52+energy*.52,r.hobby==='Play'&&event!=='flower')
      score('watch',.81,r.personality==='Lazy'&&event==='butterfly')
      score('doze',.68,r.personality==='Lazy'&&event!=='butterfly')
    }
  }
  return [...scores].sort((a,b)=>b[1]-a[1])[0][0]
}

export class Reservations {
  slots=new Map()
  reserve(id,who,until){
    if(this.slots.has(id)||[...this.slots.values()].some(s=>s.who===who))return false
    this.slots.set(id,{who,until})
    return true
  }
  release(who){
    for(const [id,s] of this.slots)if(s.who===who)this.slots.delete(id)
  }
  expire(now){
    for(const [id,s] of this.slots)if(s.until<=now)this.slots.delete(id)
  }
}
