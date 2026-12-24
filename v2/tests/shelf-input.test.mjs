import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const itemSource=readFileSync('public/items.js','utf8')+'\nitems';
const source=['gallery','guide','navigation','shelf'].map(file=>readFileSync('public/'+file+'.js','utf8')).join('\n');
const motion=runInNewContext(['models','trinkets','motion'].map(file=>
  readFileSync('public/'+file+'.js','utf8')).join('\n')+'\nmotion',{atob});

// Run the shipping handlers against a small, unrendered shelf. A browser can
// emit both pointer and touch events for one finger, then a compatibility click.
function shelf(t,{phone=false,reduce=false,runtime={},models=false,path='',clipboard,session,capacity=Infinity,ignoreOutOfRange=false,albums={}}={}){
  if(!session)t.mock.timers.enable({apis:['setTimeout','Date'],now:0});
  const window=new EventTarget(),document=new EventTarget(),nodes=new Map(),buttons=[];
  function emit(target,type,props={}){
    const event=Object.assign(new Event(type,{cancelable:true}),props);
    Object.defineProperty(event,'target',{value:target});
    for(let node=target;node;node=node.parentNode){
      node.dispatchEvent(event);
      if(event.cancelBubble||type==='focus'||type==='scroll')break;
    }
    return event
  }
  let index=session?.index??0;
  const entries=session?.entries??[{href:'https://nikocruz.com/'+path,state:null}];
  const location=new URL(entries[index].href);
  const history={
    get length(){return entries.length},get state(){return entries[index].state},
    replaceState(state,_,url=location.href){
      location.href=new URL(url,location).href;
      entries[index]={href:location.href,state:structuredClone(state)}
    },
    pushState(...args){
      entries.splice(++index);this.replaceState(...args);
      if(entries.length>capacity){entries.shift();index--}
    },
    go(delta){
      // Browsers silently ignore a request outside the session history.
      if(ignoreOutOfRange&&!entries[index+delta])return;
      assert.ok(entries[index+delta],'traversal stays in the current tab');
      const oldHash=location.hash;
      index+=delta;
      location.href=entries[index].href;
      emit(window,'popstate',{state:history.state});
      if(location.hash!==oldHash)emit(window,'hashchange')
    }
  };
  Object.assign(window,{history,location});
  function element(){
    const classes=new Set(),attrs=new Map();
    return Object.assign(new EventTarget(),{
      parentNode:document,isConnected:true,children:[],dataset:{},style:{setProperty(){}},scrollTop:0,
      clientWidth:phone?390:1080,clientHeight:540,scrollHeight:900,
      classList:{add:(...names)=>names.forEach(k=>classes.add(k)),
        remove:(...names)=>names.forEach(k=>classes.delete(k)),contains:k=>classes.has(k),
        toggle:(k,on)=>on?classes.add(k):classes.delete(k)},
      append(...children){
        for(const child of children){
          if(typeof child!=='object')continue;
          if(child.fragment)this.append(...child.children);
          else{child.parentNode=this;this.children.push(child)}
        }
      },
      replaceChildren(...children){this.children=[];this.append(...children)},
      replaceWith(child){
        const siblings=this.parentNode.children;
        siblings.splice(siblings.indexOf(this),1,child);child.parentNode=this.parentNode
      },
      select(){this.selected=true},
      after(el){this.nextElementSibling=el},setPointerCapture(){},insertAdjacentHTML(){},scrollIntoView(){},animate(){},
      setAttribute:(k,v)=>attrs.set(k,v),getAttribute:k=>attrs.get(k),removeAttribute:k=>attrs.delete(k),
      getAnimations:()=>[],getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),
      scrollTo({top}){this.scrollTop=top},
      focus(){if(document.activeElement!==this){document.activeElement=this;emit(this,'focus')}},
      matches(selector){return selector===':focus-visible'&&document.activeElement===this},
      closest(selector){return this.className&&selector.split(',').includes('.'+this.className)?this:null},
      contains(node){for(;node;node=node.parentNode)if(node===this)return true;return false},
      querySelector:q
    })
  }
  function q(selector){
    if(!nodes.has(selector))nodes.set(selector,element());
    return nodes.get(selector)
  }
  document.parentNode=window;
  document.title='Niko Cruz · Software engineer';
  document.body=element();document.documentElement=element();
  document.activeElement=element();
  document.querySelector=q;
  document.getElementById=id=>q('#'+id);
  const films=[];
  document.createElement=tag=>{
    const el=element();
    if(tag==='button'||tag==='a')buttons.push(el);
    if(tag==='video')films.push(Object.assign(el,{readyState:4,currentTime:0,play:async function(){this.paused=false},pause(){this.paused=true}}));
    if(tag==='canvas')el.getContext=()=>({putImageData(){}});
    return el
  };
  document.createDocumentFragment=()=>Object.assign(element(),{fragment:true});
  const panel=q('#panel');
  let opens=0;
  panel.showModal=()=>{panel.open=true;opens++};
  panel.close=()=>panel.open=false;
  const photos=q('#photos'),images=[],items=runInNewContext(itemSource);
  for(const [key,album] of Object.entries(albums))items[key].album=album;
  photos.append(...['.photo-close','.photo-stage','.photo-next','.photo-prev','.photo-strip'].map(q));
  photos.showModal=()=>{photos.open=true};
  photos.close=()=>{photos.open=false;emit(photos,'close')};
  let frame=null;
  const scene={available:true,begin(){return this.available},draw(model,x,y,size,yaw){this.yaw=yaw;this.model=model}};
  runInNewContext(source,{
    document,window,innerWidth:phone?390:1280,innerHeight:800,performance:{now:()=>Date.now()},setTimeout,clearTimeout,
    matchMedia:query=>Object.assign(new EventTarget(),{matches:query.includes('reduced-motion')?reduce:phone}),
    ResizeObserver:class{observe(){}},
    items,Image:function(){const img=element();images.push(img);return img},motion,contributions:{refresh(){},start(){}},
    ...(models?{accessories:{},minis:{},portraits:{}}:{}),surface:()=>scene,location,navigator:{clipboard},
    requestAnimationFrame(fn){assert.equal(frame,null);frame=fn;return 1},
    cancelAnimationFrame(){frame=null},...runtime
  });
  if(models||path||session)emit(document,'DOMContentLoaded');
  const touches=new Map();
  function finger(target,type,x=100,y=100,id=1){
    const point={clientX:x,clientY:y,identifier:id,button:0};
    if(type==='down'||type==='move')touches.set(id,point);else touches.delete(id);
    const pointer=emit(target,'pointer'+type,{...point,pointerId:id,pointerType:'touch',isPrimary:id===1});
    const legacy={down:'start',move:'move',up:'end',cancel:'cancel'}[type];
    const touch=emit(target,'touch'+legacy,{touches:[...touches.values()],changedTouches:[point]});
    return !pointer.defaultPrevented&&!touch.defaultPrevented
  }
  return {
    tile:(key,mode='tile')=>buttons.findLast(b=>b.className===mode&&b.dataset.key===key),
    key:key=>emit(document.activeElement,'keydown',{key}),
    hover:target=>emit(target,'pointermove',{pointerType:'mouse',clientX:25,clientY:50}),
    click(target,detail=1){
      if(detail&&!emit(target,'mousedown',{detail}).defaultPrevented)target.focus();
      const event=emit(target,'click',{detail});
      if(!event.defaultPrevented)target.onclick?.(event)
    },
    selected:()=>buttons.findLast(b=>b.classList.contains('current')&&b.className===(q('#shelf').hidden?'list-line':'tile')).dataset.key,
    focus:()=>document.activeElement,opens:()=>opens,advance:ms=>t.mock.timers.tick(ms),
    action:name=>q('#actions').children.find(b=>b.textContent===name),
    reload:()=>shelf(t,{phone,reduce,runtime,models,clipboard,capacity,ignoreOutOfRange,albums,session:{entries,index}}),
    photos,images,photoLink:()=>q('#details').children[0],
    finger,panel,area:q('#shelf'),emit,document,films,scene,window,q,history,location,items,
    tick(ms){t.mock.timers.tick(ms);const fn=frame;frame=null;fn(Date.now())}
  }
}

// Drive the real viewer clock and meshes. Capture only detail draw calls.
function catViewer(t){
  const code=['models','trinkets','motion'].map(n=>readFileSync('public/'+n+'.js','utf8')).join('\n');
  const scene=runInNewContext(code+'\n;({motion,minis,portraits,accessories})',{atob});
  const preference=Object.assign(new EventTarget(),{matches:false}),frames=[];
  let next;
  const s=shelf(t,{runtime:{
    ...scene,location:{hash:''},contributions:{start(){}},
    matchMedia:query=>query.includes('reduced-motion')?preference:{matches:false},
    requestAnimationFrame:fn=>{next=fn;return 1},cancelAnimationFrame:()=>{next=null},
    surface:canvas=>({begin:()=>true,draw(model,x,y,size,yaw){
      if(canvas.id!=='motion')frames.push({yaw,posed:!!model.pose,
        yuzu:model.geo[0].pos[0].slice(),boh:model.geo[528].pos[0].slice()})
    }})
  }});
  s.emit(s.document,'DOMContentLoaded');
  s.click(s.tile('loCats'));
  const [hi,reply]=s.panel.querySelector('#actions').children;
  const viewer=s.panel.querySelector('.viewer');
  viewer.setPointerCapture=()=>{};
  function frame(ms){
    s.advance(ms);
    const fn=next;next=null;fn?.(Date.now());
    return frames.at(-1)
  }
  return {...s,preference,frames,hi,reply,viewer,frame}
}

test('at four fps a full half-turn leaves time for both cats before the cooldown expires',t=>{
  const {hi,reply,viewer,emit,frame}=catViewer(t);
  emit(viewer,'pointerdown',{isPrimary:true,button:0,pointerId:1,clientX:0});
  emit(viewer,'pointermove',{pointerId:1,clientX:viewer.clientWidth*180/305});
  emit(viewer,'lostpointercapture',{pointerId:1});
  hi.onclick();
  const frames=Array.from({length:13},()=>frame(250));
  assert.ok(Math.abs(frames[0].yaw)>90&&Math.abs(frames[0].yaw)<181);
  assert.notDeepEqual(frames[5].yuzu,frames[0].yuzu);
  assert.deepEqual(frames[5].boh,frames[0].boh);
  assert.deepEqual(frames[9].yuzu,frames[0].yuzu);
  assert.notDeepEqual(frames[9].boh,frames[0].boh);
  assert.ok(!frames.at(-1).posed&&reply.textContent);
  frame(750);
  assert.equal(reply.textContent,'');
});

test('a drag clears the reply, holds yaw still and lets the head settle under the pointer',t=>{
  const {hi,reply,viewer,emit,frames,frame}=catViewer(t);
  hi.onclick();
  const tilted=frame(560);
  emit(viewer,'pointerdown',{isPrimary:true,button:0,pointerId:1,clientX:0});
  emit(viewer,'pointermove',{pointerId:1,clientX:70});
  assert.equal(reply.textContent,'');
  const moved=frames.at(-1);
  assert.notEqual(moved.yaw,tilted.yaw);
  assert.deepEqual(moved.yuzu,tilted.yuzu);
  assert.notDeepEqual(frame(75).yuzu,tilted.yuzu);
  assert.equal(frame(75).yaw,moved.yaw);
  assert.deepEqual(frames.at(-1).yuzu,frames[0].yuzu);
});

test('returning with reduced motion redraws the neutral cats once, even after hiding mid-blink',t=>{
  const {hi,reply,key,emit,document,preference,frames,frame}=catViewer(t);
  hi.onclick();
  assert.ok(frame(560).posed);
  key('ArrowLeft');
  assert.equal(reply.textContent,'');
  assert.ok(frames.at(-1).posed);
  document.hidden=true;emit(document,'visibilitychange');
  preference.matches=true;emit(preference,'change');
  const count=frames.length;
  document.hidden=false;emit(document,'visibilitychange');
  assert.ok(!frame(500).posed);
  assert.equal(frames.length,count+1);
  hi.onclick();
  assert.match(reply.textContent,/Yuzu.*Boh Boh/);
  frame(500);
  assert.equal(frames.length,count+1);
});

test('keyboard activation follows focus across hover and returns to the same tile or list row',t=>{
  const s=shelf(t);
  s.key('ArrowRight');
  for(const mode of ['tile','list-line']){
    if(mode==='list-line')s.key('i');
    const cats=s.tile('loCats',mode);
    assert.ok(s.focus()===cats);
    s.hover(s.tile('contact',mode));
    assert.equal(s.selected(),'contact');
    s.key(mode==='tile'?'Enter':' ');
    assert.equal(s.panel.dataset.key,'loCats');
    s.key('Escape');
    assert.ok(s.focus()===cats);
    assert.equal(s.selected(),'loCats');
  }
  s.key('Escape');
  s.hover(s.tile('contact'));
  s.key('ArrowRight');
  assert.ok(s.focus()===s.tile('github'));
});

for(const reduce of [false,true])test('tap opens once and a 295 ms hold only previews, reduced motion '+reduce,t=>{
  const s=shelf(t,{phone:true,reduce}),cats=s.tile('loCats'),first=s.focus();
  s.finger(cats,'down');
  s.advance(294);
  assert.equal(s.selected(),'loBust');
  s.advance(1);
  assert.equal(s.selected(),'loCats');
  assert.equal(cats.classList.contains('perform'),!reduce);
  s.finger(cats,'up');
  s.click(cats);
  assert.equal(s.opens(),0);
  assert.ok(s.focus()===first);
  s.finger(cats,'down');
  s.finger(cats,'move',106,108);
  s.advance(350);
  s.finger(cats,'move',22);
  s.finger(cats,'up',22);
  s.click(cats);
  assert.equal(s.opens(),0);
  assert.equal(s.selected(),'loCats');
  s.finger(cats,'down');
  s.advance(80);
  s.finger(cats,'up');
  s.click(cats);
  assert.equal(s.opens(),1);
  s.key('Escape');
  assert.ok(s.focus()===cats);
});

test('one horizontal swipe steps once, a short scrub cannot tap, and vertical movement stays native',t=>{
  const s=shelf(t),cats=s.tile('loCats');
  s.finger(cats,'down');
  s.finger(cats,'move',120);
  s.advance(350);
  s.finger(cats,'move',150);
  s.finger(cats,'up',170);
  s.click(cats);
  assert.equal(s.selected(),'loCats');
  assert.ok(s.focus()===cats);
  assert.equal(s.opens(),0);
  for(const [x,y] of [[84,100],[150,185]]){
    s.finger(cats,'down');
    assert.ok(s.finger(cats,'move',x,y));
    assert.ok(s.finger(cats,'up',x,y));
    s.click(cats);
    assert.equal(s.opens(),0);
    assert.equal(s.selected(),'loCats');
  }
  s.key('d');
  assert.equal(s.selected(),'github');
});

test('multiple fingers, cancellation and scroll discard a pending hold and any follow-up click',t=>{
  const s=shelf(t,{phone:true}),cats=s.tile('loCats'),first=s.focus();
  for(const reason of ['pinch','outside','cancel','scroll','lostpointercapture']){
    const second=reason==='pinch'?s.tile('loBust'):reason==='outside'?first:null;
    s.finger(cats,'down');
    if(second)assert.ok(s.finger(second,'down',40,100,2));
    if(reason==='lostpointercapture')s.emit(cats,reason,{pointerId:1});
    if(reason==='scroll')s.emit(s.area,'scroll');
    if(reason==='cancel')s.finger(cats,'cancel');
    s.advance(400);
    if(second)s.finger(second,'up',40,100,2);
    if(reason!=='cancel')s.finger(cats,'up',170);
    s.click(cats);
    assert.equal(s.opens(),0,reason);
    assert.equal(s.selected(),'loBust',reason);
    assert.ok(s.focus()===first,reason);
  }
  s.click(cats,0);
  assert.equal(s.opens(),1,'assistive activation remains available');
  s.key('Escape');
  for(const pointerType of ['mouse','pen']){
    s.finger(cats,'down');
    s.finger(cats,'cancel');
    s.emit(cats,'pointerdown',{pointerType,pointerId:3,isPrimary:true});
    s.emit(cats,'pointerup',{pointerType,pointerId:3,isPrimary:true});
    s.click(cats);
    assert.ok(s.panel.open,pointerType);
    s.key('Escape');
  }
});

test('a hovered item can stay visible while the keyboard target scrolls away',t=>{
  const s=shelf(t,{phone:true});
  s.key('ArrowRight');
  const cats=s.tile('loCats');
  s.hover(s.tile('meta'));
  s.area.scrollTop=360;s.emit(s.area,'scroll');
  assert.equal(s.selected(),'meta');
  assert.ok(s.focus()===cats);
  s.key('Enter');
  assert.equal(s.panel.dataset.key,'loCats');
  assert.equal(s.area.scrollTop,0);
  s.advance(320);
  s.area.scrollTop=360;s.emit(s.area,'scroll');
  s.key('Escape');
  assert.ok(s.focus()===cats);
  assert.equal(s.area.scrollTop,0);

  s.key('i');
  const row=s.tile('loCats','list-line'),show=t.mock.method(row,'scrollIntoView');
  s.hover(s.tile('meta','list-line'));
  s.key('Enter');
  assert.equal(s.panel.dataset.key,'loCats');
  assert.equal(show.mock.callCount(),1);
  assert.equal(show.mock.calls[0].arguments[0].block,'nearest');
  s.key('Escape');
  assert.ok(s.focus()===row);
  assert.equal(show.mock.callCount(),2);
});

test('a confirmed hold moves existing swipe focus before the next Enter',t=>{
  const s=shelf(t,{phone:true}),cats=s.tile('loCats'),about=s.tile('loBust');
  s.finger(cats,'down');
  s.finger(cats,'up',160);
  assert.ok(s.focus()===cats);
  s.finger(about,'down');
  s.advance(295);
  s.finger(about,'up');
  s.click(about);
  assert.equal(s.opens(),0);
  assert.ok(s.focus()===about);
  s.key('Enter');
  assert.equal(s.panel.dataset.key,'loBust');
});

test('a delayed cat film cues the live portrait, and wheel input releases it without moving focus',t=>{
  const rigs=['models','motion'].map(file=>readFileSync('public/'+file+'.js','utf8')).join('\n');
  const motion=runInNewContext(rigs+'\nmotion',{atob});
  motion.cue=()=>-1; // Leave unrelated tiles on their posters.
  const draw=t.mock.method(motion,'animate');
  let next;
  const s=shelf(t,{runtime:{motion,surface:()=>null,navigator:{},location:{},contributions:{start(){}},
    requestAnimationFrame:fn=>{next=fn;return 1},
    ImageData:class{},accessories:{},minis:{},portraits:{}}});
  s.emit(s.document,'DOMContentLoaded');
  function frame(ms){
    s.advance(ms);
    const fn=next;next=null;fn(Date.now())
  }
  s.area.getBoundingClientRect=()=>({left:0,top:110,width:1080,height:540});
  const focus=s.focus(),playing=key=>s.tile(key).classList.contains('playing');
  frame(1);
  const [niko,cats]=s.films;
  cats.currentTime=6.4;frame(6200);frame(50);frame(50);
  assert.ok(playing('loBust')&&playing('loCats'));
  assert.equal(draw.mock.callCount(),0);
  cats.currentTime=7.82;frame(1000);
  cats.currentTime=7.86;frame(30);
  niko.currentTime=3.2;frame(16);
  assert.ok(!playing('loBust')&&playing('loCats'));
  const [portrait,,,,time]=draw.mock.calls[0].arguments;
  assert.equal(time,niko.currentTime);
  assert.ok(portrait.glance&&portrait.watch>0);
  for(let i=0;i<12;i++)frame(16);
  const before=portrait.watch;
  s.emit(s.area,'wheel');frame(16);
  assert.ok(!portrait.glance&&portrait.watch>0&&portrait.watch<before);
  for(let i=0;i<24;i++)frame(50);
  assert.ok(playing('loBust')&&playing('loCats'));
  assert.equal(s.selected(),'loBust');
  assert.equal(s.focus(),focus);
  assert.equal(s.area.scrollTop,0);
  assert.equal(s.opens(),0)
});

test('only the paper can be pulled, with an immediate button alternative under reduced motion',t=>{
  const s=shelf(t,{phone:true,reduce:true,models:true});
  const viewer=s.q('.viewer'),paper=viewer.children[0],parts=viewer.nextElementSibling;
  s.click(s.tile('contact'));
  const button=parts.children[0],tucked=s.scene.model.lift;
  assert.equal(parts.hidden,false);
  assert.equal(s.q('#actions').children[0].href,'mailto:hi@nikocruz.com');
  s.finger(viewer,'down');
  assert.ok(s.finger(viewer,'move',100,0),'native vertical scroll stays available');
  s.finger(viewer,'up',100,0);
  assert.equal(s.scene.model.lift,tucked);
  s.finger(paper,'down');
  s.finger(viewer,'move',100,50);
  assert.ok(s.scene.model.lift>tucked);
  s.finger(viewer,'cancel');
  assert.equal(s.scene.model.lift,tucked);
  s.finger(paper,'down');
  s.finger(viewer,'up',100,5);
  assert.equal(button.textContent,'Put letter back');
  assert.ok(s.scene.model.lift>tucked);
  button.focus();
  assert.equal(s.key('Enter').defaultPrevented,false);
  s.click(button,0);
  assert.equal(s.scene.model.lift,tucked);
  assert.equal(button.textContent,'Pull letter out');
  assert.equal(s.focus(),button);
  const yaw=s.scene.yaw;
  s.finger(paper,'down');
  s.finger(viewer,'move',135,96);
  s.finger(viewer,'up',136,0);
  assert.notEqual(s.scene.yaw,yaw);
  assert.equal(s.scene.model.lift,tucked,'an initial horizontal turn locks the gesture');
});

test('taps pick cards, rotation and cancellation cannot pick, and links still switch panels',t=>{
  const s=shelf(t,{phone:true,reduce:true,models:true});
  s.click(s.tile('boris'));
  const viewer=s.q('.viewer'),parts=viewer.nextElementSibling;
  const pressed=()=>parts.children.filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.textContent);
  s.finger(viewer,'down',25,50);
  s.finger(viewer,'up',25,50);
  assert.deepEqual(pressed(),['Seraphine']);
  s.finger(viewer,'down',50,50);
  s.finger(viewer,'move',70,48);
  s.finger(viewer,'up',50,50);
  s.finger(viewer,'down',75,50);
  s.emit(viewer,'lostpointercapture',{pointerId:1});
  s.finger(viewer,'up',75,50);
  assert.deepEqual(pressed(),['Seraphine']);
  s.click(parts.children[1],0);
  assert.deepEqual(pressed(),['Ahri']);
  const yaw=s.scene.yaw;
  s.key('ArrowLeft');
  assert.notEqual(s.scene.yaw,yaw);
  s.click(parts.children[1],0);
  assert.deepEqual(pressed(),[]);
  const [project,github]=s.q('#actions').children;
  assert.equal(github.href,'https://github.com/TheCruzControll');
  s.click(project);
  assert.equal(s.panel.dataset.key,'lift');
  assert.ok(parts.hidden);
  s.key('Escape');
  assert.equal(s.focus(),s.tile('boris'));
});

test('the shared clock settles the letter and a static fallback hides unusable controls',t=>{
  const s=shelf(t,{models:true});
  s.key('i');
  s.click(s.tile('contact','list-line'));
  const viewer=s.q('.viewer'),parts=viewer.nextElementSibling;
  const initial=s.scene.model.lift,liveLabel=viewer.getAttribute('aria-label');
  s.click(parts.children[0]);
  s.tick(40);
  const halfway=s.scene.model.lift;
  assert.ok(halfway>initial);
  for(let i=0;i<8;i++)s.tick(100);
  assert.ok(s.scene.model.lift>halfway);
  s.scene.available=false;
  s.emit(s.window,'resize');
  assert.ok(parts.hidden&&viewer.children[0].hidden&&!s.q('#fallback').hidden);
  assert.equal(s.q('#fallback').src,'posters/contact.png');
  assert.equal(viewer.getAttribute('aria-label'),'Get in touch');
  s.scene.available=true;
  s.emit(s.window,'resize');
  assert.ok(!parts.hidden&&s.q('#fallback').hidden);
  assert.equal(viewer.getAttribute('aria-label'),liveLabel);
});

test('a partial pull settles on return if motion was reduced while the tab was hidden',t=>{
  const preference=Object.assign(new EventTarget(),{matches:false});
  const s=shelf(t,{models:true,runtime:{
    matchMedia:query=>query.includes('reduced-motion')?preference:{matches:false}
  }});
  s.key('i');
  s.click(s.tile('contact','list-line'));
  s.click(s.q('.viewer').nextElementSibling.children[0]);
  s.tick(40);
  const halfway=s.scene.model.lift;
  const draw=t.mock.method(s.scene,'draw');
  s.document.hidden=true;s.emit(s.document,'visibilitychange');
  preference.matches=true;s.emit(preference,'change');
  assert.equal(draw.mock.callCount(),0);
  s.document.hidden=false;s.emit(s.document,'visibilitychange');
  assert.equal(draw.mock.callCount(),1);
  assert.ok(s.scene.model.lift>halfway);
});

for(const phone of [false,true])for(const mode of ['live','reduced motion','static poster']){
  test(`every object opens and returns focus by ${phone?'touch':'keyboard'} with ${mode}`,t=>{
    const poster=mode==='static poster';
    const s=shelf(t,{models:true,phone,reduce:mode==='reduced motion'});
    s.scene.available=!poster;
    const viewer=s.q('.viewer'),parts=viewer.nextElementSibling;
    const capture=t.mock.method(viewer,'setPointerCapture');
    for(const [key,{title}] of Object.entries(s.items)){
      const tile=s.tile(key);
      if(phone){
        s.finger(tile,'down');s.finger(tile,'up');s.click(tile)
      }else{
        tile.focus();s.key('Enter')
      }
      assert.ok(s.panel.open&&s.panel.dataset.key===key,key);
      assert.ok(s.focus()===s.q('#close'),key);
      assert.equal(parts.hidden,poster||!['contact','boris'].includes(key),key);
      assert.equal(s.q('#fallback').hidden,!poster,key);
      const label=viewer.getAttribute('aria-label');
      if(poster)assert.equal(label,title,key);
      else{
        assert.ok(label.startsWith(title),key);
        assert.match(label,/drag/i,key);
        assert.match(label,/left.*right.*arrow keys/i,key);
      }

      const start=s.scene.yaw;
      if(phone){
        s.finger(viewer,'down');
        s.finger(viewer,'move',160);
        s.finger(viewer,'up',160);
        if(poster)assert.equal(capture.mock.callCount(),0,key);
        else assert.ok(s.scene.yaw>start,key);
      }else{
        assert.equal(s.key('ArrowRight').defaultPrevented,!poster,key);
        const right=s.scene.yaw;
        assert.equal(s.key('ArrowLeft').defaultPrevented,!poster,key);
        if(!poster)assert.ok(right>start&&s.scene.yaw<right,key);
      }
      s.key('Escape');
      assert.ok(!s.panel.open&&s.focus()===tile,key);
    }
  })
}

test('only opted-in projects offer native story links and retain their existing actions',t=>{
  const s=shelf(t);
  s.items.lift.story=true;
  s.items.boris.story=false;
  s.click(s.tile('lift'));
  const link=s.action('Read the case study');
  assert.equal(link.href,'/projects/performance-coach/story');
  assert.equal(s.emit(link,'click',{ctrlKey:true}).defaultPrevented,false);
  assert.ok(s.action('Copy link'));
  s.click(s.action('Boris'));
  assert.equal(s.action('Read the case study'),undefined);
});

test('keyboard and project links create one entry per visit. Back and Forward preserve the opener',t=>{
  const s=shelf(t,{phone:true}),boris=s.tile('boris');
  s.key('End');s.key('Enter');
  assert.equal(s.location.hash,'#boris');
  assert.equal(s.document.title,'Boris · Niko Cruz');
  assert.equal(s.history.length,2);
  const link=s.action('Performance Coach');
  assert.equal(link.href,'#performance-coach');
  assert.equal(s.emit(link,'click',{ctrlKey:true}).defaultPrevented,false);
  assert.equal(s.history.length,2);
  s.click(link);
  assert.equal(s.location.hash,'#performance-coach');
  assert.equal(s.action('View source').href,'https://github.com/TheCruzControll/performance-coach');
  assert.equal(s.history.length,3);
  assert.equal(s.opens(),1);
  s.history.go(-1);
  assert.equal(s.panel.dataset.key,'boris');
  assert.equal(s.action('GitHub').href,'https://github.com/TheCruzControll');
  assert.ok(s.focus()===s.q('#close'));
  s.history.go(-1);
  assert.equal(s.panel.open,false);
  assert.equal(s.location.hash,'');
  assert.equal(s.document.title,'Niko Cruz · Software engineer');
  assert.ok(s.focus()===boris);
  assert.equal(s.selected(),'boris');
  assert.equal(s.area.scrollTop,360);
  s.history.go(1);
  assert.equal(s.panel.dataset.key,'boris');
  s.history.go(1);
  assert.equal(s.panel.dataset.key,'lift');
  s.key('Escape');
  assert.equal(s.panel.open,false);
  assert.equal(s.location.hash,'');
  assert.ok(s.focus()===boris);
  assert.equal(s.history.length,3);
});

test('the projects bookmark and a project tap return to the correct list row',t=>{
  const s=shelf(t,{phone:true,reduce:true,path:'#projects'});
  const row=s.tile('boris','list-line');
  assert.equal(row.href,'#boris');
  assert.equal(s.selected(),'lift');
  s.finger(row,'down');s.finger(row,'up');s.click(row);
  assert.equal(s.location.hash,'#boris');
  s.click(s.action('Performance Coach'));
  s.emit(s.panel,'cancel');
  assert.equal(s.location.hash,'#projects');
  assert.ok(s.focus()===row);
  assert.equal(s.selected(),'boris');
  s.key('Escape');
  assert.equal(s.location.hash,'');
  assert.ok(s.focus()===s.tile('boris'));
  s.history.go(1);
  assert.equal(s.panel.dataset.key,'boris');
  s.history.go(-1);
  assert.ok(s.focus()===s.tile('boris','list-line'));
});

test('reload preserves the original list row when the route began at About → My work',t=>{
  const s=shelf(t,{phone:true,path:'#about'});
  s.action('My work').onclick();
  assert.equal(s.location.hash,'');
  s.click(s.tile('lift','list-line'));
  s.click(s.action('Boris'));
  const r=s.reload();
  assert.equal(r.history.length,3);
  assert.equal(r.panel.dataset.key,'boris');
  r.history.go(-1);
  assert.equal(r.panel.dataset.key,'lift');
  r.history.go(-1);
  assert.equal(r.panel.open,false);
  assert.ok(r.focus()===r.tile('lift','list-line'));
  const list=r.reload();
  assert.ok(list.focus()===list.tile('lift','list-line'));
  list.history.go(1);
  assert.equal(list.panel.dataset.key,'lift');
});

test('switching views after closing a project updates reload without rewriting Forward',t=>{
  const s=shelf(t,{reduce:true});
  s.key('i');
  s.click(s.tile('boris','list-line'));
  const project=s.history.state;
  s.key('Escape');s.key('Escape');
  const models=s.reload();
  assert.ok(!models.area.hidden);
  assert.ok(models.focus()===models.tile('boris'));
  models.key('ArrowLeft');models.key('i');
  const list=models.reload();
  assert.ok(list.area.hidden);
  assert.ok(list.focus()===list.tile('lift','list-line'));
  list.history.go(1);
  assert.equal(list.panel.dataset.key,'boris');
  assert.deepEqual(list.history.state,project);
});

for(const back of [false,true])test('Close still works when the browser evicts the original shelf, Back '+back,t=>{
  const s=shelf(t,{capacity:4,reduce:true});
  s.click(s.tile('boris'));
  for(const label of ['Performance Coach','Boris','Performance Coach'])s.click(s.action(label));
  if(back)s.history.go(-1);
  s.key('Escape');
  assert.equal(s.location.hash,'');
  assert.equal(s.panel.open,false);
  assert.ok(s.focus()===s.tile('boris'));
  s.click(s.tile('lift'));
  assert.equal(s.location.hash,'#performance-coach');
  s.key('Escape');
  assert.equal(s.panel.open,false);
});

for(const [hash,key] of [['#performance-coach','lift'],['#boris','boris'],['#about','loBust'],['#contact','contact']]){
  test('direct '+hash+' opens from a poster and never needs a previous page',t=>{
    const s=shelf(t,{path:'?ref=shared'+hash,phone:true});
    assert.equal(s.panel.open,true);
    assert.equal(s.panel.dataset.key,key);
    assert.ok(s.focus()===s.q('#close'));
    assert.equal(s.history.length,1);
    assert.equal(s.q('#fallback').hidden,false);
    s.q('#close').onclick();
    assert.equal(s.location.href,'https://nikocruz.com/?ref=shared');
    assert.ok(s.focus()===s.tile(key));
    assert.equal(s.history.length,1);
  });
}

test('share a clean address and leave a chain that began at a direct project link',async t=>{
  const urls=[];
  const s=shelf(t,{path:'?ref=shared#performance-coach',clipboard:{writeText:async url=>urls.push(url)}});
  await s.action('Copy link').onclick();
  assert.ok(s.action('Copied'));
  s.click(s.action('Boris'));
  await s.action('Copy link').onclick();
  assert.deepEqual(urls,['https://nikocruz.com/#performance-coach','https://nikocruz.com/#boris']);
  s.emit(s.panel,'click');
  assert.equal(s.location.href,'https://nikocruz.com/?ref=shared');
  assert.equal(s.panel.open,false);
  assert.ok(s.focus()===s.tile('lift'));
  assert.equal(s.history.length,2);
});

test('visitors without clipboard access can select the link',async t=>{
  const s=shelf(t,{path:'#boris',clipboard:{writeText:async()=>{throw new Error('denied')}}});
  await s.action('Copy link').onclick();
  assert.equal(s.focus().value,'https://nikocruz.com/#boris');
  assert.ok(s.focus().readOnly&&s.focus().selected);
  assert.equal(s.history.length,1);
});

test('native text selection in the project URL leaves the model still and Escape still closes',async t=>{
  const s=shelf(t,{path:'#boris',models:true,reduce:true,clipboard:{writeText:async()=>{throw new Error('denied')}}});
  await s.action('Copy link').onclick();
  const yaw=s.scene.yaw;
  for(const key of ['ArrowLeft','ArrowRight','a','d']){
    const event=s.emit(s.focus(),'keydown',{key,shiftKey:true});
    assert.equal(event.defaultPrevented,false);
    assert.equal(s.scene.yaw,yaw);
  }
  s.key('Escape');
  assert.equal(s.panel.open,false);
  assert.ok(s.focus()===s.tile('boris'));
});

test('Forward during the exit animation cannot be undone by a stale close',async t=>{
  const s=shelf(t);
  const animation=Promise.withResolvers();
  s.q('.glass').getAnimations=()=>[{animationName:'put-away',finished:animation.promise}];
  s.click(s.tile('lift'));
  s.history.go(-1);
  assert.ok(s.panel.classList.contains('closing'));
  s.history.go(1);
  animation.resolve();await animation.promise;
  assert.equal(s.panel.open,true);
  assert.equal(s.panel.dataset.key,'lift');
  assert.ok(!s.panel.classList.contains('closing'));
  assert.ok(s.focus()===s.q('#close'));
});

test('Escape after Back and reload recovers when a capped browser silently drops the traversal',t=>{
  const s=shelf(t,{capacity:4,reduce:true,ignoreOutOfRange:true});
  s.click(s.tile('boris'));
  for(const label of ['Performance Coach','Boris','Performance Coach'])s.click(s.action(label));
  s.history.go(-1);
  const r=s.reload();
  r.key('Escape');
  r.advance(1000);
  assert.equal(r.location.hash,'');
  assert.equal(r.panel.open,false);
  assert.ok(r.focus()===r.tile('boris'));
  r.click(r.tile('lift'));
  assert.equal(r.location.hash,'#performance-coach');
});

test('a photo freezes the underlying scene until dismissal without catching up the spin',t=>{
  const s=catViewer(t);
  const pose=s.frame(25),count=s.frames.length;
  const photos=s.q('#photos');
  photos.open=true;
  for(let i=0;i<60;i++)s.frame(16);
  assert.equal(s.frames.length,count);
  s.emit(photos,'close'); // A late event after reopening must not wake the scene.
  s.frame(16);
  assert.equal(s.frames.length,count);
  photos.open=false;
  s.emit(photos,'close');
  const resumed=s.frame(16);
  assert.equal(s.frames.length,count+1);
  assert.ok(resumed.yaw>pose.yaw&&resumed.yaw-pose.yaw<1);
});

test('idle movies pause at the first phone row boundary and under photos',t=>{
  const s=shelf(t,{models:true,phone:true,runtime:{surface:()=>null,ImageData:class{}}});
  s.tick(16);
  assert.equal(s.films.length,2);
  s.area.scrollTop=180;s.tick(16);
  assert.ok(s.films.every(film=>film.paused));
  s.area.scrollTop=179;s.tick(16);
  assert.ok(s.films.every(film=>!film.paused));
  const photos=s.q('#photos');
  photos.open=true;s.tick(16);
  assert.ok(s.films.every(film=>film.paused));
  s.document.hidden=true;
  photos.open=false;s.emit(photos,'close');
  assert.ok(s.films.every(film=>film.paused));
  s.document.hidden=false;s.emit(s.document,'visibilitychange');
  assert.ok(s.films.every(film=>!film.paused));
});

for(const missing of [undefined,{id:'motion'}]){
  test('missing motion script keeps project links, posters and greetings usable '+(missing?'with a named canvas':'without globals'),t=>{
    const s=shelf(t,{path:'#boris',models:true,runtime:{motion:missing}});
    assert.equal(s.panel.open,true);
    assert.equal(s.q('#fallback').src,'posters/boris.png');
    assert.ok(s.q('#spin').hidden&&s.q('.viewer').nextElementSibling.hidden);
    s.key('Escape');
    assert.equal(s.focus(),s.tile('boris'));
    s.click(s.tile('loCats'));
    const hi=s.action('Say hi');
    s.click(hi);
    s.advance(4000);
    assert.equal(hi.getAttribute('aria-disabled'),undefined);
    s.click(hi);
    s.key('Escape');
    assert.equal(s.focus(),s.tile('loCats'));
  });
}

test('the cat album loads on demand, swipes and keys change one slide without turning the model',t=>{
  const s=shelf(t,{phone:true,reduce:true,models:true});
  s.click(s.tile('loCats'));
  const link=s.photoLink();
  assert.equal(link.href,'#cats/photos/1');
  assert.equal(s.emit(link,'click',{metaKey:true}).defaultPrevented,false);
  assert.equal(s.images.length,0);
  s.key('ArrowLeft');
  const yaw=s.scene.yaw;
  s.q('.glass').scrollTop=28;
  s.click(link);
  const stage=s.q('.photo-stage'),thumbs=s.q('.photo-strip').children;
  assert.ok(s.photos.open&&s.focus()===s.q('.photo-close'));
  assert.equal(s.q('#album-title').textContent,'Boh Boh & Yuzu');
  assert.equal(thumbs.length,14);
  assert.ok(thumbs.every(btn=>btn.children[0].loading==='lazy'));
  assert.deepEqual(s.images.filter(img=>!img.src.includes('/thumb/')).map(img=>img.src),
    ['photos/01.webp','photos/02.webp','photos/14.webp']);
  s.finger(stage,'down',250);s.finger(stage,'move',140);s.finger(stage,'up',100);
  assert.equal(s.location.hash,'#cats/photos/2');
  assert.match(stage.children[0].alt,/Yuzu/);
  assert.equal(stage.children[0].getAttribute('aria-describedby'),undefined);
  assert.match(s.q('#photo-caption').textContent,/sunlight/);
  s.click(thumbs[8]);
  assert.equal(s.location.hash,'#cats/photos/9');
  s.key('End');s.key('ArrowRight');
  assert.ok(s.focus()===thumbs[0]);
  assert.equal(s.location.hash,'#cats/photos/1');
  s.click(s.q('.photo-prev'));
  assert.equal(s.q('.photo-count').textContent,'14 / 14');
  assert.equal(s.history.length,3);
  s.history.go(-1);
  assert.ok(!s.photos.open&&s.panel.open&&s.focus()===link);
  assert.equal(s.location.hash,'#cats');
  assert.equal(s.q('.glass').scrollTop,28);
  assert.equal(s.scene.yaw,yaw);
  s.history.go(1);
  assert.equal(s.location.hash,'#cats/photos/14');
  assert.equal(stage.children[0].src,'photos/14.webp');
  s.key('Escape');
  assert.ok(!s.photos.open&&s.focus()===link);
  s.key('Escape');
  assert.ok(!s.panel.open&&s.focus()===s.tile('loCats'));
});

test('a shared slide opens directly and closes to its detail, even without prior history',t=>{
  const s=shelf(t,{path:'?from=share#cats/photos/7'});
  assert.ok(s.photos.open&&s.focus()===s.q('.photo-close'));
  assert.equal(s.q('.photo-stage').children[0].src,'photos/07.webp');
  s.click(s.q('.photo-next'));
  assert.equal(s.history.length,1);
  s.click(s.q('.photo-close'));
  assert.equal(s.location.href,'https://nikocruz.com/?from=share#cats');
  assert.ok(!s.photos.open&&s.focus()===s.photoLink());
  s.key('Escape');
  assert.equal(s.location.href,'https://nikocruz.com/?from=share');
  assert.ok(s.focus()===s.tile('loCats'));
});

test('Back, Forward and reload preserve the original list and the latest slide',t=>{
  const s=shelf(t,{phone:true,path:'#projects'});
  s.click(s.tile('loCats','list-line'));
  s.click(s.photoLink());s.key('d');
  const r=s.reload();
  assert.equal(r.q('.photo-count').textContent,'2 / 14');
  r.emit(r.photos,'cancel');
  assert.ok(r.focus()===r.photoLink());
  r.history.go(-1);
  assert.equal(r.location.hash,'#projects');
  assert.ok(r.focus()===r.tile('loCats','list-line'));
  r.history.go(2);
  assert.ok(r.photos.open&&r.focus()===r.q('.photo-close'));
  r.emit(r.photos,'click');
  assert.equal(r.location.hash,'#cats');
  assert.ok(r.focus()===r.photoLink());
});

test('only approved slides resolve, and changing objects replaces the strip and clears optional captions',t=>{
  const photo={file:'03.webp',caption:'',alt:'Boh Boh between two monitors.'};
  const albums={
    github:{slug:'test',approved:true,link:'Come see',photos:[photo]},
    contact:{slug:'draft',link:'question',photos:[photo]}
  };
  const s=shelf(t,{path:'#draft/photos/1',albums});
  assert.ok(!s.photos.open&&!s.panel.open);
  s.click(s.tile('contact'));
  assert.ok(!s.photoLink());
  s.key('Escape');
  assert.equal(s.images.length,0);
  s.click(s.tile('loCats'));s.click(s.photoLink());
  s.key('Escape');s.key('Escape');
  s.click(s.tile('github'));s.click(s.photoLink());
  assert.equal(s.location.hash,'#test/photos/1');
  assert.equal(s.q('#album-title').textContent,'GitHub');
  assert.equal(s.q('.photo-strip').children.length,1);
  assert.equal(s.q('.photo-stage').children[0].alt,photo.alt);
  assert.ok(s.q('#photo-caption').hidden);
});

test('Forward during the gallery exit keeps the restored slide and focus',async t=>{
  const s=shelf(t,{path:'#cats'});
  const animation=Promise.withResolvers();
  s.photos.getAnimations=()=>[{animationName:'gallery-out',finished:animation.promise}];
  s.click(s.photoLink());s.key('End');s.key('Escape');
  assert.ok(s.photos.classList.contains('leaving'));
  s.key('Escape');
  assert.equal(s.location.hash,'#cats');
  s.history.go(1);
  animation.resolve();await animation.promise;
  assert.ok(s.photos.open&&s.focus()===s.q('.photo-close'));
  assert.equal(s.q('.photo-count').textContent,'14 / 14');
});

test('a second finger or cancellation discards a swipe on a direct slide',t=>{
  const s=shelf(t,{phone:true,path:'#cats/photos/5'});
  const stage=s.q('.photo-stage');
  s.finger(stage,'down',300);
  s.finger(stage,'move',140);
  s.finger(s.q('.photo-strip'),'down',180,140,2);
  s.finger(stage,'up',100);
  s.finger(s.q('.photo-strip'),'up',180,140,2);
  assert.equal(s.location.hash,'#cats/photos/5');
  assert.equal(stage.children[0].style.transform,'');
  s.finger(stage,'down',280);
  s.finger(stage,'move',120);
  s.finger(stage,'cancel',120);
  assert.equal(stage.children[0].style.transform,'');
  s.finger(stage,'down',280);s.finger(stage,'up',100);
  assert.equal(s.location.hash,'#cats/photos/6');
});
