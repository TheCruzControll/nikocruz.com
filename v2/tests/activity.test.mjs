import test from 'node:test';
import assert from 'node:assert/strict';
import { readCalendar } from '../lib/activity.mjs';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const dataset = new Array(53).fill(0).map((_,i)=>{
 const date = new Date(Date.UTC(2025,11,7+i)).toISOString().slice(0,10);
 const count = i === 1 ? '1' : i === 52 ? '1,205' : 'No';
 return '<td data-level="'+(i===1?1:i===52?4:0)+'" data-date="'+date+'" id="day-'+i+'"></td>'+
   '<tool-tip for="day-'+i+'">'+count+' contribution'+(count==='1'?'':'s')+' on '+date+'</tool-tip>';
});
test('calendar maps days by date across the new year and preserves empty future cells',()=>{
 const result=readCalendar(dataset.slice().reverse().join(''));
 assert.equal(result.start,'2025-12-07');
 assert.equal(result.through,'2026-01-28');
 assert.equal(result.activeDays,2);
 assert.equal(result.contributions,1206);
 assert.equal(result.levels.length,56);
 assert.deepEqual(result.levels.slice(-4),[4,null,null,null]);
 assert.equal(result.levels[1],1);
});
test('missing tooltips never yield made-up counts and missing dates never yield an invented calendar',()=>{
 assert.equal(readCalendar(dataset.join('').replace('1,205','many')).contributions,null);
 assert.throws(()=>readCalendar(dataset.slice(1).join('')));
 assert.throws(()=>readCalendar('Service unavailable'));
});
const src=['models','trinkets','motion'].map(name=>readFileSync('public/'+name+'.js','utf8')).join('\n');
const motion=vm.runInNewContext(src+'\nmotion',{atob});
test('every day of the laptop screen is independently addressable in both renderers',()=>{
 const model=motion.paintActivity(Array(56).fill(0));
 const first=Buffer.from(model.draw(300,300,model.yaw,1,model.pitch));
 const colors=new Set();
 for(let i=0;i<56;i++){
   const pos=model.groups.grid[0]+2*i;
   const [x,y]=model.geo[pos].uv[0];
   assert.deepEqual(model.geo[pos].uv[0],model.geo[pos+1].uv[0]);
   colors.add(3*(128*Math.floor(y)+Math.floor(x)));
 }
 assert.equal(colors.size,56);
 const tile={k:'github',zoom:0,active:0,force:0,lookX:0,lookY:0};
 motion.animate(tile,'','',0,0,16);
 motion.paintActivity(Array(56).fill(4));
 assert.equal(tile.model.texture,model.texture);
 assert.equal(tile.model.texture.revision,2);
 assert.notDeepEqual(first,Buffer.from(model.draw(300,300,model.yaw,1,model.pitch)));
});
test('contact opens fully on idle and on tap, then folds and returns to rest',()=>{
 const idle={k:'contact',zoom:0,active:0,held:0,force:0,lookX:0,lookY:0};
 motion.animate(idle,'','',2200,2.2,16);
 assert.equal(idle.model.open,1);
 assert.equal(motion.envelope(0).model.open,0);
 assert.equal(motion.envelope(1.55).model.open,1);
 assert.equal(motion.envelope(3.85).model.open,0);
 assert.equal(idle.model.open,1);
 motion.animate(idle,'','',5200,5.2,16);
 assert.equal(idle.model.open,0);
});

import {readMirror} from '../public/calendar.mjs';
test('the fallback has the same weekly alignment and numbers as the profile',()=>{
 const contributions=dataset.map((_,i)=>({
   date:new Date(Date.UTC(2025,11,7+i)).toISOString().slice(0,10),
   count:i===1 ? 1 : i===52 ? 1205 : 0,
   level:i===1 ? 1 : i===52 ? 4 : 0,
 }));
 assert.deepEqual(readMirror({contributions}),readCalendar(dataset.join('')));
 assert.throws(()=>readMirror({contributions:[{date:'2026-01-01',count:-1,level:5}]}));
});
test('the open flap sits entirely behind the letter without intersecting the paper',()=>{
 const {model:m}=motion.envelope(1.55);
 const depth=key=>m.geo.slice(...m.groups[key]).flatMap(t=>t.pos.map(p=>p[2]));
 assert.ok(Math.min(...depth('flap'))>Math.max(...depth('letter')));
});
test('the portrait turns toward the pointer independently of hover and eases back to rest',()=>{
 const niko={k:'loBust',zoom:0,active:0,held:0,force:0,lookX:0,lookY:0,tracking:true,aimX:.8,aimY:-.5};
 const tick=i=>motion.animate(niko,'','',i*16,i*.016,16);
 tick(1);
 assert.ok(niko.watch>0&&niko.watch<.5);
 for(let i=2;i<50;i++)tick(i);
 assert.equal(niko.force,0);
 assert.ok(niko.watch>.98&&niko.lookX>.79&&niko.lookY<-.49);
 niko.tracking=false;
 for(let i=50;i<125;i++)tick(i);
 assert.equal(niko.watch,0);
 assert.ok(Math.abs(niko.lookX)<.01&&Math.abs(niko.lookY)<.01)
});
test('the GitHub laptop turns on its first frame and through every full turn',()=>{
 const laptop=motion.turntable('github');
 for(let i=0;i<1300;i++){
   const before=laptop.angle;
   laptop.advance(16);
   const delta=(laptop.angle-before+360)%360;
   assert.ok(delta>.55 && delta<.6);
 }
});
test('release returns directly to rotation in either direction, independent of frame rate',()=>{
 for(const direction of [1,-1]){
   const a=motion.turntable('github'), b=motion.turntable('github');
   for(const view of [a,b]){
     view.turn(54*direction,40);
     view.release(0);
     view.advance(16);
     assert.ok((view.angle-54*direction)*direction>.55);
   }
   for(let j=0;j<100;j++)a.advance(16);
   for(let j=0;j<50;j++)b.advance(32);
   assert.ok(Math.abs(a.angle-b.angle)<.0001);
   const before=a.angle;
   a.advance(16);
   assert.ok(Math.abs((a.angle-before)*direction-.576)<.01);
   const held=motion.turntable('meta');
   held.turn(30*direction,20);held.release(600);held.advance(16);
   assert.ok(Math.abs(held.angle*direction-30.736)<.001);
 }
 const envelope=motion.turntable('contact');
 envelope.turn(90,400);envelope.release(150);envelope.advance(16);
 assert.ok(envelope.angle<90 && envelope.angle>85 && envelope.time>0);
});
