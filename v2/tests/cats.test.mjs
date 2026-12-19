import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const source=name=>readFileSync('public/'+name+'.js','utf8');
const {motion,portraits}=runInNewContext(
  ['models','trinkets','motion'].map(source).join('\n')+'\n;({motion,portraits})',{atob});

test('Yuzu leads, Boh Boh settles last, and greeting never moves paws or the shelf',()=>{
  const rest=motion.modal('loCats'),shelf=portraits.get('loCats');
  const frame=age=>motion.detail('loCats',0,{age,weight:1}).model;
  const draw=m=>Buffer.from(m.draw(240,240,m.yaw,1,m.pitch));
  const before=draw(rest);
  shelf.pose(1.7); // Grooming in the background.
  const grooming=draw(shelf);
  const model=frame(.56);
  assert.notEqual(model,shelf);
  assert.notEqual(model.texture,shelf.texture);
  const unchanged=(from,to)=>assert.deepEqual(model.geo.slice(from,to),rest.geo.slice(from,to));
  const eye=(m,row)=>m.texture.slice(384*(row-9),384*(row+10));
  const revision=model.revision;
  assert.notDeepEqual(model.geo[0].pos,rest.geo[0].pos);
  assert.notDeepEqual(eye(model,187),eye(rest,187));
  assert.deepEqual(eye(model,222),eye(rest,222));
  unchanged(276);
  assert.notDeepEqual(draw(model),before);
  assert.deepEqual(draw(shelf),grooming);

  assert.equal(frame(1.41),model);
  assert.ok(model.revision>revision); // WebGL must upload the new eyelids.
  unchanged(0,528);
  unchanged(804);
  assert.notDeepEqual(model.geo[528].pos,rest.geo[528].pos);
  assert.deepEqual(eye(model,187),eye(rest,187));
  assert.notDeepEqual(eye(model,222),eye(rest,222));
  const blink=draw(model);
  shelf.pose(6.3); // Boh Boh yawns independently.
  assert.notDeepEqual(draw(shelf),grooming);
  assert.deepEqual(draw(model),blink);
  assert.deepEqual(draw(frame(2.05)),before);
  assert.deepEqual(model.texture,rest.texture);
  unchanged(0);
});

test('Say hi takes the shortest turn, ignores repeats and resumes the same direction',()=>{
  for(const sign of [-1,1]){
    const view=motion.turntable('loCats');
    view.turn(sign*225,900);
    view.greet();
    view.advance(245);
    assert.ok(sign*view.angle>-135&&sign*view.angle<0);
    const age=view.greeting.age;
    view.greet();
    assert.equal(view.greeting.age,age);
    view.advance(900);
    assert.ok(Math.abs(view.angle)<.001&&view.greeting.age>0);
    view.advance(1800);
    assert.equal(view.greeting,null);
    assert.ok(view.angle*sign>0);
  }
});

test('turning by hand immediately controls yaw and releases each head over 150 ms',()=>{
  for(const [at,face] of [[560,0],[1250,528]]){
    const view=motion.turntable('loCats');
    const head=()=>motion.detail('loCats',view.time,view.greeting).model.geo[face].pos[0].slice();
    const rest=head();
    view.greet();
    view.advance(at);
    const tilted=head();
    assert.notDeepEqual(tilted,rest);
    view.turn(-16,400);
    assert.equal(view.angle,-16);
    assert.deepEqual(head(),tilted);
    view.advance(75,true);
    assert.equal(view.angle,-16);
    const distance=p=>Math.hypot(...p.map((n,i)=>n-rest[i]));
    assert.ok(distance(head())>0&&distance(head())<distance(tilted));
    view.turn(12,15);
    view.advance(75,true);
    assert.equal(view.angle,-4);
    assert.equal(view.greeting,null);
    assert.deepEqual(head(),rest);
  }
});
