import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const source=['items','guide','shelf'].map(file=>readFileSync('public/'+file+'.js','utf8')).join('\n');

// Run the shipping handlers against a small, unrendered shelf. A browser can
// emit both pointer and touch events for one finger, then a compatibility click.
function shelf(t,{phone=false,reduce=false}={}){
  t.mock.timers.enable({apis:['setTimeout','Date'],now:0});
  const window=new EventTarget(),document=new EventTarget(),nodes=new Map(),buttons=[];
  function emit(target,type,props={}){
    const event=Object.assign(new Event(type,{cancelable:true}),props);
    Object.defineProperty(event,'target',{value:target});
    for(let node=target;node;node=node.parentNode){
      node.dispatchEvent(event);
      if(type==='focus'||type==='scroll')break;
    }
    return event
  }
  function element(){
    const classes=new Set();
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
      after(){},setAttribute(){},removeAttribute(){},insertAdjacentHTML(){},scrollIntoView(){},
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
  document.body=element();document.documentElement=element();
  document.activeElement=element();
  document.querySelector=q;
  document.createElement=tag=>{const el=element();if(tag==='button')buttons.push(el);return el};
  document.createDocumentFragment=()=>Object.assign(element(),{fragment:true});
  const panel=q('#panel');
  let opens=0;
  panel.showModal=()=>{panel.open=true;opens++};
  panel.close=()=>panel.open=false;
  runInNewContext(source,{
    document,window,innerWidth:phone?390:1280,innerHeight:800,performance:{now:()=>Date.now()},setTimeout,clearTimeout,
    matchMedia:query=>Object.assign(new EventTarget(),{matches:query.includes('reduced-motion')?reduce:phone}),
    ResizeObserver:class{observe(){}},
    gallery:{linkText(){}},motion:{turntable:()=>({})},contributions:{refresh(){}}
  });
  const touches=new Map();
  function finger(target,type,x=100,y=100,id=1){
    const point={clientX:x,clientY:y,identifier:id};
    if(type==='down'||type==='move')touches.set(id,point);else touches.delete(id);
    const pointer=emit(target,'pointer'+type,{...point,pointerId:id,pointerType:'touch',isPrimary:id===1});
    const legacy={down:'start',move:'move',up:'end',cancel:'cancel'}[type];
    const touch=emit(target,'touch'+legacy,{touches:[...touches.values()],changedTouches:[point]});
    return !pointer.defaultPrevented&&!touch.defaultPrevented
  }
  return {
    tile:(key,mode='tile')=>buttons.find(b=>b.className===mode&&b.dataset.key===key),
    key:key=>emit(document.activeElement,'keydown',{key}),
    hover:target=>emit(target,'pointermove',{pointerType:'mouse',clientX:25,clientY:50}),
    click(target,detail=1){
      if(detail&&!emit(target,'mousedown',{detail}).defaultPrevented)target.focus();
      emit(target,'click',{detail})
    },
    selected:()=>buttons.find(b=>b.classList.contains('current')&&b.className===(q('#shelf').hidden?'list-line':'tile')).dataset.key,
    focus:()=>document.activeElement,opens:()=>opens,advance:ms=>t.mock.timers.tick(ms),
    finger,panel,area:q('#shelf'),emit
  }
}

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
