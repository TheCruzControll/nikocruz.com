import { recordPlayer } from './instruments.mjs'
import { onPause, paused, covered } from '../motion'

// Reserve space for the record and its optional sound control.
export function fieldTools(scene,control,place,queue){
  const player=recordPlayer()
  scene.add(player.root)
  let playing=false, muted=true, next=0, note=0, sound
  let automatic=0, visitorChose=false
  const musicButton=control('music','Play the record',()=>request('music'))
  const soundButton=control('sound','Turn on record sound',async()=>{
    if(muted){
      if(!window.AudioContext)return
      sound??=new AudioContext()
      await sound.resume()
      if(!playing)return
      next=sound.currentTime
      visitorChose=true
      automatic=0
    }
    muted=!muted
    show()
  })
  soundButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z"/><path class="on" d="M15 8q4 4 0 8M18 5q7 7 0 14"/><path class="off" d="m16 10 5 5m0-5-5 5"/></svg>'
  let act=()=>{}
  function set(button,on,label){
    button.setAttribute('aria-pressed',String(on))
    button.setAttribute('aria-label',label)
    button.title=label
  }
  function show(){
    const visible=player.root.visible
    musicButton.hidden=!visible
    soundButton.hidden=!visible||!playing||!window.AudioContext
    set(musicButton,playing,playing?'Stop the record':'Play the record')
    set(soundButton,!muted,muted?'Turn on record sound':'Mute the record')
    player.draw(playing,0,paused)
    queue()
  }
  function record(on,who,seconds=0){
    playing=on
    automatic=seconds
    if(!on)muted=true
    act('music',on,player.root.position,who,!!seconds)
    show()
  }
  function canPlay(){
    return player.root.visible&&!visitorChose&&!playing&&!paused
  }
  function putOnRecord(){
    if(!canPlay())return false
    record(true,null,11.16)
    return true
  }
  function request(event,who){
    if(!player.root.visible)return false
    if(event==='music'){
      visitorChose=true
      record(!playing,who)
      return true
    }
    return false
  }
  function noteAtBeat(){
    if(muted||!sound||!playing||covered||document.hidden||sound.currentTime<next)return
    const now=sound.currentTime
    const osc=sound.createOscillator(),gain=sound.createGain()
    const pitch=[0,7,12,11,7,4,7,2,-3,4,9,12,7,2,4,7][note++%16]
    osc.frequency.value=220*2**(pitch/12)
    gain.gain.setValueAtTime(0,now)
    gain.gain.linearRampToValueAtTime(.055,now+.012)
    gain.gain.exponentialRampToValueAtTime(.0001,now+.49)
    osc.connect(gain).connect(sound.destination)
    osc.start(now)
    osc.stop(now+.5)
    next=Math.max(next,now-.04)+.62
  }
  function step(dt){
    if(!player.root.visible)return
    if(automatic>0){
      automatic=Math.max(0,automatic-dt)
      if(!automatic)record(false)
    }
    player.draw(playing,dt,paused)
    noteAtBeat()
  }
  function layout(d,unit,visible,boxes){
    player.root.visible=visible
    if(!visible){
      playing=false
      automatic=0
      muted=true
      show()
      return
    }
    const scale=d.scale
    const size=Math.max(unit,32/scale)
    const span=Math.max(46,1.03*size*scale)
    function position(item,button,u0,v0,angle){
      let best=Infinity, x=0,y=0
      // Search the lower slope around the preferred spot. Penalize
      // occlusion of any existing control before distance or elevation.
      for(let i=-16;i<=16;i++)for(let j=-10;j<=10;j++){
        const u=u0+.025*i, v=v0+.047*j
        const px=u*d.width,py=d.height*(1-d.sky(u)*(1-v))-size*.32*scale
        if(u<.04||u>.96||v<.26||v>.91||px<span/2+2||px>d.width-span/2-2||py>d.height-span/2-3)continue
        let cost=i*i+j*j
        for(const b of boxes){
          const dx=(b.width+span)/2-Math.abs(px-b.x)
          const dy=(b.height+span)/2-Math.abs(py-b.y-b.height/2)
          if(dx>-6&&dy>-6)cost+=(dx>0&&dy>0?5000:12)+Math.min(dx,dy)
        }
        if(cost<best){best=cost;x=px;y=py}
      }
      boxes.push({x,y:y-span/2,width:span,height:span})
      const anchor={x:x/scale-d.w/2,y:d.h-y/scale}
      item.root.position.set(anchor.x,anchor.y-.32*size,-.62)
      item.root.scale.set(size,size,size*.38)
      item.root.rotation.y=angle
      place(button,anchor,d,span/scale,span/scale)
      return anchor
    }
    const record=position(player,musicButton,d.tall?.135:.39,d.tall?.826:.705,.062)
    // In portrait the open spot for a listener is on the right. Put
    // the sound control above the case, away from their hand and face.
    const gap=(span/2+24)/scale
    place(soundButton,d.tall?{x:record.x,y:record.y+gap}:
      {x:record.x+(record.x>-d.w/2+gap*1.5?-gap:gap),y:record.y},d,0,0)
    show()
  }
  onPause(show)
  return {layout,step,request,canPlay,putOnRecord,anchors:[player.root.position],connect:fn=>{act=fn},
    inspect:()=>({music:playing,sound:playing&&!muted})}
}
