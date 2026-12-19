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
