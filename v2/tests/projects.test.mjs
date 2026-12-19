import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const source=file=>readFileSync('public/'+file+'.js','utf8');
const {motion,accessories,items,arrangement}=runInNewContext([
  source('models'),source('trinkets'),source('motion'),source('items'),
  source('shelf').split('(()=>{')[0], '({motion,accessories,items,arrangement})'
].join('\n'),{atob});

test('the list and both shelf layouts end with two projects',()=>{
  const projects=['lift','boris'];
  assert.deepEqual(Array.from(arrangement.list.at(-1)),projects);
  for(const cols of [2,4]){
    const rows=arrangement.rows(cols);
    assert.deepEqual(Array.from(rows.at(-1)),projects);
    assert.deepEqual(Array.from(rows.flat()).sort(),Object.keys(items).sort());
    assert.equal(arrangement.step(rows,'boris',1,0),'lift');
    assert.equal(arrangement.step(rows,'lift',-1,0),'boris');
  }
  for(const k of ['chrome','bloom','flock','drop'])assert.ok(!accessories.has(k)&&!(k in items));
});

test('the dumbbell stays rigid through idle and reps and turns by hand',()=>{
  const weight=motion.modal('lift'), original=weight.geo.flatMap(t=>t.pos.flat());
  const tile={k:'lift',zoom:0,active:0,held:0,force:0,lookX:0,lookY:0,tx:0,ty:0};
  for(const active of [false,true]){
    tile.held=active?3000:0;
    const heights=[];
    for(const ms of [0,460,870,1210,1800,2700]){
      motion.animate(tile,active?'lift':'','',ms,ms/1000,90);
      assert.equal(tile.yaw,weight.yaw);
      assert.equal(tile.pitch,weight.pitch);
      assert.deepEqual(tile.model.geo.flatMap(t=>t.pos.flat()),original);
      heights.push(tile.dy);
    }
    assert.ok(Math.min(...heights)<-.05);
    assert.ok(Math.abs(heights.at(-1))<.04);
  }
  const view=motion.turntable('lift');
  view.advance(500);
  assert.equal(view.angle,0);
  assert.ok(motion.detail('lift',view.time).dy<motion.detail('lift',0).dy);
  view.turn(36,150);
  assert.equal(view.angle,36);
});

test('Boris cards fan out with their faces and backs attached',()=>{
  const rest=motion.modal('boris'),open=motion.detail('boris',.6).model;
  assert.ok(open.spread>.95);
  assert.notEqual(open,rest);
  const corner=(model,i)=>model.geo[model.groups['card'+i][0]].pos[0];
  assert.ok(corner(open,0)[0]<corner(rest,0)[0]);
  assert.ok(corner(open,2)[0]>corner(rest,2)[0]);
  for(const [start,end] of Object.values(open.groups)){
    const depth=model=>model.geo.slice(start,end).flatMap(tri=>tri.pos.map(p=>p[2]));
    const span=z=>Math.max(...z)-Math.min(...z);
    assert.ok(Math.abs(span(depth(open))-span(depth(rest))) < 1e-8);
  }
});

test('the letter follows a bounded pull, clears the pocket and resets on the next visit',()=>{
  const view=motion.turntable('contact');
  const letter=()=>{
    const {model}=view.pose();
    return model.geo.slice(...model.groups.letter).flatMap(tri=>tri.pos);
  };
  const start=letter().map(p=>p.slice());
  const [cx,cy]=view.pose().model.groups.hinge;
  const fromRim=([x,y])=>(y-cy)*Math.cos(Math.PI/20)-(x-cx)*Math.sin(Math.PI/20);
  const edge=()=>motion.paperEdge(view.pose(),view.angle);
  const tucked=edge()[0][1];
  assert.ok(Math.max(...start.map(fromRim))>0);
  view.slide(.5);
  const halfway=letter()[0].slice();
  view.slide(1.8);
  const end=letter();
  assert.equal(view.pull,1);
  assert.ok(Math.max(...end.map(fromRim))<0);
  assert.ok(edge()[0][1]<tucked);
  assert.equal((start[0][1]+end[0][1])/2,halfway[1]);
  for(const [i,p] of end.entries())assert.equal(p[2],start[i][2]);
  view.turn(180,100);
  assert.equal(edge().length,0,'the back cannot claim a vertical drag');
  view.choose(0,true);
  assert.equal(view.angle,0);
  assert.equal(view.advance(100),false,'a still pose does not need another draw');
  const next=motion.turntable('contact');
  assert.equal(next.pull,0);
  const {model}=next.pose();
  assert.deepEqual(model.geo[model.groups.letter[0]].pos[0],start[0]);
});

test('Boris hits follow visible triangles through turns, overlaps and changing choices',()=>{
  const deck=motion.turntable('boris');
  const hit=(x,angle=deck.angle)=>motion.cardAt(deck.pose(),angle,x,.5);
  assert.equal(hit(.03),-1);
  for(const [i,x] of [.25,.5,.75].entries()){
    assert.equal(hit(x),i);
    assert.equal(hit(x,190),2-i);
  }
  deck.advance(2750); // folded fan
  assert.equal(hit(.5,10),2);
  assert.equal(hit(.5,190),0);
  for(const [i,x] of [.2,.5,.8].entries()){
    deck.choose(i);
    deck.advance(110);
    deck.advance(2000);
    assert.equal(deck.choice,i);
    assert.ok(Math.abs(deck.pose().yaw+deck.angle)<.01);
    assert.equal(hit(x),i);
    const {model}=deck.pose();
    const top=j=>Math.min(...model.geo.slice(...model.groups['card'+j]).flatMap(t=>t.pos.map(p=>p[1])));
    for(const j of [0,1,2])if(i!==j)assert.ok(top(i)<top(j));
  }
  const angle=deck.angle;
  deck.choose(-1);
  deck.advance(200);
  assert.notEqual(deck.angle,angle);
});

test('the weight shares geometry but retains separate tile and viewer pixels',()=>{
  const tile={k:'lift',zoom:0,active:0,held:0,force:0,lookX:0,lookY:0,tx:0,ty:0};
  motion.animate(tile,'','',460,.46,16);
  const viewer=motion.detail('lift',.46).model;
  assert.equal(tile.model.geo,viewer.geo);
  const draw=(model,size)=>model.draw(size,size,model.yaw,.82,model.pitch);
  const detail=draw(viewer,420),icon=draw(tile.model,176);
  assert.ok(draw(viewer,420)===detail);
  assert.ok(draw(tile.model,176)===icon);
});
