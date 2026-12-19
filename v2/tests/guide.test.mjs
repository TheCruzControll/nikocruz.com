import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

function shelf(t,{compact=false,coarse=false,ready=true}={}){
  t.mock.timers.enable({apis:['setTimeout','Date'],now:0});
  const classes=new Set();
  const bubble={classList:{contains:k=>classes.has(k),add:k=>classes.add(k),remove:k=>classes.delete(k)},
    offsetWidth:180,offsetHeight:60,style:{},setAttribute(){}};
  const document=Object.assign(new EventTarget(),{
    createElement:()=>bubble,body:{append(){}},documentElement:new EventTarget(),
    querySelector:()=>({getBoundingClientRect:()=>({bottom:110})})
  });
  const window=new EventTarget(),reduce=new EventTarget();
  const guide=runInNewContext(readFileSync('public/guide.js','utf8')+'\nportraitGuide',{
    document,window,innerWidth:1300,innerHeight:800,
    performance:{now:()=>Date.now()},setTimeout,clearTimeout,
    requestAnimationFrame:fn=>fn(),matchMedia:query=>({matches:query==='(pointer:coarse)'&&coarse})
  });
  const area=Object.assign(new EventTarget(),{ready,scrollTop:0,getBoundingClientRect:()=>({top:145,left:50,height:550})});
  const portrait={x:145,y:90,size:150,k:'loBust',zoom:0,force:0,active:0,held:0,lookX:0,lookY:0};
  const controller=guide({area,portrait,reduce,phone:{matches:compact},available:()=>!area.hidden,modelsReady:()=>area.ready});
  const input=(type,data={})=>document.dispatchEvent(Object.assign(new Event(type),data));
  const move=x=>input('pointermove',{clientX:x,clientY:350,pointerType:'mouse'});
  const tip=()=>classes.has('talking')?bubble.textContent:'';
  const advance=ms=>{t.mock.timers.tick(ms);controller.aim(Date.now())};
  return {controller,portrait,document,window,area,reduce,input,move,tip,advance}
}

test('hover defers a tip, preserves its text and never exceeds three offers',t=>{
  const {advance,move,tip,input,portrait,area}=shelf(t);
  advance(4500);move(140);
  advance(4999);assert.ok(!tip());
  advance(1);assert.match(tip(),/Click/);
  const first=tip();
  advance(15000);move(1000);advance(16);
  assert.ok(portrait.tracking&&portrait.aimX>0);
  input('keydown',{key:'Shift'});advance(15000);assert.equal(tip(),first);
  input('click');assert.ok(!tip());
  advance(4999);assert.ok(!tip());
  advance(1);assert.match(tip(),/arrow keys/);
  input('keydown',{key:'ArrowRight'});assert.ok(!tip());
  advance(5000);assert.match(tip(),/Yuzu/);
  area.dispatchEvent(new Event('scroll'));assert.ok(!tip());
  advance(5000);move(200);advance(30000);assert.ok(!tip());
});

test('skip mastered controls and the cats, even if no tip has appeared yet',t=>{
  const {advance,tip,controller}=shelf(t);
  controller.learn('keys');controller.opened('loCats');controller.returned();
  advance(4999);assert.ok(!tip());
  advance(1);assert.match(tip(),/Drag/);
  controller.opened('meta');controller.learn('spin');controller.returned();
  advance(15000);assert.ok(!tip());
});

test('suggest the album after two different visits, then skip spinning after a drag',t=>{
  const {advance,tip,controller}=shelf(t);
  controller.opened('github');controller.opened('contact');controller.returned();
  advance(5000);assert.match(tip(),/Yuzu/);
  controller.opened('loCats');controller.learn('spin');controller.returned();
  advance(5000);assert.match(tip(),/arrow keys/);
});

test('touch hints wait for release, stay quiet on blur and skip a learned swipe',t=>{
  const {input,window,advance,tip,controller}=shelf(t,{compact:true});
  input('pointerdown',{pointerType:'touch'});advance(7000);assert.ok(!tip());
  input('pointerup');advance(5000);assert.match(tip(),/Tap/);
  window.dispatchEvent(new Event('blur'));advance(6000);assert.ok(!tip());
  controller.learn('swipe');
  window.dispatchEvent(new Event('focus'));advance(4999);assert.ok(!tip());
  advance(1);assert.match(tip(),/Yuzu/);
  input('pointerdown',{pointerType:'touch'});assert.ok(!tip());
});

for(const coarse of [false,true])test('primary pointer chooses the hints on a '+(coarse?'wide touch screen':'narrow desktop'),t=>{
  const {advance,tip,input}=shelf(t,{compact:!coarse,coarse});
  advance(5000);assert.match(tip(),coarse?/Tap/:/Click/);
  input('click');advance(5000);assert.match(tip(),coarse?/Swipe/:/arrow keys/);
});

test('hybrid devices follow the latest pointer without rewriting a visible hint',t=>{
  const {input,move,advance,tip}=shelf(t);
  input('pointerdown',{pointerType:'touch',pointerId:3});
  input('pointerup',{pointerId:3});advance(5000);assert.match(tip(),/Tap/);
  move(500);assert.match(tip(),/Tap/);
  input('click');advance(5000);assert.match(tip(),/arrow keys/);
});

test('the idle delay starts when the last finger leaves, even after a cancellation',t=>{
  const {input,document,advance,tip}=shelf(t);
  input('pointerdown',{pointerType:'touch',pointerId:1});
  input('pointerdown',{pointerType:'touch',pointerId:2});
  input('pointerup',{pointerId:1});
  document.documentElement.dispatchEvent(new Event('pointerleave'));
  advance(12000);assert.ok(!tip());
  input('pointercancel',{pointerId:2});advance(4999);assert.ok(!tip());
  advance(1);assert.match(tip(),/Tap/);
});

const target={x:425,y:315,size:150};
test('static posters never offer rotation or consume the hint before the models load',t=>{
  const {controller,area,advance,tip,portrait}=shelf(t,{ready:false});
  controller.opened('loCats');controller.beginReturn(target);controller.returned();
  advance(32);assert.ok(!portrait.glance);
  advance(5000);assert.match(tip(),/arrow keys/);
  area.ready=true;controller.activity();advance(5000);assert.match(tip(),/Drag/);
});

function actors(){
  const source=['models','motion'].map(name=>readFileSync('public/'+name+'.js','utf8')).join('\n');
  return runInNewContext(source+'\nmotion',{atob})
}

test('the existing portrait rig turns toward a visible model and eases back without a greeting',t=>{
  const {controller,advance,portrait}=shelf(t,{compact:true});
  const motion=actors();
  const frame=()=>{
    advance(16);
    motion.animate(portrait,'meta','',Date.now(),Date.now()/1000,16);
    assert.equal(portrait.force,0);
  };
  controller.beginReturn(target);advance(220);
  assert.ok(!portrait.glance);
  controller.returned();frame();
  assert.ok(portrait.watch>0&&portrait.watch<.5);
  for(let i=1;i<20;i++)frame();
  assert.ok(!portrait.tracking&&portrait.watch>.95&&portrait.lookX>.5&&portrait.lookY>.3);
  for(let i=20;i<30;i++)frame();
  assert.ok(portrait.glance<.5&&portrait.watch>.5&&portrait.watch<.9);
  for(let i=30;i<40;i++)frame();
  assert.ok(!portrait.glance&&portrait.watch>0);
  for(let i=40;i<100;i++)frame();
  assert.equal(portrait.watch,0);
  assert.ok(Math.abs(portrait.lookX)<.01&&Math.abs(portrait.lookY)<.01);
});

test('ordinary exits preserve easing, but a stopped frame loop cannot replay residual gaze',t=>{
  const {advance,portrait,move,document,reduce}=shelf(t);
  function track(){
    move(1000);advance(16);
    assert.ok(portrait.tracking&&portrait.aimX>0);
    Object.assign(portrait,{watch:.8,lookX:.4,lookY:-.3,tx:.6,ty:.4});
  }
  function atRest(){
    assert.ok(!portrait.tracking&&!portrait.glance);
    for(const key of ['watch','lookX','lookY','aimX','aimY','tx','ty'])assert.equal(portrait[key],0,key);
  }
  track();document.documentElement.dispatchEvent(new Event('pointerleave'));advance(16);
  assert.ok(!portrait.tracking&&portrait.watch===.8&&portrait.lookX===.4);
  document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));atRest();
  document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));advance(16);atRest();
  track();reduce.matches=true;reduce.dispatchEvent(new Event('change'));atRest();
  reduce.matches=false;reduce.dispatchEvent(new Event('change'));advance(16);atRest();
});

test('input during the fade or the glance wins immediately without a queued replay',t=>{
  const {controller,advance,move,input,portrait}=shelf(t);
  controller.beginReturn(target);input('wheel');controller.returned();advance(16);
  assert.ok(!portrait.glance);
  controller.beginReturn(target);controller.returned();advance(16);
  assert.ok(portrait.glance&&portrait.aimX>0);
  move(12);advance(16);assert.ok(!portrait.glance&&portrait.tracking&&portrait.aimX<0);
  input('pointerdown',{pointerType:'touch'});advance(16);assert.ok(!portrait.tracking);
  input('pointercancel');advance(1000);assert.ok(!portrait.tracking&&!portrait.glance);
});

test('skip self, offscreen and unavailable targets and cancel when motion or visibility changes',t=>{
  const {controller,advance,portrait,area,document,reduce,tip}=shelf(t);
  function glance(model=target){
    controller.beginReturn(model);controller.returned();advance(16);
    return portrait.glance
  }
  assert.ok(!glance(portrait)&&!glance({...target,y:600}));
  area.scrollTop=120;assert.ok(!glance());area.scrollTop=0;
  area.hidden=true;assert.ok(!glance());advance(6000);assert.ok(!tip());
  area.hidden=false;assert.ok(glance());
  reduce.matches=true;reduce.dispatchEvent(new Event('change'));
  assert.ok(!portrait.glance&&!glance());
  reduce.matches=false;assert.ok(glance());
  document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
  assert.ok(!portrait.glance&&!glance());advance(6000);assert.ok(!tip());
  document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));
  advance(4999);assert.ok(!tip()&&!portrait.glance);
  advance(1);assert.match(tip(),/Click/);
});

test('Boh Boh finishes yawning before Niko turns, holds through Yuzu’s blink, then settles',t=>{
  const {controller,advance,portrait}=shelf(t),motion=actors();
  const cats={...portrait,k:'loCats',x:375,y:108};
  function frame(ms){
    const dt=Math.min(70,ms-Date.now());
    advance(ms-Date.now());
    motion.animate(portrait,'meta','',ms,ms*.00123,dt);
    controller.afterYawn(cats,ms,ms*.00126);
    motion.animate(cats,'meta','',ms,ms*.00126,dt);
    assert.equal(portrait.force+cats.force,0)
  }
  const mouth=()=>cats.model.geo.at(-1).pos;
  const eyes=()=>cats.model.texture.slice(384*183,384*192);
  frame(5000);
  assert.notDeepEqual(mouth()[0],mouth()[1]);
  frame(6220);
  assert.deepEqual(mouth()[0],mouth()[1]);
  assert.ok(!portrait.glance&&!portrait.watch);
  const open=eyes();
  for(let ms=6230;ms<=7700;ms+=10)frame(ms);
  assert.ok(portrait.glance===1&&portrait.watch>.99&&portrait.lookX>.75&&portrait.lookY>0);
  assert.notDeepEqual(eyes(),open);
  frame(7900);
  assert.deepEqual(eyes(),open);
  assert.ok(portrait.glance>0&&portrait.glance<1);
  for(let ms=7920;ms<=9200;ms+=20)frame(ms);
  assert.ok(!portrait.glance&&!portrait.watch)
});

test('a single glance every third yawn, with no layout reads between cues',t=>{
  const {area,advance,controller,portrait}=shelf(t);
  advance(5000); // The initial hint has been placed.
  const bounds=t.mock.method(area,'getBoundingClientRect'),starts=[];
  for(let ms=5010;ms<=90000;ms+=10){
    const before=portrait.glance;
    advance(10);
    controller.afterYawn(target,ms,ms*.00126);
    if(!before&&portrait.glance)starts.push(ms)
  }
  assert.deepEqual(starts.map(ms=>Math.floor(ms*.00126/16)),[0,3,6]);
  assert.equal(bounds.mock.callCount(),starts.length)
});

test('no late reaction on resume or while a tile is busy, unavailable or outside the viewport',t=>{
  const {area,advance,controller,portrait,document,reduce,input,window}=shelf(t);
  const cats={...target};
  const sample=time=>{advance(16);controller.afterYawn(cats,Date.now(),time)};
  function yawn(){
    advance(6000);sample(7.8);sample(7.86);advance(16)
  }
  advance(7000);sample(7.86);advance(16);assert.ok(!portrait.glance);
  for(const [o,key,value] of [
    [portrait,'held',Infinity],[cats,'held',Infinity],[portrait,'force',.1],[cats,'force',.1],
    [area,'scrollTop',100],[cats,'x',1500],[area,'hidden',true],[area,'ready',false],
    [document,'hidden',true],[reduce,'matches',true]
  ]){
    const before=o[key];o[key]=value;yawn();assert.ok(!portrait.glance,key);o[key]=before
  }
  input('pointerdown',{pointerType:'touch',pointerId:1});
  input('pointerdown',{pointerType:'touch',pointerId:2});
  input('pointerup',{pointerId:1});yawn();assert.ok(!portrait.glance);
  input('pointercancel',{pointerId:2});sample(7.8);sample(7.86);advance(16);assert.ok(!portrait.glance);
  window.dispatchEvent(new Event('blur'));yawn();assert.ok(!portrait.glance);
  window.dispatchEvent(new Event('focus'));yawn();assert.equal(portrait.glance,1)
});
