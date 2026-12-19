'use strict';
// Shared viewer for the approved albums in items.js. No image requests until opened.
const gallery=(()=>{
 const modal=document.getElementById('photos');
 const title=modal.querySelector('#album-title');
 const caption=modal.querySelector('#photo-caption');
 const stage=modal.querySelector('.photo-stage');
 const close=modal.querySelector('.photo-close');
 const count=modal.querySelector('.photo-count');
 const strip=modal.querySelector('.photo-strip');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const wrap=i=>(i+photos.length)%photos.length;
 const file=(i,thumb=false)=>'photos/'+(thumb?'thumb/':'')+photos[i].file;
 let index=0,trigger,drag,closing=null;
 let frame,thumbs=[],photos=[],onSlide,onClose;
 function image(i){
   const el=new Image();
   el.src=file(i);el.alt=photos[i].alt;el.draggable=false;
   if(photos[i].caption)el.setAttribute('aria-describedby','photo-caption');
   return el
 }
 function center(instant){
   const selected=thumbs[index];
   strip.scrollTo({left:selected.offsetLeft-(strip.clientWidth-selected.offsetWidth)/2,
     behavior:instant||reduce.matches?'instant':'smooth'})
 }
 function show(i,direction=0){
   if(closing||direction&&!onSlide(wrap(i)))return;
   drag=null;
   index=wrap(i);
   const previous=frame;
   const offset=previous?.style.transform ? Math.abs(parseFloat(previous.style.transform.slice(11))) : 0;
   caption.textContent=photos[index].caption??photos[index].alt;
   caption.hidden=!caption.textContent;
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
   strip.replaceChildren();
   thumbs=photos.map(({alt},i)=>{
     const btn=document.createElement('button'),img=new Image();
     btn.setAttribute('aria-label','Photo '+(i+1)+'. '+alt);
     img.loading='lazy';img.src=file(i,true);img.alt='';img.draggable=false;
     btn.addEventListener('click',()=>{if(index!==i)show(i,Math.sign(i-index))});
     btn.append(img);strip.append(btn);
     return btn
   })
 }
 function open(item,link,slide,select,leave){
   if(closing)closing();
   trigger=link;onSlide=select;onClose=leave;
   title.textContent=item.title;
   if(photos!==item.album.photos){photos=item.album.photos;build()}
   modal.showModal();show(slide);close.focus({preventScroll:true})
 }
 function dismiss(immediate=false){
   if(closing){if(immediate===true)closing();return}
   if(!modal.open)return;
   const finish=()=>{
     if(closing!==finish)return;
     modal.close();modal.classList.remove('leaving');stage.replaceChildren();
     closing=null;frame=null;drag=null;
     trigger?.focus({preventScroll:true});
     trigger?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
   };
   closing=finish;
   if(immediate===true||reduce.matches){finish();return}
   modal.classList.add('leaving');
   const transition=modal.getAnimations().find(a=>a.animationName==='gallery-out');
   if(transition)transition.finished.then(finish,finish);else finish()
 }
 function requestClose(){if(!closing)onClose()}
 modal.querySelector('.photo-prev').onclick=()=>move(-1);
 modal.querySelector('.photo-next').onclick=()=>move(1);
 close.onclick=requestClose;
 modal.addEventListener('cancel',e=>{e.preventDefault();requestClose()});
 modal.addEventListener('click',e=>{if(e.target===modal)requestClose()});
 modal.addEventListener('keydown',e=>{
   if(e.altKey||e.ctrlKey||e.metaKey)return;
   const key=e.key.toLowerCase();
   if(!['arrowleft','arrowright','home','end','a','d','escape'].includes(key))return;
   e.preventDefault();e.stopPropagation();
   if(key==='escape')requestClose();
   else if(key==='home'||key==='end')move(key==='home'?-index:photos.length-1-index);
   else move(key==='arrowleft'||key==='a'?-1:1)
 });
 // A second touch cancels the swipe even if it lands on the controls.
 modal.addEventListener('pointerdown',e=>{
   if(e.pointerType==='touch'&&!e.isPrimary&&drag){
     frame.style.transform='';drag=null
   }
 },true);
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
 for(const type of ['lostpointercapture','pointercancel'])stage.addEventListener(type,e=>{
   if(drag?.id!==e.pointerId)return;
   if(!reduce.matches)frame.animate([{transform:frame.style.transform||'none'},{transform:'none'}],{duration:180,easing:'ease-out'});
   frame.style.transform='';drag=null
 });
 window.addEventListener('resize',()=>{if(modal.open)center(true)});
 return {open,dismiss,get visible(){return modal.open}}
})();
