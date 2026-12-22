import {mount} from './stage.mjs'
import {swatch} from './parts.mjs'
const $=id=>document.getElementById(id)
const studies=['Zip','Snap','Cloth','Turn']
const text=[
 ['The zipper','Drag the slider up or down. Stop halfway, then drag beside the zip to rotate.'],
 ['The snap','Tap the round stud. Turn the panel sideways and watch the tab lift off its socket.'],
 ['The fold','Pull the cloth toward you, let go, then try another fabric. Watch how long the fold takes to settle.'],
 ['The lining','Tap the panel to roll the lining into view. Tap again to bring the wool back.']
]
const {s,request,act,motion,cancel}=mount(swatch,(_,w,h)=>({k:Math.min(w/410,h/420),x:w*.5,y:h*.49}),s=>{
  $('reading').value=Math.round(s.zip*100)+'%'
  $('snap').textContent=s.open?'Fasten snap':'Release snap'
  $('turn').textContent=s.inside?'Show shell':'Turn inside out'
})
function set(){
  const i=studies.indexOf(s.study)
  $('title').textContent=text[i][0];$('tip').textContent=text[i][1];$('number').textContent='0'+(i+1)
  $('range').hidden=i!==0;$('snap').hidden=i!==1;$('turn').hidden=i!==3
  $('textiles').hidden=$('tug').hidden=i!==2
  $('note').textContent=s.method==='Authored'?'Guided geometry · no inertia':s.method==='Springs'?'Constrained path · live spring response':'Guided folds · live spring response'
  $('still').src=POSTERS[i];$('still').alt=text[i][0]+' in its rest pose.'
  request()
}
for(const [id,key,arr] of [['studies','study',studies],['methods','method',['Authored','Springs','Hybrid']],['fabrics','fabric',['Wool','Satin','Canvas']]]){
  const sync=()=>Array.from($(id).children).forEach(b=>b.setAttribute('aria-pressed',b.textContent===s[key]))
  for(const name of arr){
    const b=document.createElement('button');b.textContent=name
    b.onclick=()=>{cancel();s[key]=name;if(key==='study')act('reset');else motion.reset(s);sync();set()}
    $(id).appendChild(b)
  }
  sync()
}
let release
$('tug').onclick=()=>{clearTimeout(release);s.grab={u:.53,v:.57,lift:69};request();release=setTimeout(()=>{s.grab=null;request()},490)}
set()
