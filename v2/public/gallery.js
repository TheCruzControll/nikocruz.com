'use strict';
// One shared photo viewer for Boh Boh and Yuzu. No image requests until opened.
const gallery=(()=>{
 const photos=[
  "Boh Boh sitting behind Yuzu on a blue blanket.",
  "Yuzu sitting tall in the sunlight with a white chest and front paws.",
  "Boh Boh in front of two monitors, looking into the camera with blue eyes.",
  "Boh Boh and Yuzu wearing pink and orange collars on the cat tree.",
  "Yuzu peeking out from a blanket in a blue vest.",
  "Boh Boh curled up on a mesh desk chair.",
  "Boh Boh reaching down to tap Yuzu on the back.",
  "Yuzu holding up a paw while grooming on the couch.",
  "Yuzu and Boh Boh sharing the top of their cat tree, with one white paw reaching toward the camera.",
  "Boh Boh tucked into a loaf on a bath mat.",
  "A close-up of Yuzu looking up with wide eyes.",
  "Both cats watching the room from a perch beside the curtains.",
  "Yuzu sitting on a laptop keyboard and looking over one shoulder.",
  "Boh Boh and Yuzu resting cheek to cheek in the blankets."
];
 const modal=document.getElementById('photos');
 const stage=modal.querySelector('.photo-stage');
 const close=modal.querySelector('.photo-close');
 const count=modal.querySelector('.photo-count');
 const strip=modal.querySelector('.photo-strip');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const wrap=i=>(i+photos.length)%photos.length;
 const file=(i,thumb=false)=>'photos/'+(thumb?'thumb/':'')+String(i+1).padStart(2,'0')+'.webp';
 let index=0,trigger,drag,closing=null;
 let frame,thumbs=[];
 function image(i){
   const el=new Image();
   el.src=file(i);el.alt=photos[i];el.draggable=false;
   return el
 }
 function center(instant){
   const selected=thumbs[index];
   strip.scrollTo({left:selected.offsetLeft-(strip.clientWidth-selected.offsetWidth)/2,
     behavior:instant||reduce.matches?'instant':'smooth'})
 }
 function show(i,direction=0){
   if(closing)return;
   drag=null;
   index=wrap(i);
   const previous=frame;
   const offset=previous?.style.transform ? Math.abs(parseFloat(previous.style.transform.slice(11))) : 0;
   frame=image(index);
   frame.className='photo';
   stage.replaceChildren(frame);
   if(direction&&!reduce.matches){
     // Continue from the swipe position. Rapid taps replace the prior transition.
     const distance=Math.sign(direction)*Math.min(130,stage.clientWidth*.34);
     const from=distance*Math.max(.35,1-offset/stage.clientWidth);
     frame.animate([{opacity:.25,transform:'translateX('+from+'px)'},{opacity:1,transform:'none'}],
        {duration:260,easing:'cubic-bezier(.15,.8,.25,1)'})
   }
   for(const [j,button] of thumbs.entries()){
     button.setAttribute('aria-current',String(j===index));
     button.tabIndex=j===index?0:-1
   }
   count.textContent=(index+1)+' / '+photos.length;
   center(!direction);
   // Keep the next and previous frames ready, including at the loop boundary.
   for(const j of [wrap(index+1),wrap(index-1)]){
     const next=new Image();next.fetchPriority='low';next.src=file(j)
   }
 }
 function move(step){
   const thumbFocus=strip.contains(document.activeElement);
   show(index+step,step);
   if(thumbFocus)thumbs[index].focus({preventScroll:true})
 }
 function build(){
   thumbs=photos.map((alt,i)=>{
     const btn=document.createElement('button'),img=new Image();
     btn.setAttribute('aria-label','Photo '+(i+1)+'. '+alt);
     img.src=file(i,true);img.alt='';img.draggable=false;
     btn.addEventListener('click',()=>{if(index!==i)show(i,Math.sign(i-index))});
     btn.append(img);strip.append(btn);
     return btn
   })
 }
 function open(link){
   trigger=link;
   if(!thumbs.length)build();
   modal.showModal();show(0);close.focus({preventScroll:true})
 }
 function dismiss(immediate=false){
   if(closing){if(immediate===true)closing();return}
   if(!modal.open)return;
   const finish=()=>{
     if(closing!==finish)return;
     modal.close();modal.classList.remove('leaving');stage.replaceChildren();
     closing=null;frame=null;drag=null;
     trigger?.focus({preventScroll:true})
   };
   closing=finish;
   if(immediate===true||reduce.matches){finish();return}
   modal.classList.add('leaving');
   const transition=modal.getAnimations().find(a=>a.animationName==='gallery-out');
   if(transition)transition.finished.then(finish,finish);else finish()
 }
 function linkText(target,body,text,beforeOpen){
   const link=document.createElement('a');
   link.href='#photos';link.className='photo-link';link.textContent=text;
   link.setAttribute('aria-haspopup','dialog');link.setAttribute('aria-controls','photos');
   link.addEventListener('click',e=>{e.preventDefault();beforeOpen?.();open(link)});
   const [before,after]=body.split(text);
   target.replaceChildren(before,link,after)
 }
 modal.querySelector('.photo-prev').onclick=()=>move(-1);
 modal.querySelector('.photo-next').onclick=()=>move(1);
 close.onclick=dismiss;
 modal.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
 modal.addEventListener('click',e=>{if(e.target===modal)dismiss()});
 modal.addEventListener('keydown',e=>{
   if(e.altKey||e.ctrlKey||e.metaKey)return;
   const key=e.key.toLowerCase();
   if(!['arrowleft','arrowright','home','end','a','d','escape'].includes(key))return;
   e.preventDefault();e.stopPropagation();
   if(key==='escape')dismiss();
   else if(key==='home'||key==='end')move(key==='home'?-index:photos.length-1-index);
   else move(key==='arrowleft'||key==='a'?-1:1)
 });
 stage.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button!==0||closing)return;
   drag={id:e.pointerId,x:e.clientX,y:e.clientY};
   stage.setPointerCapture(e.pointerId);
   frame.getAnimations().forEach(a=>a.cancel())
 });
 stage.addEventListener('pointermove',e=>{
   if(drag?.id!==e.pointerId||reduce.matches)return;
   frame.style.transform='translateX('+((e.clientX-drag.x)*.65)+'px)'
 });
 stage.addEventListener('pointerup',e=>{
   if(drag?.id!==e.pointerId)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(Math.abs(dx)>Math.min(48,stage.clientWidth*.11)&&Math.abs(dx)>Math.abs(dy)){
     move(dx<0?1:-1)
   }
 });
 stage.addEventListener('lostpointercapture',e=>{
   if(drag?.id!==e.pointerId)return;
   if(!reduce.matches)frame.animate([{transform:frame.style.transform||'none'},{transform:'none'}],{duration:180,easing:'ease-out'});
   frame.style.transform='';drag=null
 });
 window.addEventListener('resize',()=>{if(modal.open)center(true)});
 return {linkText,dismiss:()=>dismiss(true),get visible(){return modal.open}}
})();
