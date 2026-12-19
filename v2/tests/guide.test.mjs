import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

test('hover defers a tip, but never dismisses or replaces a visible one',t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:0});
  const classes=new Set();
  const bubble={classList:{contains:k=>classes.has(k),add:k=>classes.add(k),remove:k=>classes.delete(k)},
    offsetWidth:180,offsetHeight:60,style:{},setAttribute(){}};
  const document=Object.assign(new EventTarget(),{
    createElement:()=>bubble,body:{append(){}},documentElement:new EventTarget(),
    querySelector:()=>({getBoundingClientRect:()=>({bottom:110})})
  });
  const guide=runInNewContext(readFileSync('public/guide.js','utf8')+'\nportraitGuide',{
    document,window:new EventTarget(),innerWidth:1300,innerHeight:800,
    performance:{now:()=>Date.now()},setTimeout,clearTimeout,
    requestAnimationFrame:fn=>fn(),matchMedia:()=>({matches:false})
  });
  const area=Object.assign(new EventTarget(),{scrollTop:0,getBoundingClientRect:()=>({top:145,left:50,height:550})});
  const portrait={x:145,y:90,size:150};
  const controller=guide({area,portrait,reduce:new EventTarget(),phone:{matches:false},available:()=>true});
  const move=x=>document.dispatchEvent(Object.assign(new Event('pointermove'),{clientX:x,clientY:350,pointerType:'mouse'}));
  const visible=()=>classes.has('talking');
  const advance=ms=>t.mock.timers.tick(ms);
  advance(4500);move(140);
  advance(4999);assert.ok(!visible());
  advance(1);assert.ok(visible());
  const first=bubble.textContent;
  advance(15000);assert.ok(visible());
  move(1000);controller.aim();
  assert.ok(portrait.tracking && portrait.aimX>0);
  advance(15000);assert.ok(visible());assert.equal(bubble.textContent,first);
  document.dispatchEvent(new Event('click'));assert.ok(!visible());
  advance(4999);assert.ok(!visible());
  advance(1);assert.ok(visible());assert.notEqual(bubble.textContent,first);
  document.dispatchEvent(Object.assign(new Event('keydown'),{key:'ArrowRight'}));
  assert.ok(!visible());
  advance(5000);assert.ok(visible());
  area.dispatchEvent(new Event('scroll'));assert.ok(!visible());
  advance(5000);assert.ok(visible());
  document.dispatchEvent(Object.assign(new Event('pointerdown'),{pointerType:'touch'}));assert.ok(!visible());
});
