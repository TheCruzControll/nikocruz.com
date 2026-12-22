import {clamp,initial,Motion} from './dynamics.mjs'
import {Batch,gpu,raster,prepareFabric} from './render.mjs'
const el=id=>document.getElementById(id)
export function mount(draw,layout,update){
  let canvas=el('object'),ctx,gl,buffer,image,width,height,ratio,frame=0,last=0,drag,points,cam,live=true,ready=false
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const motion=new Motion(),b=new Batch(),s=initial()
  let synth,bench,inputTime,firstPaint
  function audio(type){
    if(!s.sound||!window.AudioContext)return
    synth??=new AudioContext()
    if(synth.state==='suspended')synth.resume()
    const a=synth.createOscillator(),g=synth.createGain(),t=synth.currentTime
    const hz=type==='zip'?1450:s.open?670:970
    a.type=type==='zip'?'triangle':'sine'
    a.frequency.setValueAtTime(hz,t);a.frequency.exponentialRampToValueAtTime(hz*.33,t+.037)
    g.gain.setValueAtTime(type==='zip'?.025:.1,t);g.gain.exponentialRampToValueAtTime(.0001,t+.065)
    a.connect(g);g.connect(synth.destination);a.start(t);a.stop(t+.07)
  }
  function resize(){
    const box=canvas.getBoundingClientRect()
    width=box.width;height=box.height
    if(!width||!height)return
    ratio=Math.min(devicePixelRatio||1,gl?1.8:1,Math.sqrt((gl?1700000:440000)/(width*height)))
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio)
    if(ctx){buffer=raster(canvas.width,canvas.height);image=ctx.createImageData(canvas.width,canvas.height)}
    request()
  }
  function available(value){
    ready=value
    el('moves').inert=!value||!!s.still
    for(const id of ['angles','hint'])if(el(id))el(id).hidden=!value||!!s.still
    if(!value){
      s.spin=false
      cancelAnimationFrame(frame);frame=0
      el('still').hidden=false
      canvas.style.visibility='hidden'
      el('static').disabled=true;canvas.tabIndex=-1
      el('status').textContent='Showing the reference image while interactive graphics are unavailable.'
    }
  }
  function connect(){
    const flags=new URLSearchParams(location.search)
    if(flags.has('poster')){available(false);return}
    try{gl=flags.has('cpu')?null:gpu(canvas)}catch{gl=null}
    if(!gl){
      // Input and the resize observer already own this element.
      // If a failed shader owns its context, leave the static poster in place.
      try{ctx=canvas.getContext('2d')}catch{ctx=null}
    }
    if(ctx&&s.spin==='intro'){s.spin=false;s.yaw=0}
    available(!!(ctx||gl))
    if(!ready)return
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();available(false)})
    canvas.addEventListener('webglcontextrestored',()=>{try{gl=gpu(canvas);available(!!gl);resize()}catch{available(false)}})
  }
  function request(){
    if(ready&&!frame&&live&&!document.hidden&&!s.still)frame=requestAnimationFrame(paint)
  }
  function paint(now){
    frame=0
    const begin=performance.now()
    if(!ready||!live||document.hidden||s.still||!width||!height)return
    bench?.advance(now)
    if(s.spin&&!bench){
      const delta=Math.min(40,now-(last||now))/1000
      if(s.spin==='intro'){
        if(reduce.matches){s.spin=false;s.yaw=0}
        else {
          s.elapsed+=delta
          const u=clamp((s.elapsed-.45)/6.6)
          const t=u<.1?5*u*u:u>.9?.9-5*(1-u)*(1-u):u-.05
          s.yaw=-Math.PI*2*t/.9
          if(u===1){s.spin=false;s.yaw=0}
        }
      }else s.yaw=(s.yaw-delta*1.02)%(Math.PI*2)
    }
    const active=motion.step(s,last?(now-last)/1000:1/60,reduce.matches);last=now
    cam=layout(s,width,height)
    b.begin(s.yaw,s.pitch,cam.k*ratio,cam.x*ratio,cam.y*ratio)
    const hits=draw(b,s,motion)
    points={}
    for(const [key,p] of Object.entries(hits)){
      const [x,y]=b.project(p)
      points[key]=[x/ratio,y/ratio]
    }
    if(gl)gl.draw(b,bench?.gpu)
    else {image.data.set(buffer(b));ctx.putImageData(image,0,0)}
    canvas.style.visibility='visible'
    el('static').disabled=false;canvas.tabIndex=0
    el('still').hidden=true
    update(s,points,cam)
    firstPaint??=performance.now()
    bench?.sample(now,performance.now()-begin,inputTime?performance.now()-inputTime:null)
    inputTime=0
    if(s.spin||active||s.grab&&!reduce.matches||bench)request()
  }
  function start(){
    // Keep the poster and keyboard controls available during the first paint.
    prepareFabric().then(()=>{if(live){connect();resize()}}).catch(()=>available(false))
    const obs=new ResizeObserver(resize);obs.observe(canvas)
    function cancel(){
      const id=drag?.id
      drag=null;s.grab=null
      if(id!=null&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
      canvas.classList.remove('moving')
      request()
    }
    function say(msg){el('status').textContent=msg}
    function zip(v){
      const n=clamp(v)
      if(Math.floor(n*22)!==Math.floor(s.zip*22))audio('zip')
      s.zip=n;el('zip').value=Math.round(n*1000)
      el('zip').setAttribute('aria-valuetext',Math.round(n*100)+'% closed')
    }
    function act(id,val){
      s.spin=false
      if(id==='reset'){
        cancel();const keep={study:s.study,fabric:s.fabric,method:s.method,sound:s.sound}
        Object.assign(s,initial(),keep,{mode:'Rotate',detail:0,still:false});motion.reset(s);say('View and closures reset')
      }
      if(id==='zip')zip(val)
      if(id==='snap'){s.cuff=1;s.open=!s.open;audio('snap');say(s.open?'Snap released':'Snap fastened')}
      if(id==='other'){s.cuff=-1;s.second=!s.second;audio('snap');say(s.second?'Second cuff released':'Second cuff fastened')}
      if(id==='turn'){s.inside=!s.inside;say(s.inside?'Lining out':'Shell out')}
      if(id==='sound'){s.sound=!s.sound;if(s.sound)audio('snap')}
      if(id==='pull'){s.mode=s.mode==='Pull'?'Rotate':'Pull';say(s.mode+' mode')}
      if(id==='left'||id==='right')s.yaw+=(id==='left'?-1:1)*Math.PI/8
      if(id==='zoom')s.zoom=s.zoom>1?1:1.57
      if(id==='still'){cancel();s.still=!s.still}
      el('still').hidden=ready&&!s.still&&!!firstPaint
      canvas.style.visibility=s.still||!ready?'hidden':'visible'
      el('moves').inert=!ready||!!s.still
      for(const n of ['angles','hint'])if(el(n))el(n).hidden=!ready||!!s.still
      el('moves').style.opacity=s.still?'.35':''
      el('static').setAttribute('aria-label',s.still?'Resume interactive view':'Still view')
      el('static').querySelector('.label')?.replaceChildren(s.still?'Resume':'Still')
      if(id==='still')say(s.still?'Still view. Select Resume to return to the model.':'Interactive view')
      el('static').setAttribute('aria-pressed',!!s.still)
      el('sound').setAttribute('aria-pressed',!!s.sound)
      if(id!=='zip')zip(s.zip)
      request()
    }
    function local(e){const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
    function hit(x,y){
      if(s.mode==='Pull')return 'grab'
      if(points)for(const [k,[a,b]] of Object.entries(points)){
        const back=s.study==='Jacket'&&(k==='snap'||k==='other')
        if((back?-1:1)*Math.cos(s.yaw)<.18)continue
        if(Math.hypot(a-x,b-y)<Math.max(25,cam.k*16))return k
      }
      return s.mode==='Pull'||s.study==='Cloth'?'grab':s.study==='Turn'?'turn':'rotate'
    }
    function grab(x,y,dx,dy){
      if(s.study==='Jacket'){
        const point=drag.point,scale=drag.k
        const distance=Math.hypot(dx,dy)/scale
        const d=34*Math.tanh(distance/34)/Math.max(distance,.001)
        s.grab={point,vector:b.localVector(dx/scale*d,dy/scale*d,6+Math.min(21,distance*.55))}
        return
      }
      const u=clamp(.5+(x-cam.x)/cam.k/(s.study==='Cloth'?324:493),.1,.9)
      const v=clamp(.5+(y-cam.y)/cam.k/(s.study==='Cloth'?338:439),.1,.9)
      s.grab={u:Math.cos(s.yaw)>0?u:1-u,v,lift:clamp(12+Math.hypot(dx,dy)/cam.k*.75,12,72)}
    }
    canvas.addEventListener('pointerdown',e=>{
      if(drag||e.button!==0||!cam)return
      s.spin=false
      canvas.focus({preventScroll:true})
      const [x,y]=local(e)
      drag={x,y,id:e.pointerId,kind:hit(x,y),yaw:s.yaw,pitch:s.pitch,zip:s.zip,k:cam.k}
      if(drag.kind==='grab'&&s.study==='Jacket'){
        drag.point=b.pick(x*ratio,y*ratio)
        if(!drag.point){drag=null;return}
      }
      canvas.setPointerCapture(e.pointerId);canvas.classList.add('moving')
      if(drag.kind==='grab')grab(x,y,0,0)
      request()
    })
    canvas.addEventListener('pointermove',e=>{
      const [x,y]=local(e)
      if(!drag){canvas.style.cursor=({zip:'ns-resize',snap:'pointer',other:'pointer',turn:'pointer'})[hit(x,y)]||'grab';return}
      if(drag.id!==e.pointerId)return
      inputTime=e.timeStamp
      const dx=x-drag.x,dy=y-drag.y
      if(drag.kind==='zip'){
        const travel=dy/(drag.k*Math.cos(s.pitch))
        if(s.study==='Jacket'){
          const dist=Math.min(.81,drag.zip)*302+Math.max(0,drag.zip-.81)*560-travel
          zip(dist<=244.62?dist/302:.81+(dist-244.62)/560)
        }else zip(drag.zip-travel/338)
      }
      if(drag.kind==='rotate'){
        s.yaw=drag.yaw+dx*4.25/Math.min(690,width);s.pitch=clamp(drag.pitch-dy*.004,-.64,.54)
      }
      if(drag.kind==='grab')grab(drag.x+dx*.26,drag.y+dy*.26,dx,dy)
      request()
    })
    canvas.addEventListener('pointerup',e=>{
      if(drag?.id!==e.pointerId)return
      const [x,y]=local(e),{kind}=drag
      if(kind==='turn'||(kind==='snap'||kind==='other')&&Math.hypot(x-drag.x,y-drag.y)<16)act(kind)
      if(kind==='zip')say(Math.round(s.zip*100)+'% closed')
      cancel()
    })
    for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{if(e.pointerId===drag?.id)cancel()})
    canvas.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey)return
      const a={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'zip',ArrowDown:'zip',r:'reset',z:'zoom',s:'snap',d:'other',i:'turn'}[e.key]
      if(e.key==='Escape'){cancel();return}
      if(e.key===' '&&(s.study==='Cloth'||s.mode==='Pull')){e.preventDefault();if(s.study==='Jacket'){
        const point=b.pick((cam.x+cam.k*60)*ratio,cam.y*ratio)||b.pick(width*ratio*.5,height*ratio*.5)
        if(point)s.grab={point,vector:b.localVector(4,-16,24)}
      }else s.grab={u:.55,v:.57,lift:68}
      request();return}
      if(!a||a==='other'&&!el(a)||el(a)?.hidden||el(a)?.closest('[hidden]'))return
      e.preventDefault();act(a,s.zip+(e.key==='ArrowUp'?.05:-.05))
      if(a==='zip')say(Math.round(100*s.zip)+'% closed')
    })
    canvas.addEventListener('keyup',e=>{if(e.key===' ')cancel()})
    canvas.addEventListener('blur',cancel)
    document.addEventListener('visibilitychange',()=>{if(document.hidden){s.spin=false;cancel()}else{last=0;request()}})
    document.querySelectorAll('[data-do]').forEach(btn=>btn.addEventListener('click',()=>act(btn.dataset.do)))
    el('zip').oninput=e=>act('zip',+e.target.value/1000)
    el('help').onclick=()=>el('guide').showModal()
    window.addEventListener('pagehide',e=>{
      live=false;cancelAnimationFrame(frame);frame=0;cancel()
      if(!e.persisted){obs.disconnect();gl?.dispose();synth?.close()}
    })
    window.addEventListener('pageshow',()=>{live=true;request()})
    Object.assign(s,{mode:'Rotate',sound:false,still:false});zip(s.zip)
    function measure(report){
      if(!ready||bench||s.still||reduce.matches)return report('Use interactive view with motion enabled to time the animated sequence.')
      s.spin=false
      const times=[],cpu=[],gpu=[],latency=[]
      const base={...s},heap=()=>performance.memory?.usedJSHeapSize
      const before=heap()
      let t0,t1
      const fmt=(a,p)=>a.length?a.sort((x,y)=>x-y)[Math.floor(a.length*p)].toFixed(2):'n/a'
      bench={gpu,advance(now){
        t0??=now
        const t=(now-t0)/1000
        s.yaw=.59*Math.sin(2*t);s.zip=.5+.45*Math.sin(t*4)
        s.open=Math.floor(t)%2===1;s.inside=t>2&&t<4
        if(t1!=null&&t>1)times.push(now-t1)
        t1=now
      },sample(now,d,l){
        if(now-t0>1000)cpu.push(d)
        if(l!=null)latency.push(l)
        if(now-t0<7000)return
        const info={path:gl?'WebGL':'CPU',css:[width,height],pixels:[canvas.width,canvas.height],frames:times.length,
          hz:(1000*times.length/times.reduce((a,b)=>a+b,0)).toFixed(1),
          frameMs:[fmt(times,.5),fmt(times,.95)],submitMs:[fmt(cpu,.5),fmt(cpu,.95)],gpuMs:[fmt(gpu,.5),fmt(gpu,.95)],
          dragToSubmitMs:[fmt(latency,.5),fmt(latency,.95)],inputSamples:latency.length,heapBytes:[before,heap()],
          firstSubmitMs:firstPaint?.toFixed(1),loadMs:performance.getEntriesByType('navigation')[0]?.loadEventEnd?.toFixed(1)}
        bench=null;Object.assign(s,base);motion.reset(s);act('zip',s.zip);report(JSON.stringify(info));request()
      }}
      request()
    }
    if(location.search.includes('profile')){
      const out=document.createElement('output'),go=document.createElement('button')
      go.textContent='Measure 7 seconds'
      out.style.cssText='display:block;overflow-wrap:anywhere;padding:12px'
      go.onclick=()=>{go.disabled=true;out.textContent='Measuring…';measure(t=>{go.disabled=false;out.textContent=t})}
      document.body.prepend(go,out)
    }
    return {s,request,act,motion,cancel}
  }
  return start()
}
