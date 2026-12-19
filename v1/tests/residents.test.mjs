import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, DoubleSide, Mesh, Raycaster, Vector3, Matrix4 } from 'three'
import { seconds, villagePose } from '../src/guys/village-motion.mjs'
import { sitOnGrass } from '../src/guys/seat.mjs'
import { resident } from '../src/guys/resident.mjs'
import { changeSpecies, fits, looks, newDraft, residents, valid } from '../src/guys/kit.mjs'

import { featured, original, roster } from '../src/guys/roster.mjs'

test('Mitzi joins fresh hills without rewriting saved lineups or legacy placements', () => {
  assert.deepEqual(roster({}).map(r=>r.role),['Fashion','Boh Boh','Yuzu','Muay Thai','Tech','Mitzi'])
  assert.deepEqual(original.map(r=>r.role),['Fashion','Boh Boh','Yuzu','Muay Thai','Runner','DJ','Tech'])
  for (const role of ['Runner','DJ']) assert.equal(roster({residents:{[role]:{u:.5}}}),original)
  for (const cast of [[], featured.slice(0,5), [original[5], featured.at(-1)]]) {
    assert.equal(roster({cast}),cast)
  }
  const cat=residents.Mitzi
  assert.deepEqual([cat.head,cat.markings,cat.outfit,cat.personality,cat.hobby],
    ['Cat','Blue point','Gumdrop dress','Normal','Education'])
})

const point = part => part.getWorldPosition(new Vector3())
const bounds = part => new Box3().setFromObject(part, true)
const within = (actual, low, high) => assert.ok(actual >= low && actual <= high, `${actual} outside [${low}, ${high}]`)

test('relaxed Niko matches projected measurements from four editor outfits', () => {
  // The original editor measurements include the separate seat panel of
  // the cuffed jeans. The painter's one-piece inseam is tested with its hem.
  const model = resident({...residents.Fashion,bottoms:'Cuffed'}, true)
  const { arms, wrists, hands, feet, face, body } = model.userData.rig
  const height = bounds(model).max.y
  const percent = n => (100 * n) / height
  const seam = body.children.find(part => part.isMesh)
  within(percent(bounds(seam).min.y), 22.7, 24)
  within(percent(height - bounds(face).min.y), 42, 47)
  for (const side of [0, 1]) {
    const wrist = point(wrists[side])
    within(percent(wrist.distanceTo(point(arms[side]))), 21, 22.2)
    within(percent(point(hands[side]).y), 31, 32.3)
    within(percent(Math.abs(point(hands[side]).x)), 22.8, 24.2)
    within(percent(bounds(wrists[side]).getSize(new Vector3()).x), 8.4, 9.2)
    within(bounds(feet[side]).min.y, -1e-5, 1e-5)
  }
  assert.ok(bounds(feet[0]).max.x < bounds(feet[1]).min.x)
  model.userData.dispose()
})

test('every featured resident has a valid, private, disposable model at both levels of detail', () => {
  for (const recipe of Object.values(residents)) {
    assert.equal(valid(recipe), true)
    for (const high of [false, true]) {
      const model = resident(recipe, high)
      model.updateMatrixWorld(true)
      const { ears, wrists, hands, tail, feet } = model.userData.rig
      assert.equal(ears.length, recipe.head === 'Human' ? 0 : 2)
      assert.equal(Boolean(tail), recipe.head !== 'Human')
      for (const side of [0, 1]) {
        assert.equal(hands[side].parent, wrists[side])
        assert.ok(bounds(wrists[side]).containsPoint(point(hands[side])))
        within(bounds(feet[side]).min.y, -1e-5, 1e-5)
      }
      const geometry = new Set()
      model.traverse(node => {
        if (!node.isMesh) return
        geometry.add(node.geometry)
        node.geometry.addEventListener('dispose', () => geometry.delete(node.geometry))
      })
      assert.ok(geometry.size)
      model.userData.dispose()
      assert.equal(geometry.size, 0)
    }
  }
})

test('build each compatible part for all species and reject incompatible anatomy', () => {
  for (const species of looks.head) {
    const start = changeSpecies(newDraft(), species)
    assert.ok(valid(start))
    for (const key of ['ears','tail','style','outfit','bottoms','shoes','prop','hat','detail','body']) {
      for (const option of looks[key]) {
        const r = { ...start, [key]:option }
        if (!fits(species, key, option)) {
          if (r[key] !== start[key]) assert.equal(valid(r), false)
          continue
        }
        assert.equal(valid(r), true, [species,key,option].join(' '))
        const model = resident(r)
        const box = bounds(model)
        within(box.min.y, -.001, .001)
        within(box.max.y, 1.8, 2.95)
        model.traverse(o => {
          if (!o.isMesh) return
          for (const attr of Object.values(o.geometry.attributes)) {
            assert.ok(attr.array.every(Number.isFinite), [species,key,option].join(' '))
          }
        })
        model.userData.dispose()
      }
    }
  }
})


test('the feet remain above the floor when a standing pose becomes a seated pose', () => {
  for (const r of Object.values(residents)) {
    const model = resident(r)
    const rig = model.userData.rig
    for (const action of ['rest', 'sit', 'wave', 'sleeve', 'warm', 'peek', 'nudge']) {
      for (let i = 0; i <= 60; ++i) {
        villagePose(rig, action, i/60)
        model.updateMatrixWorld(true)
        const [left, right] = rig.feet.map(bounds)
        assert.ok(left.max.x < right.min.x, r.name+' '+action+' feet overlap at '+i)
        for (const sole of [left, right]) {
          assert.ok(sole.min.y >= -.0001, r.name+' '+action+' floor at '+i+' '+sole.min.y)
          if (action !== 'sit') within(sole.min.y, -.0001, .0001)
        }
      }
    }
    model.userData.dispose()
  }
})

test('a rest halfway through a walk settles onto the grass without losing heel or cuff contact',()=>{
  const extra=['Moc toes','Boots','Trainers','High tops'].map(shoes=>({...residents.Fashion,shoes}))
  for(const r of [...Object.values(residents),...extra]){
    const model=resident(r)
    const rig=model.userData.rig
    let last
    for(let frame=0;frame<=200;frame++){
      sitOnGrass(rig,frame/200)
      model.updateMatrixWorld(true)
      model.traverse(part=>assert.ok(part.matrixWorld.elements.every(Number.isFinite),
        r.name+' invalid joint at '+frame))
      if(r.head==='Cat')for(const ear of rig.ears)assert.ok(bounds(ear).max.y>point(rig.hinge).y+1)
      within(Math.min(...rig.feet.map(f=>bounds(f).min.y)),-1e-5,1e-5)
      const hip=point(rig.legs[0]).y/rig.height
      if(frame===0||frame===200)within(hip,.56,.59)
      if(frame===100){
        within(hip,.18,.29)
        for(const foot of rig.feet)assert.ok(point(foot).z>.29)
      }
      if(last)assert.ok(Math.abs(hip-last)<.032,'abrupt rise or drop for '+r.shoes)
      last=hip
    }
    model.userData.dispose()
  }
})
test('the pocket computer rests against the same patch of palm through each gesture', () => {
  for (const id of ['Tech', 'Fashion', 'Yuzu']) for (const fine of [true,false]) for (const fit of [-3,0,3]) {
    const m=resident({...residents[id],prop:'Computer',fit},fine)
    const rig=m.userData.rig
    const {grip,prop,hands,wrists,keeper}=rig
    assert.equal(keeper.parent,prop)
    assert.ok(keeper.geometry.boundingBox.min.y<prop.geometry.boundingBox.max.y)
    assert.ok(keeper.geometry.boundingBox.max.y>prop.geometry.boundingBox.max.y+.03)
    const palm=wrists[0].children.find(o=>o.isMesh)
    const edge=prop.geometry.boundingBox
    m.updateMatrixWorld(true)
    const pad=palm.geometry.boundingBox.clone().applyMatrix4(palm.matrix)
    const surface=palm.geometry.attributes.position
    const low=new Vector3(0,Infinity,0)
    for(let k=0;k<surface.count;k++){
      const v=prop.worldToLocal(palm.localToWorld(new Vector3().fromBufferAttribute(surface,k)))
      if(v.y<low.y)low.copy(v)
    }
    // The top lip runs along the middle of the rounded case. Contact
    // at the very corner or deep inside the screen should also fail.
    within(Math.abs(low.x),0,.065)
    within(Math.abs(low.z),0,.041)
    within(edge.max.y-low.y,.001,.009)
    assert.ok(edge.containsPoint(grip.lip))
    assert.ok(pad.containsPoint(hands[0].position.clone().add(grip.support)))
    for (const pose of ['rest','study','walk','sit','surprise']) for (let n=0;n<=16;n++){
      villagePose(rig,pose,n/16)
      const actual=prop.localToWorld(grip.lip.clone())
      const desired=hands[0].localToWorld(grip.support.clone())
      within(actual.distanceTo(desired),0,1e-6)
      const delta = prop.worldToLocal(hands[0].getWorldPosition(new Vector3()))
      assert.ok(!edge.containsPoint(delta),'palm centre embedded in computer')
    }
    m.userData.dispose()
  }
})

test('Niko has one closed crown without detached locks or open boundaries', () => {
  for (const fine of [false,true]) {
    const model=resident(residents.Fashion,fine)
    const hair=model.userData.rig.face.children.find(o=>o.material?.uniforms?.part?.value===2)
    const g=hair.geometry, n=g.attributes.position.count, indices=g.index.array
    const adjacent=Array.from({length:n},()=>[])
    const edges=new Set()
    for(let i=0;i<indices.length;i+=3) for(let j=0;j<3;j++){
      const a=indices[i+j], b=indices[i+(j+1)%3]
      assert.notEqual(a,b)
      assert.ok(!edges.has(a*n+b))
      edges.add(a*n+b)
      adjacent[a].push(b)
    }
    const reached=new Set([0])
    for(const a of reached) for(const b of adjacent[a]){
      assert.ok(edges.has(b*n+a))
      reached.add(b)
    }
    assert.equal(reached.size,n)
    assert.equal(n-edges.size/2+indices.length/3,2)
    model.userData.dispose()
  }
})

test('the shorts turn under around each thigh, including the inside seam', () => {
  const ray = new Raycaster()
  for (const fine of [false,true]) {
    const model = resident({...residents.Fashion,bottoms:'Shorts'},fine)
    for (const leg of model.userData.rig.legs) {
      const hem = leg.children.find(m=>m.isMesh && m.geometry.boundingBox.max.y>0)
      for (let i=0;i<16;i++) {
        const angle = i * Math.PI / 8
        ray.set(new Vector3(.127*Math.cos(angle),-.25,.127*Math.sin(angle)),new Vector3(0,1,0))
        const [hit] = ray.intersectObject(hem,false)
        assert.ok(hit)
        within(hit.point.y,-.18,-.145)
      }
    }
    model.userData.dispose()
  }
})

test('headphone padding meets the worn crown while the cups move with Fit', () => {
  for (const fine of [false,true]) for (const role of ['Fashion','Boh Boh','Tech']) {
    for (const style of ['Fringe','Crop','Bob','None']) {
      const cups = []
      for (const fit of [-3,0,3]) {
        const model = resident({...residents[role],style,fit,hat:'Headphones'},fine)
        const {headwear,face} = model.userData.rig
        const pad = new Mesh(headwear.geometry)
        pad.material.side = DoubleSide
        const ray = new Raycaster(new Vector3(0,1.9,role==='Fashion'?.051:.145),new Vector3(0,1,0))
        const band = ray.intersectObject(pad,false)[0]
        const surfaces = face.children.filter(c=>c.isMesh&&c!==headwear).map(c=>new Mesh(c.geometry,pad.material))
        const crown = ray.intersectObjects(surfaces,false).at(-1)
        within(band.point.y-crown.point.y,-.01,.003)
        cups.push(headwear.geometry.boundingBox.min.y)
        pad.material.dispose()
        model.userData.dispose()
      }
      assert.ok(cups[0]<cups[1] && cups[1]<cups[2])
    }
  }
})

test('rims clear the curved face and the temples seat against it at either end of the slider', () => {
  const cast=new Raycaster()
  for(const key of ['Tech','Fashion','Yuzu']) for(const fit of [-3,3]) for(const fine of [false,true]){
    const m=resident({...residents[key],hat:'Glasses',fit},fine)
    const {face,glasses}=m.userData.rig
    const skull=new Mesh(face.children[0].geometry)
    const center=new Vector3(0,key==='Yuzu'?1.696:1.75,0)
    const g=glasses.geometry.attributes.position
    function clearance(i) {
      const v=new Vector3().fromBufferAttribute(g,i)
      const dir=v.clone().sub(center).normalize()
      cast.set(center.clone().addScaledVector(dir,.9),dir.negate())
      const [hit]=cast.intersectObject(skull,false)
      assert.ok(hit)
      return v.distanceTo(center)-(.9-hit.distance)
    }
    // Each rim has 49 rings of five vertices. The two temples and
    // hinges follow their respective rims, with the bridge drawn last.
    for(const start of [0,509]){
      for(let i=0;i<245;i+=13)within(clearance(start+i),.001,.033)
      within(clearance(start+245),.001,.033)
      assert.ok(clearance(start+350)<0)
    }
    m.userData.dispose()
  }
})

test('editable ear and plume UVs have one consistent winding, with full coverage up to the tips', async () => {
  const { unwrap } = await import('../operations/resident-bake.mjs')
  for (const id of ['Boh Boh','Yuzu','Tech']) {
    const model = resident(residents[id], true)
    const { ears, tail } = model.userData.rig
    const swept = id === 'Tech' ? [tail] : ears
    for (const joint of swept) {
      const g = joint.children[0].geometry
      const copy = unwrap(g,true)
      const {uv} = copy.attributes, index = copy.index.array
      assert.equal(index.length,g.index.count)
      const expected = 1 / g.userData.columns
      let area = 0
      for (let j=0;j<index.length;j+=3) {
        const a=index[j],b=index[j+1],c=index[j+2]
        const dx=i=>uv.getX(i)-uv.getX(a)
        const dy=i=>uv.getY(i)-uv.getY(a)
        const twice=dx(b)*dy(c)-dx(c)*dy(b)
        assert.ok(twice>0 && Math.abs(dx(b))<=expected+.00001 && Math.abs(dx(c))<=expected+.00001)
        area+=twice/2
      }
      within(area,.9939,.9941)
      copy.dispose()
    }
    model.userData.dispose()
  }
})

test('tails bend without stretching the stripes and return to the original geometry', () => {
  for (const fine of [true,false]) for (const id of ['Boh Boh','Yuzu','Tech']) {
    const model=resident({...residents[id], tilt:0},fine)
    const {tail,bindTail,curlTail}=model.userData.rig
    const mesh=tail.children[0], g=mesh.geometry, n=g.userData.columns
    const {position:p}=g.attributes
    const original=p.array.slice()
    function spans() {
      const lengths=[]
      let last
      for (let i=0;i<p.count;i+=n) {
        const point=new Vector3()
        for(let j=0;j<n;j++)point.add(new Vector3().fromBufferAttribute(p,i+j))
        point.divideScalar(n)
        if (last) lengths.push(last.distanceTo(point))
        last=point
      }
      return lengths
    }
    const lengths=spans()
    bindTail()
    const box=bounds(model), b=bounds(mesh)
    const height=box.max.y
    const relative=n=>n*100/height
    within(relative(b.max.x+b.min.x),-.1,.1)
    if (curlTail) {
      within(-relative(b.min.z),34,38)
      within(relative(b.max.y),29,32)
      for(let i=0;i<=24;i++){
        curlTail(i/20)
        spans().forEach((s,j)=>within(s/lengths[j],.9997,1.0003))
      }
      curlTail()
      assert.deepEqual(p.array,original)
    } else {
      within(-relative(b.min.z),69,74)
      within(relative(b.max.x-b.min.x),33,36)
      within(relative(b.min.y),.5,3)
      within(relative(b.max.y),39,43)
    }
    model.userData.dispose()
  }
})

test('a flower pin sits on the worn layer across hair, species and fit',()=>{
 const cast=new Raycaster()
 const center=new Vector3(0,1.753,0)
 for(const fine of [false,true])for(const role of ['Fashion','Tech','Yuzu']){
   for(const [style,hat] of [['None','None'],['Part','None'],['Fringe','Glasses'],['Bob','Track cap'],['Crop','Headphones']]){
     for(const fit of [-3,0,3]){
       const r={...residents[role],style,hat,fit,detail:'Flower'}
       const m=resident(r,fine)
       const {face,pin,glasses}=m.userData.rig
       const {anchor}=pin.userData
       const normal=anchor.clone().sub(center).normalize()
       cast.set(center.clone().addScaledVector(normal,1.22),normal.negate())
       const forms=face.children.filter(p=>p.isMesh&&p!==pin&&p!==glasses).map(o=>new Mesh(o.geometry,o.material))
       const [hit]=cast.intersectObjects(forms,false)
       assert.ok(hit)
       within(hit.point.distanceTo(anchor),0,.00001)
       assert.ok(pin.geometry.boundingBox.containsPoint(anchor))
       m.userData.dispose()
     }
   }
 }
})

// The player in the gameplay sample has both hands about a head-width
// apart. This checks actual posed joints, separate from the model above.
test('Tech carries the spiral beside the lower cheek through a full rest cycle', () => {
  for (const detailed of [true, false]) {
    const model = resident(residents.Tech, detailed)
    const { rig } = model.userData
    for (let i = 0; i <= 60; i++) {
      villagePose(rig, 'rest', i / 60)
      model.updateMatrixWorld(true)
      const tail = bounds(rig.tail)
      const head = bounds(rig.face.children[0])
      const size = head.getSize(new Vector3())
      within((tail.max.y - head.min.y) / size.y, .32, .46)
      within((tail.max.x - head.max.x) / size.x, .17, .34)
    }
    model.userData.dispose()
  }
})

test('Niko keeps an open silhouette through the full quiet idle at gameplay pitch',()=>{
  for(const detailed of [true,false]){
    const model=resident(residents.Fashion,detailed)
    model.rotation.x=Math.atan2(2.73,10)
    const rig=model.userData.rig
    const size=bounds(model).getSize(new Vector3()).y
    for(let i=0;i<=40;i++){
      villagePose(rig,'rest',i/40)
      model.updateMatrixWorld(true)
      const [left,right]=rig.hands.map(point)
      within((right.x-left.x)/size,.436,.513)
      within(Math.abs(right.y-left.y)/size,0,.059)
    }
    model.userData.dispose()
  }
})

test('Niko’s nape covers the scalp behind both ears at hill and Studio resolution',()=>{
  for (const fine of [false,true]){
    const model=resident(residents.Fashion,fine)
    const {face}=model.userData.rig
    const [scalp,hair]=face.children.map(o=>new Mesh(o.geometry,o.material))
    const cast=new Raycaster()
    const exposed=[]
    // Sample in head space so the angle of the rig and the tilt of the
    // hillside camera cannot hide skin breaking through the lower locks.
    for(let deg=112;deg<=248;deg+=4)for(let i=0;i<11;i++){
      const a=deg*Math.PI/180, y=1.402+i*.032
      const origin=new Vector3(Math.sin(a),y,Math.cos(a))
      cast.set(origin,new Vector3(-origin.x,0,-origin.z))
      const skin=cast.intersectObject(scalp,false)[0]
      const cover=cast.intersectObject(hair,false)[0]
      if (!cover||!skin||skin.distance-cover.distance<.002)exposed.push({deg,y,depth:skin?.distance-cover?.distance})
    }
    model.userData.dispose()
    assert.equal(exposed.length,0,JSON.stringify(exposed.slice(0,4)))
  }
})

test('Tech’s curl clears the skull and floor through the full pose library',()=>{
  for (const fine of [false,true]) {
    const model=resident(residents.Tech,fine)
    const rig=model.userData.rig
    const head=rig.face.children[0],skull=new Mesh(head.geometry)
    const center=skull.geometry.boundingBox.getCenter(new Vector3())
    const radius=skull.geometry.boundingBox.getSize(new Vector3()).multiplyScalar(.5)
    const plume=rig.tail.children[0], p=plume.geometry.attributes.position
    const toHead=new Matrix4(),tip=new Vector3(),ray=new Raycaster()
    const delta=new Vector3()
    for(const action of Object.keys(seconds))for(let i=0;i<=32;i++){
      villagePose(rig,action,i/32)
      model.updateMatrixWorld(true)
      toHead.copy(head.matrixWorld).invert().multiply(plume.matrixWorld)
      const m=plume.matrixWorld.elements
      for(let k=0;k<p.count;k++){
        const sample=tip.fromBufferAttribute(p,k)
        if(sample.x*m[1]+sample.y*m[5]+sample.z*m[9]+m[13]<-.001)assert.fail(action+' tail below floor at '+i)
        tip.applyMatrix4(toHead)
        // Cull distant points, then intersect the actual cheek triangles
        // in their local frame. A sphere alone misses the flatter chin.
        if(delta.subVectors(tip,center).divide(radius).lengthSq()>1.28)continue
        ray.ray.origin.copy(tip).sub(center).normalize().add(center)
        ray.ray.direction.copy(center).sub(tip).normalize()
        const hit=ray.intersectObject(skull,false)[0]
        assert.ok(hit&&hit.distance+tip.distanceTo(center)>1.004,action+' tail runs into head at '+i+' sample '+k)
      }
    }
    skull.material.dispose()
    model.userData.dispose()
  }
})
