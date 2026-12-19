import {seedValue} from './interests.mjs'

// A trip belongs to the resident's interruptible response. Resetting the
// response releases the prop and drops the callback, even halfway there.
export function meadowActivity(people,focus,tools,free,ball,canReturn,kick){
  let clock=0,nextBall=1.65,nextSong=8.85,nextDecision=0,round=0
  function defer(time){
    nextDecision=Math.max(nextDecision,time+4.8)
  }
  function cancel(task){
    for(const a of people.values())if(a.response?.task===task)focus.reset(a)
  }
  // A partner who just watched the last pass can go after it. Finish
  // with a single tap, so a visitor's rally cannot restart itself.
  function retrieve(a,unit){
    if(!free(a)||a.traits.hobby!=='Fitness'||a.fatigue>=.62||clock<(a.restAfterDrop??0))return
    if(focus.approachProp(a,'ball',ball.position,unit,player=>kick(player,0))){
      nextBall=Math.max(nextBall,clock+13.6)
    }
  }
  function begin(task,target,unit,arrive){
    const ranked=[]
    for(const a of people.values()){
      if(a.response?.task===task)return false
      if(!free(a)||a.perch||a.placed||a.response||a.encounter||clock<(a.restAfterDrop??0))continue
      // Finish the last gesture before volunteering for another prop.
      // A nearby butterfly may catch their eye during this pause.
      if(clock<(a.quietUntil??0))continue
      const r=a.traits
      const p=a.base.position
      const gap=Math.hypot(p.x-target.x,p.y-target.y)/a.size
      if(gap>5.75)continue
      const play=task==='ball'
      if(play&&!canReturn(a))continue
      const affinity=play?(r.hobby==='Play'?2.7:1.5):
        (r.hobby==='Music'?4.2:r.personality==='Smug'?3.5:r.hobby==='Education'?.68:.23)
      const rank=affinity-gap*.46-a.fatigue+seedValue(137*round+a.index)*.26
      ranked.push({a,rank})
    }
    ranked.sort((a,b)=>b.rank-a.rank)
    for(const {a} of ranked){
      if(focus.approachProp(a,task,target,unit,arrive))return true
    }
    return false
  }
  function step(time,unit,busy){
    clock=time
    if(time<nextDecision)return
    nextDecision=time+.56
    for(const a of people.values()){
      if(a.play){
        a.restAfterDrop=time+3.6
        return
      }
    }
    if(time>=nextBall&&!busy){
      if(begin('ball',ball.position,unit,kick)){
        nextBall=time+13.6+seedValue(47+round++)*6.1
        return
      }
    }
    if(time>=nextSong&&tools.canPlay()){
      const player=tools.anchors[0]
      if(begin('music',player,unit,a=>focus.cueRecord(a,player,tools.putOnRecord))){
        nextSong=time+24.8+seedValue(88+round++)*6.2
      }
    }
  }
  return {step,cancel,defer,retrieve}
}
