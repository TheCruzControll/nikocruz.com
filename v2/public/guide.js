'use strict';

// The portrait reacts to the pointer anywhere on the shelf. Tracking does
// not select the portrait or replay its hover greeting.
function portraitGuide({area,portrait,phone,reduce,available}){
 const bubble=document.createElement('div');
 bubble.className='tip';
 bubble.setAttribute('aria-hidden','true');
 document.body.append(bubble);
 const messages=[
   ['Click around to learn more about me.','Tap around to learn more about me.'],
   ['Try the arrow keys to move around.','Swipe to explore the shelf.'],
   ['Open a model and drag it to spin.','Open a model and drag it to spin.'],
   ['Click the cats to see their photos.','Tap the cats to see their photos.']
 ];
 let pointer=null,pressed=false,timer=0,step=-1,deadline=0;
 const quiet=5000;
 const talking=()=>bubble.classList.contains('talking');
 function pause(){
   pointer=null;pressed=false;portrait.tracking=false;
   clearTimeout(timer);timer=0
 }
 function suspend(){
   pause();
   bubble.classList.remove('talking')
 }
 // Hover delays the first offer. Once it's visible, only an action
 // dismisses the tip and starts the countdown to the next one.
 function waitForIdle(){
   if(talking()||document.hidden)return;
   deadline=performance.now()+quiet;
   if(!timer)timer=setTimeout(offer,quiet)
 }
 function activity(){
   if(talking())bubble.classList.remove('talking');
   waitForIdle()
 }
 function offer(){
   const remaining=deadline-performance.now();
   if(remaining>0){timer=setTimeout(offer,remaining);return}
   timer=0;
   if(document.hidden||pressed||!available()||area.scrollTop>1)return;
   pointer=null;portrait.tracking=false;
   position();
 }
 function position(){
   const rect=area.getBoundingClientRect();
   const {x,y,size}=portrait;
   if(!size||y>rect.height||rect.top+y>innerHeight)return;
   const compact=phone.matches||matchMedia('(pointer:coarse)').matches;
   if(!talking())step=(step+1)%messages.length;
   bubble.textContent=messages[step][Number(compact)];
   const left=Math.min(innerWidth-bubble.offsetWidth-12,rect.left+x+size*.218);
   const top=Math.max(document.querySelector('header').getBoundingClientRect().bottom+7,
       rect.top+y-size*.336-bubble.offsetHeight);
   bubble.style.left=Math.round(left)+'px';bubble.style.top=Math.round(top)+'px';
   bubble.classList.add('talking')
 }
 function onPointer(e){
   if(pointer&&pointer.x===e.clientX&&pointer.y===e.clientY)return;
   waitForIdle();
   if(e.pointerType!=='mouse'||phone.matches||reduce.matches||!available()){
     pointer=null;return
   }
   pointer={x:e.clientX,y:e.clientY,dirty:true}
 }
 function aim(){
   portrait.tracking=!!pointer;
   if(!pointer?.dirty)return;
   const b=area.getBoundingClientRect();
   const size=portrait.size;
   const dx=pointer.x-b.left-portrait.x;
   const dy=pointer.y-b.top-portrait.y+area.scrollTop+.20*size;
   // Normalized direction around eye level. The neck eases toward its
   // angular limits even on ultrawide monitors.
   portrait.aimX=dx/Math.hypot(dx,dy*.46,size*.94);
   portrait.aimY=dy/Math.hypot(dy,dx*.50,size*.9);
   pointer.dirty=false
 }
 document.addEventListener('pointermove',onPointer,{passive:true});
 document.documentElement.addEventListener('pointerleave',()=>{pointer=null;pressed=false});
 document.addEventListener('pointerdown',e=>{pressed=true;if(e.pointerType!=='mouse')pointer=null;activity()},{passive:true,capture:true});
 for(const type of ['pointerup','pointercancel']){
   document.addEventListener(type,()=>{pressed=false;activity()},{passive:true,capture:true})
 }
 for(const type of ['wheel','click']){
   document.addEventListener(type,activity,{passive:true,capture:true})
 }
 document.addEventListener('keydown',e=>{
   if(!['Meta','Alt','Shift','Control','CapsLock'].includes(e.key))activity()
 },{capture:true});
 area.addEventListener('scroll',()=>{if(pointer)pointer.dirty=true;activity()},{passive:true});
 function reposition(){
   pointer=null;
   if(talking())requestAnimationFrame(()=>{if(talking())position()});
   else waitForIdle()
 }
 window.addEventListener('resize',reposition);
 window.addEventListener('blur',pause);
 window.addEventListener('focus',reposition);
 document.addEventListener('visibilitychange',()=>document.hidden?pause():reposition());
 reduce.addEventListener('change',reposition);
 waitForIdle();
 return {aim,activity,suspend}
}
