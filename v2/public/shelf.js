'use strict';
const arrangement={
 list:[['loBust','loCats','github','contact'],['postman','meta','blend','sfsu'],['lift','boris']],
 get order(){return this.list.flat()},
 scale:{loBust:1.027,loCats:1.18,github:1.067,contact:1.025,postman:.965,meta:1.04,blend:1.015,sfsu:.967,lift:1.04,boris:1.01},
 offsets:[[-.018,-.004],[-.025,.101],[.034,.031],[-.02,.028],[.018,.015],[-.015,0],[.02,.003],[-.02,.007],[-.02,-.005],[.01,.008]],
 ground:{loBust:.452,loCats:.251,github:.374,contact:.371,postman:.385,meta:.308,blend:.37,sfsu:.374,boris:.403,lift:.368},
 rows(cols){const order=this.order,rows=[];for(let i=0;i<order.length;i+=cols)rows.push(order.slice(i,i+cols));return rows},
 step(rows,k,dx,dy){
  const r=rows.findIndex(row=>row.includes(k)),c=rows[r].indexOf(k);
  if(dx)return rows[r][(c+dx+rows[r].length)%rows[r].length];
  const j=Math.max(0,Math.min(rows.length-1,r+dy)),row=rows[j];
  return row[Math.max(0,Math.min(row.length-1,c+Math.trunc((row.length-rows[r].length)*.5)))]
 }
};
(()=>{
// Leave the plain HTML links in place if the interactive shelf cannot start.
if(typeof items==='undefined'||typeof shelfNavigation!=='function'||
   typeof gallery==='undefined'||typeof portraitGuide!=='function')return;
const q=s=>document.querySelector(s),create=(tag,c)=>{let el=document.createElement(tag);el.className=c||'';return el};
const area=q('#shelf'),list=q('#list'),panel=q('#panel'),viewer=q('.viewer');let spin=q('#spin');
const up=q('#scroll-up'),down=q('#scroll-down'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
const phone=matchMedia('(max-width:680px), (max-height:500px) and (pointer:coarse)');
const github='https://github.com/TheCruzControll';
const external={
 github,repo:github+'/performance-coach',mail:'mailto:hi@nikocruz.com'
};
const titles=['Personal','Experience','Projects'];
let selected='loBust',indexed=false,panelKey='',originButton=null,rotation,drag=null,frameRef=0,ready=false;
let touch=null,suppressClick=false;
let icons=new Map(),listItems=new Map(),objects=[],lastPointer=null,hovering='',lastTick=0,lastSpin=0;
let rows=[],cols=4,shown=3,rowH=1,settle,quietUntil=0,topTarget=null,lastWidth=0,lastHeight=0,arrival=performance.now();
const dirs={w:[0,-1],a:[-1,0],s:[0,1],d:[1,0],arrowup:[0,-1],arrowdown:[0,1],arrowleft:[-1,0],arrowright:[1,0]};
// A missing motion.js leaves the canvas named "motion" on window.
const hasMotion=typeof motion!=='undefined'&&typeof motion.turntable==='function';
const board=create('canvas');board.id='motion';board.setAttribute('aria-hidden','true');area.after(board);
const strips=create('div','strips'),track=create('div','light-track'),spot=create('span','spotlight');
track.setAttribute('aria-hidden','true');track.append(spot);
function moveSpot(immediate=false){
 const item=icons.get(selected);
 if(indexed||!item?.size)return;
 const {x,y,k,size}=item;
 const line=y+size*arrangement.ground[k];
 const width=size*(k==='blend'?.78:k==='loCats'?1.17:1.12);
 // One pool in the scrolling content's coordinates. CSS retargets from its
 // current position even if another keypress interrupts the transition.
 spot.classList.toggle('glide',!immediate);
 spot.style.transform='translate3d('+(x-100)+'px,'+(line-20)+'px,0) scale('+(width/200)+','+(size/197)+')'
}
let scene=null,detailScene=null,screenHeight=0,screenWidth=0;
let budgetCount=0,slowFrames=0,longFrames=0,lightMode=false;
const activeButton=()=>indexed?listItems.get(selected):icons.get(selected)?.btn;
const limit=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const slot=k=>rows.findIndex(r=>r.includes(k));
const scrolled=()=>limit(Math.round(area.scrollTop/rowH),0,rows.length-shown);
function press(el){
 el.classList.remove('pressed');el.classList.add('pressed');
 clearTimeout(el._pulse);el._pulse=setTimeout(()=>el.classList.remove('pressed'),128)
}
const directionButtons={};
for(let [name,letter,angle] of [['left','a',180],['up','w',-90],['down','s',90],['right','d',0]]){
 const b=create('button'),key='arrow'+name;
 b.innerHTML='<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" style="transform:rotate('+angle+'deg)"><path d="M1.5 8h13m-5-5 5 5-5 5"/></svg><span aria-hidden="true">'+letter.toUpperCase()+'</span>';
 b.setAttribute('aria-label','Move '+name);
 b.setAttribute('aria-keyshortcuts','Arrow'+name[0].toUpperCase()+name.slice(1)+' '+letter.toUpperCase());
 b.onclick=()=>{press(b);move(key)};q('.keys').append(b);
 directionButtons[letter]=directionButtons[key]=b
}
function roleInfo(item){
 const info=create('span','role-info'),years=create('span','years'),focus=create('span');
 years.textContent=item.dates;
 focus.textContent=item.focus;
 info.append(years,focus);
 return info
}
function describe(){
 const item=items[selected];
 q('#title').textContent=item.label;
 q('#summary').replaceChildren(item.focus?roleInfo(item):item.hint)
}
function focusActively(el=activeButton(),revealShelf=false){
 if(!el)return;
 el.focus({preventScroll:true});
 if(indexed)el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
 else if(revealShelf)reveal(el.dataset.key,true)
}
function select(key,reason){
 if(!items[key]||panel.open)return;
 const changed=key!==selected,prev=activeButton();
 if(changed){
   prev?.classList.remove('current','perform');prev?.removeAttribute('aria-current');
   if(!indexed){const o=icons.get(selected);o.held=o.tx=o.ty=0;clearTimeout(o.rest)}
   selected=key;
   const el=activeButton();el?.classList.add('current');el?.setAttribute('aria-current','true');describe();moveSpot()
 }
 hovering=reason==='pointer'?key:'';
 if(!indexed&&reason==='click')icons.get(key).held=0;
 if(!indexed&&(hovering||reason==='key'||reason==='scroll')){
   const item=icons.get(key);item.active=performance.now();item.held=hovering?Infinity:item.active+2490;
   clearTimeout(item.rest);
   item.btn.classList.add('perform');
   if(!hovering)item.rest=setTimeout(()=>item.btn.classList.remove('perform'),2490);
   loop()
 }
}
function followLink(e){
 if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button>0)return false;
 e.preventDefault();
 return true
}
function bind(btn,key){
 btn.dataset.key=key;btn.setAttribute('aria-label',[items[key].label,indexed&&items[key].dates,indexed&&items[key].focus].filter(Boolean).join(', '));
 btn.setAttribute('aria-haspopup','dialog');
 btn.addEventListener('pointermove',e=>{
   if(e.pointerType!=='mouse'||panel.open||e.buttons||performance.now()<quietUntil)return;
   if(hovering===key&&lastPointer?.x===e.clientX&&lastPointer?.y===e.clientY)return;
   lastPointer={x:e.clientX,y:e.clientY};
   if(hovering!==key||selected!==key)select(key,'pointer');
   if(!indexed){
    const item=icons.get(key),b=btn.getBoundingClientRect();
    item.tx=limit((e.clientX-b.left)*2/b.width-1,-1,1);
    item.ty=limit((e.clientY-b.top)*2/b.height-1,-1,1)
   }
 });
 btn.addEventListener('pointerleave',e=>{
   if(e.pointerType!=='mouse'||hovering!==key)return;hovering='';
   if(!indexed){
     const item=icons.get(key),now=performance.now();
     // Don't cancel a greeting halfway through on a brief pass over an object.
     const minimum={loBust:1260,loCats:1770,github:1860,contact:1810,postman:800,meta:650,blend:1510,sfsu:1090,lift:2320,boris:2130};
     item.tx=item.ty=0;
     item.held=Math.min(item.held,Math.max(now,item.active+minimum[key]));
     clearTimeout(item.rest);
     item.rest=setTimeout(()=>item.btn.classList.remove('perform'),Math.max(0,item.held-now))
   }
 });
 btn.addEventListener('focus',()=>{
   if(!panel.open&&btn.matches(':focus-visible')&&selected!==key){
    select(key,'key');if(!indexed)reveal(key)
   }
 });
 btn.addEventListener('click',e=>{
   if(btn.href&&!followLink(e))return;
   if(panel.open||(!indexed&&suppressClick&&e.detail))return;
   select(key,'click');activate(key,btn)
 });
 if(key===selected){btn.classList.add('current');btn.setAttribute('aria-current','true')}
}
// Small painted accents belong to specific actions and never appear at rest.
const details={
 loBust:'<g><path fill="#d17b0a" d="M13 0l3 10 10 4-10 3-3 11-3-11-10-3 10-4z"/><path fill="#ffc941" d="M13 0v14H0l10-4zm0 28V14h13l-10 3z"/><path fill="#ffe089" d="M13 5l1 8 6 1-7 1-5-1 4-2z"/></g>',
 loCats:'<g><path fill="#e43d4c" d="M1 7l5-5h5l4 4 4-4h5l5 5v7L15 28 1 14z"/><path fill="#a82646" d="M15 28l10-17 4-4v7z"/><path fill="#ff806a" d="M1 7l5-5h5l4 4-9 2-5 6z"/><path fill="#ffe9cb" d="M5 6h5v3H7v3H5z"/></g>',
};
function makeShelf(){
 for(const [i,k] of arrangement.order.entries()){
  const b=create('button','tile'),icon=create('span','icon'),rig=create('span','rig'),img=create('img'),c=create('canvas');
  img.alt='';img.src='posters/'+k+'.png';img.draggable=false;
  c.hidden=true;
  b.style.setProperty('--lag',(12+(i*71)%180)+'ms');
  rig.append(img,c);icon.append(rig);
  if(details[k])icon.insertAdjacentHTML('beforeend','<svg aria-hidden="true" class="accent" viewBox="0 0 30 30">'+details[k]+'</svg>');
  b.append(icon);bind(b,k);
  icons.set(k,{k,btn:b,c,rig,img,i,zoom:k===selected?1:0,active:0,held:0,force:0,tx:0,ty:0,lookX:0,lookY:0})
 }
 objects=[...icons.values()];arrange(true);describe();
}
function arrange(force=false){
 if(indexed||!area.clientWidth||!area.clientHeight)return;
 const w=area.clientWidth,h=area.clientHeight,small=phone.matches,newCols=small?2:4;
 if(!force&&w===lastWidth&&h===lastHeight&&cols===newCols)return;
 const first=rows.length?scrolled():0;lastWidth=w;lastHeight=h;screenWidth=w;screenHeight=h;
 const replace=cols!==newCols||!rows.length;
 // Moving the buttons into new rows detaches the focused node.
 const focused=replace&&area.contains(document.activeElement)&&document.activeElement.closest('.tile');
 if(replace){cols=newCols;rows=arrangement.rows(cols)}
 shown=small?(h>=425?3:h>=236?2:1):(h<290?2:3);
 rowH=h/shown;
 const dx=Math.min(w/cols,rowH*(small?1.34:1.55)),size=Math.min(dx*(small?.946:.84),rowH*(small?.89:.871));
 area.style.setProperty('--rowH',rowH+'px');
 const frag=document.createDocumentFragment();
 for(const [r,row] of rows.entries()){
  const strip=replace?create('div','row'):strips.children[r];
  row.forEach((k,c)=>{
    const item=icons.get(k),b=item.btn,[ox,oy]=arrangement.offsets[item.i]||[0,0],n=Math.min(dx*1.043,size*(arrangement.scale[k]||1));
    const x=w/2+dx*(c-(row.length-1)/2+ox*(small?.23:1));
    const y=rowH*(r===0?.523:.5)+oy*n*(small&&k!=='loCats'?.48:1);
    b.style.left=x+'px';b.style.top=y+'px';
    b.style.width=Math.min(dx*.95,n*1.37)+'px';b.style.height=Math.min(rowH*.945,n*1.16,2*Math.min(y,rowH-y))+'px';b.style.setProperty('--size',n+'px');
    item.size=n;item.r=r;item.x=x;item.y=r*rowH+y;
    if(replace)strip.append(b)
  });
  if(replace)frag.append(strip)
 }
 if(replace){strips.replaceChildren(frag);area.replaceChildren(strips,track)}
 track.style.height=(rows.length*rowH)+'px';moveSpot(true);
 const row=slot(selected);
 const to=limit(replace?row:limit(first,row-shown+1,row),0,rows.length-shown);
 area.scrollTo({top:to*rowH,behavior:'instant'});topTarget=null;showSteps();
 if(focused)focusActively(focused,true);
}
function showSteps(){
 up.disabled=indexed||area.scrollTop<=1;
 down.disabled=indexed||area.scrollTop>=(rows.length-shown)*rowH-1;
}
function goToRow(n,fast=false){
 n=limit(n,0,rows.length-shown);
 const y=Math.min(rowH*n,area.scrollHeight-area.clientHeight);
 if(Math.abs(y-area.scrollTop)<1&&topTarget===null)return;
 topTarget=n;quietUntil=performance.now()+220;
 area.scrollTo({top:y,behavior:fast||reduce.matches?'instant':'smooth'});
 queueEnd()
}
function reveal(k,fast=false){
 const r=slot(k),top=topTarget??scrolled();
 if(r<top)goToRow(r,fast);
 else if(r>=top+shown)goToRow(r-shown+1,fast)
}
function keepVisible(){
 if(indexed||panel.open||!rows.length)return;
 const top=scrolled(),r=slot(selected),j=limit(r,top,top+shown-1);
 if(j!==r){
  const c=limit(rows[r].indexOf(selected)+Math.trunc((rows[j].length-rows[r].length)*.5),0,rows[j].length-1);
  const focused=area.contains(document.activeElement);
  select(rows[j][c],'scroll');if(focused)focusActively()
 }
}
function queueEnd(){
 clearTimeout(settle);
 const goal=topTarget;
 settle=setTimeout(()=>{
   if(goal!==null&&goal===topTarget&&Math.abs(area.scrollTop-goal*rowH)>1){
    area.scrollTo({top:goal*rowH,behavior:'instant'})
   }
   topTarget=null;keepVisible();showSteps();
 },goal===null?110:320)
}
area.addEventListener('scroll',()=>{
 cancelTouch();if(indexed)return;quietUntil=performance.now()+140;
 showSteps();queueEnd();if(topTarget===null)keepVisible()
},{passive:true})
for(const ev of ['wheel','pointerdown'])area.addEventListener(ev,()=>{
 if(ev==='wheel')cancelTouch();
 clearTimeout(settle);topTarget=null
},{passive:true});
function arrowStep(delta){
 const top=topTarget??scrolled(),to=limit(top+delta,0,rows.length-shown);
 if(top===to)return;
 const target=rows[delta>0?to+shown-1:to];
 goToRow(to);select(target[0],'scroll');focusActively();
}
up.onclick=()=>arrowStep(-1);down.onclick=()=>arrowStep(1);
function buildList(){
 listItems.clear();list.replaceChildren();
 arrangement.list.forEach((row,i)=>{
  const section=create('section'),heading=create('h3');heading.textContent=titles[i];section.append(heading);
  row.forEach(key=>{
   const item=items[key],hash=detailLinks.get(key);
   const b=create(hash?'a':'button','list-line'),img=create('img');
   if(hash)b.href=hash;
   img.src=icons.get(key).img.src;img.alt='';
   const label=create('span');
   label.textContent=item.label;
   b.append(img,label);
   if(item.focus){
     b.classList.add('role-line');
     label.append(roleInfo(item))
   }else if(item.dates){
     const dates=create('span','years');dates.textContent=item.dates;b.append(dates);
   }
   bind(b,key);listItems.set(key,b);section.append(b)
  });list.append(section)
 })
}
function changeList(on){
 cancelTouch();
 guide.suspend();
 if(panel.open){hidePanel(()=>changeList(on));return}
 navigation.switchView(on,selected);
 indexed=on;syncFilms();hovering='';topTarget=null;clearTimeout(settle);
 for(const o of objects){o.held=0;clearTimeout(o.rest)}

 q('#controls').hidden=on;q('#return-shelf').hidden=!on;
 board.hidden=on||!scene||lightMode||reduce.matches;
 area.hidden=on;list.hidden=!on;
 if(on){buildList();showSteps()}else{
   for(const {k,btn} of objects){
    btn.classList.toggle('current',k===selected);btn.classList.remove('perform');
    if(k===selected)btn.setAttribute('aria-current','true');else btn.removeAttribute('aria-current')
   }
   arrange(true);reveal(selected,true);guide.activity();loop()
 }
 describe();focusActively()
}
function move(key,from=selected){
 let [dx,dy]=dirs[key],next;
 if(indexed){
  const flat=arrangement.order,i=flat.indexOf(from);
  if(dy||innerWidth<=870)next=flat[(i+(dy||dx)+flat.length)%flat.length];
  else next=arrangement.step(arrangement.list,from,dy,dx)
 }else next=arrangement.step(rows,from,dx,dy);
 select(next,'key');focusActively();if(!indexed)reveal(next);
}
function activate(key,from){
 if(closing||!navigation.open(key,selected,indexed))return;
 hovering='';
 openPanel(key,from)
}

function refreshLaptop(data){
 if(ready){
   const model=motion.paintActivity(data.levels);
   const tile=icons.get('github'),poster=create('canvas');
   software(poster,model,model.yaw,model.pitch,360);
   const url=poster.toDataURL();
   tile.img.src=url;tile.inCue=true;
   const line=listItems.get('github');
   if(line)line.querySelector('img').src=url;
   if(panelKey==='github'){q('#fallback').src=url;turnModel()}
 }
}
let closing=null,photoLink;
const navigation=shelfNavigation((key,origin,fromList,slide)=>{
 // A quick Forward can arrive while the previous dialog is fading out.
 if(closing)closing();
 const detail=key&&key!=='index',sameView=origin===selected&&fromList===indexed;
 if(gallery.visible){
   // Preserve the model's pose, scroll position and the exact link that opened it.
   if(sameView&&key===panelKey&&slide==null){gallery.dismiss();return}
   gallery.dismiss(true)
 }
 if(panel.open&&(!detail||!sameView)){
   hidePanel();
   if(!origin||sameView)return;
   if(closing)closing()
 }
 if(!origin)return;
 if(!panel.open){
   select(origin,'click');
   if(fromList!==indexed)changeList(fromList);
   else if(!detail)focusActively(activeButton(),true)
 }
 if(detail){
   if(panelKey!==key)openPanel(key);
   if(slide!=null)openAlbum(slide)
 }
});
function openAlbum(slide){
 const selectSlide=i=>navigation.open(panelKey,selected,indexed,i);
 if(closing||!selectSlide(slide))return;
 cancelDrag();cancelHi();
 gallery.open(items[panelKey],photoLink,slide,selectSlide,()=>navigation.close(panelKey))
}
// The same button stays focused through the reply. Keep a single cooldown
// even when reduced motion or a static poster means the scene isn't ticking.
const sayHi=create('button','action'),reply=create('span','cat-reply');
sayHi.type='button';sayHi.textContent='Say hi';
reply.setAttribute('role','status');
let hiTimer;
function cancelHi(){
 if(!hiTimer)return;
 clearTimeout(hiTimer);hiTimer=null;
 rotation?.cancelGreeting();
 sayHi.removeAttribute('aria-disabled');
 reply.textContent=''
}
function interruptHi(){
 if(!hiTimer)return;
 if(rotation?.interruptGreeting())lastSpin=performance.now();
 reply.textContent=''
}
sayHi.onclick=()=>{
 if(hiTimer||closing||drag||gallery.visible||document.hidden)return;
 if(ready&&!reduce.matches){lastSpin=performance.now();rotation.greet()}
 sayHi.setAttribute('aria-disabled','true');
 reply.textContent='A head tilt from Yuzu. A slow blink from Boh Boh.';
 hiTimer=setTimeout(cancelHi,4000)
};
// The real buttons sit outside the canvas image so a keyboard, switch, or
// screen reader can make the same choice without dragging or aiming.
const parts=create('div','model-actions'),paper=create('span','letter-grip');
parts.hidden=paper.hidden=true;
parts.setAttribute('role','group');
viewer.append(paper);viewer.after(parts);
function updateChoice(){
 if(panelKey==='contact'){
   const out=rotation.choice===0;
   parts.children[0].textContent=out?'Put letter back':'Pull letter out';
   parts.dataset.out=String(out)
 }else if(panelKey==='boris'){
   for(const [i,button] of Array.from(parts.children).entries()){
     button.setAttribute('aria-pressed',String(rotation.choice===i))
   }
 }
}
function choosePart(index){
 rotation.choose(index,reduce.matches);
 updateChoice();
 if(reduce.matches&&!document.hidden)turnModel()
}
function prepareParts(k){
 parts.hidden=paper.hidden=true;
 parts.replaceChildren();
 if(!rotation||(k!=='contact'&&k!=='boris'))return;
 parts.setAttribute('aria-label',k==='contact'?'Letter':'Choose a card');
 const labels=k==='contact'?['Pull letter out']:['Seraphine','Ahri','Rammus'];
 for(const [i,label] of labels.entries()){
   const button=create('button');
   button.type='button';button.textContent=label;
   button.onclick=()=>{
     if(!closing&&!drag&&!parts.hidden)choosePart(i===rotation.choice?-1:i)
   };
   parts.append(button)
 }
 updateChoice()
}
function openPanel(k,from=null){
 cancelTouch();
 const content=items[k];if(!content||closing)return;
 cancelHi();
 if(!panel.open){
   originButton=from||activeButton();
   focusActively(originButton,true)
 }
 guide.opened(k);
 panelKey=k;
 panel.dataset.key=k;
 rotation=hasMotion?motion.turntable(k):null;
 prepareParts(k);
 lastSpin=performance.now();drag=null;
 if(icons.has(selected)){icons.get(selected).held=0;icons.get(selected).btn.classList.remove('perform')}
 q('#panel-title').textContent=content.title;
 const meta=q('.category');
 meta.hidden=!content.group;
 meta.textContent=content.group||'';
 const role=q('#panel-role');
 role.replaceChildren();
 if(content.focus){
   role.append(roleInfo(content))
 }else if(content.dates){
   const span=create('span','years');
   span.textContent=content.dates;meta.append(span)
 }
 const detail=q('#details');
 if(albumLinks.has(k)){
   const text=content.album.link;
   const [before,after]=content.body.split(text);
   photoLink=create('a','photo-link');
   photoLink.href=albumLinks.get(k)[0];photoLink.textContent=text;
   photoLink.setAttribute('aria-haspopup','dialog');photoLink.setAttribute('aria-controls','photos');
   photoLink.addEventListener('click',e=>{if(followLink(e))openAlbum(0)});
   detail.replaceChildren(before,photoLink,after)
 }
 else detail.textContent=content.body;
 if(k==='github'&&typeof contributions!=='undefined')contributions.refresh()
 const actions=q('#actions');actions.replaceChildren();
 if(k==='loCats')actions.append(sayHi,reply);
 if(content.story&&projectLinks.has(k)){
   const link=create('a','action');
   link.href='/projects/'+projectLinks.get(k).slice(1)+'/story';
   link.textContent='Read the case study';
   actions.append(link)
 }
 for(const [name,id] of content.buttons){
   const hash=detailLinks.get(id);
   const a=create(external[id]||hash?'a':'button','action');a.textContent=name;
   if(external[id]){
     a.href=external[id];
     if(id!=='mail'){a.target='_blank';a.rel='noopener noreferrer'}
   }
   else if(hash){
     a.href=hash;
     a.addEventListener('click',e=>{if(followLink(e))activate(id)})
   }
   else a.onclick=()=>{if(id==='index'){hidePanel(()=>{selected='postman';changeList(true)})}else activate(id)};
   actions.append(a)
 }
 if(projectLinks.has(k))actions.append(copyProjectLink(projectLinks.get(k)));
 const fb=q('#fallback');fb.src=k==='github'?icons.get(k).img.src:'posters/'+(k==='loBust'?'me':k)+'.png';fb.hidden=false;spin.hidden=true;
 viewer.setAttribute('aria-label',content.title);
 if(!panel.open)panel.showModal();
 q('.glass').scrollTop=0;
 panel.querySelector('article').scrollTop=0;
 q('#close').focus({preventScroll:true});
 if(ready)turnModel();loop()
}
function back(){
 if(panel.open){if(!closing)navigation.close(panelKey)}
 else if(indexed)changeList(false);
 else if(scrolled()>0){select(rows[0][0],'key');focusActively();goToRow(0)}
}
function hidePanel(after){
 if(closing||!panel.open)return;
 cancelHi();
 closing=finish;drag=null;
 if(!after)guide.beginReturn(icons.get(panelKey));
 const target=originButton;
 function finish(){
   if(closing!==finish)return;
   panel.close();guide.returned();
   panel.classList.remove('closing');
   panelKey='';hovering='';originButton=null;closing=null;
   if(after)after();
   else if(target?.isConnected&&!target.closest('[hidden]'))focusActively(target,true);
   loop()
 }
 if(reduce.matches){finish();return}
 // Keep the dialog in the top layer until its content and backdrop have
 // faded. Repeated Escape, backdrop and close clicks all use this path.
 panel.classList.add('closing');
 const exit=q('.glass').getAnimations().find(a=>a.animationName==='put-away');
 if(exit)exit.finished.then(finish,finish);
 else finish()
}
panel.addEventListener('cancel',e=>{e.preventDefault();back()});
panel.addEventListener('click',e=>{if(e.target===panel)back()});
q('#close').onclick=back;
q('#return-shelf').onclick=()=>changeList(false);
q('#go').onclick=()=>activate(selected,activeButton());
window.addEventListener('keydown',e=>{
 if(gallery.visible)return;
 if(e.ctrlKey||e.altKey||e.metaKey)return;
 const key=e.key.toLowerCase(),navKey=dirs[key];
 if(panel.open){
   if(key!=='escape'&&e.target.closest('.project-url'))return;
   if(closing){e.preventDefault();return}
   if(key==='escape'){e.preventDefault();back()}
   else if(!spin.hidden&&navKey&&navKey[0]){e.preventDefault();guide.learn('spin');interruptHi();rotation.turn(navKey[0]*16,400);turnModel()}
   return
 }
 // Hover moves the spotlight independently of keyboard focus.
 const focused=document.activeElement?.closest('.tile,.list-line')?.dataset.key;
 if(touch)cancelTouch();
 if(!indexed&&['pageup','pagedown','home','end'].includes(key)){
   e.preventDefault();
   if(key==='home'||key==='end'){
     const target=key==='home'?rows[0][0]:rows.at(-1).at(-1);
     select(target,'key');focusActively();reveal(target)
   }else arrowStep(key==='pageup'?-shown:shown);
   return
 }
 if(navKey){e.preventDefault();guide.learn('keys');q('.keys').classList.toggle('using-wasd',key.length===1);press(directionButtons[key]);move(key,focused)}
 else if(key==='escape'){e.preventDefault();back()}
 else if(key==='i'&&!e.repeat){e.preventDefault();changeList(!indexed)}
 else if(key==='enter'||key===' '){
  if(e.target.closest('a:not(.list-line),.step,#return-shelf')||e.target.closest('footer')&&e.target.matches(':focus-visible')&&e.target!==q('#go'))return;
  e.preventDefault();if(e.repeat)return;
  if(focused)select(focused,'click');
  press(q('#go'));activate(selected,activeButton())
 }
});

// One contact can tap, preview or swipe. Only a tap authorizes a native
// click. The next pointerdown resets the guard for mouse and pen as well.
const tapSlop=10;
function cancelTouch(){
 if(!touch)return;
 const {key,timer,phase}=touch;
 clearTimeout(timer);touch=null;
 if(phase!=='preview'||hovering!==key)return;
 hovering='';const o=icons.get(key);
 o.held=Math.max(performance.now(),o.active+1850);
 o.rest=setTimeout(()=>o.btn.classList.remove('perform'),Math.max(0,o.held-performance.now()))
}
// A second finger can land outside the shelf during pinch zoom.
document.addEventListener('pointerdown',e=>{
 cancelTouch();
 if(drag&&e.pointerType==='touch'&&!e.isPrimary)cancelDrag();
 if(!area.contains(e.target))return;
 suppressClick=e.pointerType==='touch';
 if(!suppressClick||!e.isPrimary||panel.open||indexed)return;
 const key=e.target.closest('.tile')?.dataset.key;
 touch={id:e.pointerId,x:e.clientX,y:e.clientY,key,phase:'pending'};
 if(key)touch.timer=setTimeout(()=>{
   touch.phase='preview';
   select(key,reduce.matches?'preview':'pointer');
   if(area.contains(document.activeElement))focusActively()
 },295)
},{passive:true,capture:true});
area.addEventListener('pointermove',e=>{
 if(!touch||touch.id!==e.pointerId||touch.phase==='moving')return;
 if(Math.hypot(e.clientX-touch.x,e.clientY-touch.y)<=tapSlop)return;
 if(touch.phase==='preview'){cancelTouch();return}
 clearTimeout(touch.timer);touch.phase='moving'
},{passive:true});
area.addEventListener('pointerup',e=>{
 if(!touch||touch.id!==e.pointerId)return;
 const {key,phase,x,y}=touch,dx=e.clientX-x,dy=e.clientY-y;
 cancelTouch();
 if(phase==='preview')return;
 if(Math.abs(dx)>=34&&Math.abs(dx)>Math.abs(dy)){guide.learn('swipe');move(dx>0?'d':'a')}
 else if(key&&phase==='pending'&&Math.hypot(dx,dy)<=tapSlop)suppressClick=false
},{passive:true});
for(const type of ['pointercancel','lostpointercapture']){
 area.addEventListener(type,e=>{if(touch?.id===e.pointerId)cancelTouch()},{passive:true})
}
// Some touch browsers focus on the compatibility mousedown before click.
area.addEventListener('mousedown',e=>{if(suppressClick)e.preventDefault()});
window.addEventListener('blur',cancelTouch);
viewer.addEventListener('pointerdown',e=>{
 if(spin.hidden||closing||e.button!==0||!e.isPrimary||drag)return;
 viewer.setPointerCapture(e.pointerId);
 interruptHi();
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp,
   mode:parts.hidden?'turn':'tap',start:e.target===paper?rotation.pull:null}
});
function moveDrag(e){
 if(!drag||drag.id!==e.pointerId)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(drag.mode==='tap'){
   if(Math.hypot(dx,dy)<=tapSlop)return;
   // Lock the axis once. A horizontal turn never becomes a pick on release.
   drag.mode=Math.abs(dx)>Math.abs(dy)?'turn':drag.start===null?'scroll':'pull'
 }
 if(drag.mode==='pull'){
   rotation.slide(drag.start-dy/(viewer.clientWidth*.2));turnModel();return
 }
 if(drag.mode!=='turn'||!dx)return;
 guide.learn('spin');
 rotation.turn(dx*305/viewer.clientWidth,e.timeStamp-drag.t);
 drag.x=e.clientX;drag.t=e.timeStamp;turnModel()
}
function finishDrag(e,cancelled=false){
 if(!drag||e&&drag.id!==e.pointerId)return;
 if(!cancelled)moveDrag(e);
 const {mode,x,y,t,start}=drag;
 drag=null;lastSpin=performance.now();
 if(mode==='turn')rotation.release(cancelled?100:e.timeStamp-t);
 if(mode==='pull')choosePart(cancelled?rotation.choice:rotation.pull>=.5?0:-1);
 if(mode!=='tap'||cancelled||parts.hidden)return;
 if(start!==null)choosePart(rotation.choice===0?-1:0);
 else if(panelKey==='boris'){
   const b=viewer.getBoundingClientRect();
   const i=motion.cardAt(rotation.pose(),rotation.angle,(x-b.left)/b.width,(y-b.top)/b.height);
   if(i>=0)choosePart(rotation.choice===i?-1:i)
 }
}
function cancelDrag(){finishDrag(null,true)}
viewer.addEventListener('pointermove',moveDrag);
viewer.addEventListener('pointerup',e=>finishDrag(e));
for(const type of ['pointercancel','lostpointercapture']){
 viewer.addEventListener(type,e=>finishDrag(e,true))
}
window.addEventListener('blur',cancelDrag);

// Devices without WebGL only have to rasterize the parts of the shelf that change.
function software(c,m,yaw,pitch,n,scale=1,dy=0){
 if(c.width!==n||c.height!==n)c.width=c.height=n;
 const pixels=m.draw(n,n,yaw,scale,pitch,dy);
 if(c._image?.data!==pixels)c._image=new ImageData(pixels,n,n);
 c.getContext('2d').putImageData(c._image,0,0)
}
// On a slow renderer the two continuous idles can use short 60 fps films
// rendered from these same rigs. On interaction return to the live mesh at the
// same point in the motion. Disabled autoplay simply keeps the software path.
const idleRate=o=>o.i===0?1.23:1.26;
function startIdleFilm(o,t){
 if(o.film||reduce.matches||navigator.connection?.saveData)return;
 const video=create('video');o.film=video;
 // A one-step YUV conversion difference at the edges otherwise outlines the
 // rectangle. Match the paper to a blank corner of our own idle movie once.
 if(!o.i)video.addEventListener('loadeddata',()=>{
   try{
     const patch=create('canvas');patch.width=patch.height=1;
     const ctx=patch.getContext('2d');ctx.drawImage(video,0,0,1,1,0,0,1,1);
     const [r,g,b]=ctx.getImageData(0,0,1,1).data;
     if(Math.min(r,g,b)>244)document.documentElement.style.setProperty('--paper','rgb('+r+','+g+','+b+')')
   }catch{/* The off-white CSS default is also safe on restricted video decoders. */}
 },{once:true});
 video.setAttribute('aria-hidden','true');video.setAttribute('playsinline','');
 video.muted=true;video.defaultMuted=true;video.loop=true;video.playsInline=true;
 video.addEventListener('loadedmetadata',()=>{if(video.duration>0)video.currentTime=t%video.duration},{once:true});
 video.defaultPlaybackRate=video.playbackRate=idleRate(o);
 video.src='posters/'+o.k+'.mp4';o.rig.append(video);
 o.filmPaused=false;video.play().catch(()=>{})
}
function idleFilmState(o,shown){
 if(o.showFilm===shown)return;
 o.showFilm=shown;o.btn.classList.toggle('playing',shown);
 if(shown){o.img.hidden=true;o.c.hidden=true}
}
function onScreen(o,y){
 return (o.r+1)*rowH>y+.5&&o.r*rowH<y+screenHeight-.5
}
function syncFilm(o,y){
 if(!o.film)return;
 const paused=reduce.matches||document.hidden||gallery.visible||indexed||!lightMode||!onScreen(o,y);
 if(paused===o.filmPaused)return;
 o.filmPaused=paused;
 if(paused)o.film.pause();
 else o.film.play().catch(()=>{})
}
function syncFilms(){
 const y=area.scrollTop;
 for(const o of objects)syncFilm(o,y)
}
// Sample the clock that actually draws each character, including an idle
// film that may have started later or paused while the tab was hidden.
function characterTime(o,t,now){
 t*=idleRate(o);
 if(lightMode){
   startIdleFilm(o,t);
   const hasClip=o.film&&!o.film.paused&&o.film.readyState>=2;
   if(hasClip)t=o.film.currentTime;
   const idle=!!hasClip&&now>=o.held&&!o.force&&!o.tracking&&!o.glance&&!o.watch;
   idleFilmState(o,idle)
 }
 return t
}
function softwareTile(o,t,now,dt){
 const {c,img}=o;
 if(o.i>1){
   const flipping=o.k==='postman'&&now-o.launch<780;
   if(now>=o.held&&!o.force&&!flipping){
     if(!o.inCue&&motion.cue(o.k,t)<0)return;
     // Reserve full frame rate for the model under the pointer on slower devices.
     if(now-o.lastIdle<31)return;
     o.lastIdle=now
   }
 }
 motion.animate(o,selected,hovering,now,t,dt);
 const {model,dx,dy,scale,zoom}=o;
 // Leave room for the raised letter and the spread of the cards.
 const fit=o.k==='contact'?.706:o.k==='boris'?.74:.82;
 const n=Math.min(230,Math.round(o.size*.887/fit));
 software(c,model,o.yaw,o.pitch,n,fit);

 c.style.transform='translate3d('+(dx*100)+'%,'+((dy-o.base)*100)+'%,0) scale('+(scale/((1+.085*zoom)*fit))+')';
 if(c.hidden){c.hidden=false;img.hidden=true}
}
function turnModel(){
 if(!ready||!panelKey)return;
 const key=panelKey;
 const pose=rotation.pose();
 const m=pose.model,n=viewer.clientWidth;
 if(!n)return;
 const {size,pitch,dy}=pose,yaw=rotation.angle+pose.yaw;
 if(detailScene===null){
   detailScene=(!lightMode&&surface(spin,turnModel))||false;
   if(!detailScene){
     const replacement=spin.cloneNode();spin.replaceWith(replacement);spin=replacement
   }
 }
 if(detailScene){
   if(!detailScene.begin(n,n)){
     if(!spin.hidden)viewer.setAttribute('aria-label',items[key].title);
     spin.hidden=parts.hidden=paper.hidden=true;q('#fallback').hidden=false;return
   }
   detailScene.draw(m,n/2,n*(.5+dy),n*size,yaw,pitch,!!m.gesture||!!m.pose)
 }else{
   // Keep the software fallback sharp at desktop size without a high-DPI raster on every frame.
   const pixels=Math.min(640,Math.max(n,Math.min(305,Math.round(n*1.16))));
   software(spin,m,yaw,pitch,pixels,size,dy)
 }
 if(spin.hidden){
   q('#fallback').hidden=true;spin.hidden=false;
   viewer.setAttribute('aria-label',items[key].title+' · drag or use the left and right arrow keys to rotate')
   if(parts.children.length)parts.hidden=false
 }
 if(key==='contact'){
   const edge=motion.paperEdge(pose,rotation.angle);
   paper.hidden=!edge.length;
   if(edge.length)paper.style.clipPath='polygon('+edge.map(([x,y])=>x*100+'% '+y*100+'%').join(',')+')'
 }
}
function canAnimate(){
 return !document.hidden&&!gallery.visible&&!reduce.matches&&(!indexed||panel.open)
}
function loop(){
 if(frameRef||!ready||!canAnimate())return;
 frameRef=requestAnimationFrame(tick)
}
function redraw(){
 area.classList.remove('rendered');
 loop()
}
// The photo dialog covers the shelf and viewer. Freeze both until its
// exit finishes, then resume from the current angle without catching up.
q('#photos').addEventListener('close',()=>{
 if(gallery.visible)return;
 lastTick=lastSpin=performance.now();
 syncFilms();loop()
});
function tick(now){
 frameRef=0;
 if(gallery.visible){syncFilms();return}
 if(!canAnimate())return;
 // Let the cats finish on the same clock as the reply, including at low
 // frame rates. While dragging, advance the release without adding spin.
 if(panel.open&&(!drag||rotation.greeting)){
   const dt=Math.max(0,now-lastSpin);
   // A settled letter or card can keep the last frame, even while the shelf moves.
   if(rotation.advance(rotation.greeting?dt:Math.min(dt,100),!!drag)!==false)turnModel();
   lastSpin=now
 }
 // The detail view and the shelf share one frame callback, but dragging
 // or pausing the foreground model must never stop the idle poses behind it.
 if(!indexed){
  const t=(now-arrival)*.001,dt=limit(now-lastTick,1,70);
  lastTick=now;
  const y=area.scrollTop;
  guide.aim(now);
  // Watch sustained frame time after warm-up, ignoring suspended tabs and transitions.
  if(!panel.open&&scene&&!lightMode&&t>.22&&dt>3&&now>quietUntil){
    budgetCount++;if(dt>24)slowFrames++;
    if(dt>=52)longFrames++;
    if(longFrames>=3||budgetCount>=14){
      if(longFrames>=3||slowFrames>=6)lightMode=true;
      budgetCount=slowFrames=longFrames=0
    }
  }
  const useSurface=!lightMode&&scene&&scene.begin(screenWidth,screenHeight);
  const needed=!!useSurface;
  if(board.hidden===needed)board.hidden=!needed;
  if(area.classList.contains('rendered')!==needed)area.classList.toggle('rendered',needed);
  if(area.classList.contains('light')===needed)area.classList.toggle('light',!needed);
  for(const o of objects){
    if(o.film)syncFilm(o,y);
    if(!onScreen(o,y))continue;
    const localTime=o.i<2?characterTime(o,t,now):t;
    if(o.k==='loCats'&&!touch&&!drag)guide.afterYawn(o,now,localTime);
    if(o.showFilm)continue;
    if(useSurface){
      motion.animate(o,selected,hovering,now,localTime,dt);
      scene.draw(o.model,o.x+o.dx*o.size,o.y-y+o.dy*o.size,o.size*o.scale,o.yaw,o.pitch,o.dynamic)
    }else softwareTile(o,localTime,now,dt)
  }

 }
 loop()
}
q('#app').hidden=false;
makeShelf();
const guide=portraitGuide({area,portrait:icons.get('loBust'),phone,reduce,
 modelsReady:()=>ready,
 available:()=>!indexed&&!panel.open&&!gallery.visible
});
area.classList.add('enter');setTimeout(()=>area.classList.remove('enter'),590);
const rez=new ResizeObserver(()=>{arrange();if(panel.open)turnModel()});rez.observe(area);
window.addEventListener('resize',()=>{if(panel.open)turnModel()});
document.addEventListener('DOMContentLoaded',()=>{
 ready=typeof accessories!=='undefined'&&typeof minis!=='undefined'&&typeof portraits!=='undefined'&&hasMotion&&typeof surface!=='undefined';
 if(typeof contributions!=='undefined')contributions.start(refreshLaptop);
 navigation.restore();
 if(!ready)return;
 scene=surface(board,redraw);if(!scene)lightMode=true;
 if(panel.open)turnModel();
 loop()
});
document.addEventListener('visibilitychange',()=>{
 syncFilms();
 if(document.hidden){cancelTouch();cancelDrag();cancelHi();cancelAnimationFrame(frameRef);frameRef=0}
 else{
   lastTick=lastSpin=performance.now();
   // A hidden tab can stop mid-blink and return with animation disabled.
   if(panelKey==='loCats'&&(reduce.matches||drag))turnModel();
   if(panel.open&&!parts.hidden&&reduce.matches)turnModel();
   loop()
 }
});
reduce.addEventListener('change',()=>{
 syncFilms();
 if(!reduce.matches){lastTick=performance.now();loop();return}
 if(rotation?.greeting){rotation.cancelGreeting();if(!document.hidden)turnModel()}
 if(panel.open&&!parts.hidden){cancelDrag();choosePart(rotation.choice)}
 board.hidden=true;area.classList.remove('rendered');
 for(const o of objects){idleFilmState(o,false);o.img.hidden=false;o.c.hidden=true;o.rig.style.transform=''}
});
})();
