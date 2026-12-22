import {mount} from './stage.mjs'
import {noro} from './noro.mjs'
const $=id=>document.getElementById(id)
const nav=Array.from(document.querySelectorAll('nav button'))
const focusNames=['Zipper','Cuff','Pocket','Lining']
const details=['A silver pull joins the two fronts. Drag it down from the collar and watch the edges separate.','A small press stud holds the barrel cuff in place. Tap the stud to release the tab.','Turn the jacket around. The patch pocket sits just above the back hem.','A pale satin lining frames the interior welt. Its shade is an estimate.']
let view=3,index=0
function layout(s,w,h){
  let k=Math.min(w/530,h/520)*s.zoom,x=w*.5,y=h*.49
  if(view===3)k=Math.min(w/472,h/498)*s.zoom
  if(view===1){
    k=Math.min(w,h)/[186,139,231,271][index]*s.zoom
    const a=[[0,152-302*Math.min(.81,s.zip)-560*Math.max(0,s.zip-.81)],[(s.cuff??1)*212,193],[-66,46],[-39,-56]][index]
    if(index===0)k=Math.min(k,h/270*s.zoom)
    const depth=[47,-22,-49,60][index]
    a[0]=a[0]*Math.cos(s.yaw)+depth*Math.sin(s.yaw)
    x-=k*a[0];y-=k*a[1]
  }
  return {x,y,k}
}
function update(s){
  const spin=$('spin')
  if(spin.getAttribute('aria-pressed')!==String(!!s.spin)){
    spin.setAttribute('aria-pressed',!!s.spin)
    spin.textContent=s.spin?'Pause':'Spin'
  }
  const angle=((Math.round(180*s.yaw/Math.PI)%360+360)%360)+'°'
  if($('angle').textContent!==angle)$('angle').textContent=angle
  const reading=Math.round(s.zip*100)+'%'
  if($('reading').value!==reading)$('reading').value=reading
  const setText=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t}
  setText('zoom',s.zoom===1?'+':'−')
  for(const [id,pressed] of [['snap',s.open],['other',s.second],['turn',s.inside],['pull',s.mode==='Pull']]){
    if($(id).getAttribute('aria-pressed')!==String(pressed))$(id).setAttribute('aria-pressed',pressed)
  }
  const msg=s.mode==='Pull'?'Drag the cloth and let go':view===1?['Pull the slider or use the range',((s.cuff===-1?s.second:s.open)?'Tap the stud to refasten':'Tap the stud to open the cuff'),'Drag to follow the back seam','Inside out · guided lining study'][index]:'Drag to rotate · Pull the zip · Cuffs on back'
  setText('hint',msg)
}
const {s,request,act,motion,cancel}=mount(noro,layout,update)
s.study='Jacket';s.yaw=0;s.pitch=-.035;s.zip=.81;s.hang=1;s.cuff=1
motion.reset(s);act('zip',s.zip)
function pick(v,i){
  cancel();if(s.still)act('still')
  view=v;index=i;document.body.dataset.view=v
  nav.forEach(b=>b.setAttribute('aria-current',v===+b.dataset.page))
  s.hang=v===3?1:0
  s.spin=false
  $('spin').hidden=v!==3
  $('film').hidden=v!==2;$('focus').hidden=v!==1
  $('swatches').hidden=v!==0&&v!==3
  $('title').innerHTML=v===1?focusNames[i]:'Noro <br>Jacket'
  $('by').textContent=v===1?'Noro Jacket':'Kiko Kostadinov'
  $('desc').textContent=v===1?details[i]:'A high collar, a pair of low welts and a pocket tucked around the back.'
  $('desc').hidden=v===2||v===3
  $('kicker').textContent=['01   /   Outerwear','Detail   /   0'+(i+1),'Plate   /   0'+(i+1),'01   /   Outerwear'][v]
  s.mode='Rotate';s.yaw=v===1?[0,Math.PI,Math.PI,0][i]:v===2?[0,Math.PI,-.18,.32][i]:0
  s.pitch=v===3?-.035:0;s.zoom=1
  if(v===1){s.inside=i===3;if(!i)act('zip',.54);if(i===3)act('zip',.48)}
  if(v===2){s.inside=i===2;s.open=i===3;s.second=false;act('zip',i===3?.1:.81)}
  if(v===1||v===2)Array.from($(v===1?'focus':'film').children).forEach((b,j)=>b.setAttribute('aria-pressed',i===j))
  motion.reset(s);request()
}
nav.forEach(b=>b.onclick=()=>pick(+b.dataset.page,0))
$('spin').onclick=()=>{s.spin=!s.spin;request()}
for(const [id,v,names] of [['focus',1,focusNames],['film',2,['Front','Back','Lining','Open']]]){
  names.forEach((n,i)=>{
    const b=document.createElement('button')
    if(v===2){const img=new Image();img.src=POSTERS[i+1];img.alt='';b.append(img)}
    b.append(n);b.onclick=()=>pick(v,i);$(id).append(b)
  })
}
$('info').onclick=()=>$('spec').showModal()
$('reset').addEventListener('click',()=>{s.study='Jacket';act('zip',.81);pick(3,0)})
$('object').addEventListener('keydown',e=>{if(e.key==='r')$('reset').click()})
pick(3,0)
if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&!location.search.includes('profile')&&!location.search.includes('still')){
  s.spin='intro';s.elapsed=0
}
if(location.protocol==='https:')$('toLab').href='./lab'
