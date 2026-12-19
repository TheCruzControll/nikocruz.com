'use strict';

// The portrait reacts to the pointer anywhere on the shelf. Tracking does
// not select the portrait or replay its hover greeting.
function portraitGuide({area,portrait,phone,reduce,available,modelsReady}){
 const bubble=document.createElement('div');
 bubble.className='tip';
 bubble.setAttribute('aria-hidden','true');
 document.body.append(bubble);
 // All discoveries belong to this shelf visit. A swipe and a keypress teach
 // different controls, but their hint takes up just one of the three offers.
 const visited=new Set(),learned=new Set(),offered=new Set();
 const messages={
   open:['Click around to learn more about me.','Tap around to learn more about me.'],
   move:['Try the arrow keys to move around.','Swipe to explore the shelf.'],
   spin:['Drag any open model to spin it.'],
   cats:['Boh Boh and Yuzu have a photo album.']
 };
 function nextTip(touch){
   const cats=!visited.has('loCats')&&!offered.has('cats');
   if(!visited.size&&!offered.has('open'))return 'open';
   if(visited.size>=2&&cats)return 'cats';
   if(visited.size&&modelsReady()&&!learned.has('spin')&&!offered.has('spin'))return 'spin';
   if(!learned.has(touch?'swipe':'keys')&&!offered.has('move'))return 'move';
   if(cats)return 'cats'
 }
 const pressed=new Set();
 let pointer=null,lastTouch,blurred=false,timer=0,deadline=0;
 let returning=null,glanceUntil=0;
 const quiet=5000;
 let idleAt=performance.now()+quiet,nextYawn=0,catPhase=0;
 const talking=()=>bubble.classList.contains('talking');
 function interrupt(){
   returning=null;
   idleAt=performance.now()+quiet;
   if(glanceUntil)portrait.glance=glanceUntil=0
 }
 function suspend(){
   pointer=null;portrait.tracking=false;interrupt();
   clearTimeout(timer);timer=0;
   bubble.classList.remove('talking')
 }
 function opened(key){
   visited.add(key);suspend()
 }
 function learn(action){learned.add(action)}
 // Hover delays the first offer. Once it's visible, only an action
 // dismisses the tip and starts the countdown to the next one.
 function waitForIdle(){
   if(talking()||offered.size>=3||pressed.size||document.hidden||blurred||!available())return;
   deadline=performance.now()+quiet;
   if(!timer)timer=setTimeout(offer,quiet)
 }
 function activity(){
   interrupt();
   if(talking())bubble.classList.remove('talking');
   waitForIdle()
 }
 function offer(){
   const remaining=deadline-performance.now();
   if(remaining>0){timer=setTimeout(offer,remaining);return}
   timer=0;
   if(document.hidden||blurred||pressed.size||!available()||area.scrollTop>1)return;
   position()
 }
 function position(){
   const rect=area.getBoundingClientRect();
   const {x,y,size}=portrait;
   if(!size||y>rect.height||rect.top+y>innerHeight||rect.top+y<0){
     bubble.classList.remove('talking');return
   }
   if(!talking()){
     const touch=lastTouch??matchMedia('(pointer:coarse)').matches;
     const tip=nextTip(touch);
     if(!tip)return;
     offered.add(tip);
     pointer=null;portrait.tracking=false;
     bubble.textContent=messages[tip][Number(touch)]??messages[tip][0]
   }
   const left=Math.min(innerWidth-bubble.offsetWidth-12,rect.left+x+size*.218);
   const top=Math.max(document.querySelector('header').getBoundingClientRect().bottom+7,
       rect.top+y-size*.336-bubble.offsetHeight);
   bubble.style.left=Math.round(left)+'px';bubble.style.top=Math.round(top)+'px';
   bubble.classList.add('talking')
 }
 function onPointer(e){
   lastTouch=e.pointerType==='touch';
   // A mouse button can be released outside the window.
   if(e.pointerType==='mouse'&&e.buttons===0)pressed.delete(e.pointerId);
   if(e.pointerType==='mouse'&&pointer&&pointer.x===e.clientX&&pointer.y===e.clientY)return;
   interrupt();waitForIdle();
   if(e.pointerType!=='mouse'||phone.matches||reduce.matches||document.hidden||blurred||!available()){
     pointer=null;return
   }
   pointer={x:e.clientX,y:e.clientY,dirty:true}
 }
 // Any input during the dialog's fade vetoes the glance. Only take a bearing
 // once the shelf is visible again, in its own layout coordinates.
 function beginReturn(target){
   returning=target!==portrait&&!pressed.size&&!blurred&&!document.hidden&&!reduce.matches?target:null
 }
 function returned(){
   const target=returning;
   activity();
   if(!target||!bothVisible(target))return;
   point(target.x-portrait.x,target.y-portrait.y+.20*portrait.size,.73,.56);
   glanceUntil=performance.now()+600
 }
 function bothVisible(target){
   if(!modelsReady()||!available()||document.hidden||blurred||reduce.matches)return false;
   const rect=area.getBoundingClientRect(),scroll=area.scrollTop;
   const visible=o=>o.size&&o.y>scroll&&o.y<scroll+rect.height&&
     rect.top+o.y-scroll>0&&rect.top+o.y-scroll<innerHeight&&
     rect.left+o.x>0&&rect.left+o.x<innerWidth;
   return visible(portrait)&&visible(target)
 }
 // The 16 s cat rig and its film both finish the stretch at 7.84 s.
 // Only react on that crossing. Yuzu's existing blink at 9.57 s lands
 // about 1.37 s later at shelf speed, just before the gaze eases away.
 function afterYawn(cats,now,time){
   const previous=catPhase;
   catPhase=time%16;
   if(previous<5.49||previous>=7.84||catPhase<7.84||catPhase>8.1)return;
   if(now<idleAt||now<nextYawn||pointer||pressed.size||returning||glanceUntil||portrait.watch)return;
   if(portrait.force||cats.force||now<portrait.held||now<cats.held||!bothVisible(cats))return;
   point(cats.x-portrait.x,cats.y-portrait.y+.20*portrait.size);
   glanceUntil=now+1850;
   nextYawn=now+35000
 }
 function point(dx,dy,horizontal=1,vertical=1){
   // Normalized direction around eye level. The neck eases toward its
   // angular limits even on ultrawide monitors.
   const size=portrait.size;
   portrait.aimX=horizontal*dx/Math.hypot(dx,dy*.46,size*.94);
   portrait.aimY=vertical*dy/Math.hypot(dy,dx*.50,size*.9)
 }
 function aim(now=performance.now()){
   if(glanceUntil){
     if(now>=glanceUntil||!available()||document.hidden||reduce.matches)interrupt();
     // Hold the bearing but ease the attention back to the moving idle pose.
     else portrait.glance=Math.min(1,(glanceUntil-now)/280)
   }
   portrait.tracking=!!pointer;
   if(!pointer?.dirty)return;
   const b=area.getBoundingClientRect();
   point(pointer.x-b.left-portrait.x,pointer.y-b.top-portrait.y+area.scrollTop+.20*portrait.size);
   pointer.dirty=false
 }
 document.addEventListener('pointermove',onPointer,{passive:true});
 document.documentElement.addEventListener('pointerleave',()=>{pointer=null;interrupt()});
 document.addEventListener('pointerdown',e=>{
   pressed.add(e.pointerId);lastTouch=e.pointerType==='touch';
   if(e.pointerType!=='mouse')pointer=null;
   activity()
 },{passive:true,capture:true});
 for(const type of ['pointerup','pointercancel']){
   document.addEventListener(type,e=>{pressed.delete(e.pointerId);activity()},{passive:true,capture:true})
 }
 for(const type of ['wheel','click']){
   document.addEventListener(type,activity,{passive:true,capture:true})
 }
 document.addEventListener('keydown',e=>{
   if(['Meta','Alt','Shift','Control','CapsLock'].includes(e.key))interrupt();
   else activity()
 },{capture:true});
 area.addEventListener('scroll',()=>{if(pointer)pointer.dirty=true;activity()},{passive:true});
 document.addEventListener('scroll',interrupt,{passive:true});
 function reposition(){
   pointer=null;interrupt();
   if(talking())requestAnimationFrame(()=>{if(talking())position()});
   else waitForIdle()
 }
 window.addEventListener('resize',reposition);
 window.addEventListener('blur',()=>{blurred=true;pressed.clear();suspend()});
 window.addEventListener('focus',()=>{blurred=false;reposition()});
 function resetMotion(){
   // A stopped frame loop cannot ease back to rest. Discard the old pose
   // only at these boundaries so ordinary pointer exits still ease out.
   portrait.tracking=false;
   portrait.watch=portrait.aimX=portrait.aimY=portrait.lookX=portrait.lookY=0;
   portrait.tx=portrait.ty=0;
   if(document.hidden){pressed.clear();suspend()}
   else reposition()
 }
 document.addEventListener('visibilitychange',resetMotion);
 reduce.addEventListener('change',resetMotion);
 waitForIdle();
 return {aim,activity,suspend,opened,learn,beginReturn,returned,afterYawn}
}
