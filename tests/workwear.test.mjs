import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Matrix4, Color, Vector3, Box3, Raycaster, MeshBasicMaterial, DoubleSide, Mesh } from 'three'
import { denimJacket, denimSleeve, workBoot, topstitchColor } from '../src/guys/workwear.mjs'
import { travelPose } from '../src/guys/village-motion.mjs'
import { resident } from '../src/guys/resident.mjs'
import { residents } from '../src/guys/kit.mjs'

const ink = hex => ({rgb:new Color(hex)})
const vertices = piece => Array.from({length:piece.positions.length/3},(_,i)=>new Vector3().fromArray(piece.positions,i*3))
const close = (a,b) => Math.abs(a-b)<1e-5

for(const fine of [false,true]){
  const level=fine?'portrait':'hill'
  test(level+' collar shares the neck ring, with joined front tips and back fold',()=>{
    const m=denimJacket(ink('#2e4273'),fine)
    const points=vertices(m)
    const edges=new Map()
    for(let i=0;i<m.indices.length;i+=3){
      for(let j=0;j<3;j++){
        const a=m.indices[i+j],b=m.indices[i+(j+1)%3]
        if(!edges.has(a)) edges.set(a,new Set())
        edges.get(a).add(b)
        if(!edges.has(b)) edges.set(b,new Set())
        edges.get(b).add(a)
      }
    }
    const reached=new Set([0])
    for(const i of reached)for(const next of edges.get(i)) reached.add(next)
    const connected=Array.from(reached,i=>points[i])
    assert.ok(connected.some(p=>p.y>1.274&&p.z<-.12),'turned back collar')
    for(const side of [-1,1]){
      assert.ok(connected.some(p=>side*p.x>.086&&side*p.x<.17&&p.y<1.1&&p.y>1.02&&p.z>.20),'point reaches chest')
    }
    const {first,count}=m.neckline
    assert.ok(points[first].y+.04<points[first+count/2].y,'front opening below the nape')
    let joined=0
    for(let i=first;i<first+count;i++){
      assert.ok(reached.has(i))
      const ring=Array.from(edges.get(i),j=>points[j])
      if(ring.some(q=>q.y>points[i].y)&&ring.some(q=>q.y<points[i].y))joined++
    }
    assert.ok(joined>count*.85)
    const thread=ink(topstitchColor).rgb
    const stitches=points.filter((_,i)=>thread.equals(new Color().fromArray(m.colors,3*i)))
    for(const test of [p=>p.z>.14,p=>p.z<-.14,p=>p.x>.24,p=>p.x<-.24]){
      const visible=stitches.filter(test)
      assert.ok(visible.some(p=>p.y<.67),'hem wraps')
      assert.ok(visible.some(p=>p.y>1.024),'yoke wraps')
    }
  })
  test(level+' stitching enters the fabric on both ends of each dash',()=>{
    const indigo=ink('#2e4273')
    for(const piece of [denimJacket(indigo,fine),denimSleeve(-1,indigo,fine),denimSleeve(1,indigo,fine)]){
      const g=piece.finish().g
      const thread=new Set()
      for(const [start,end] of piece.needleHoles){
        for(let k=start;k<end+2;k++)thread.add(k)
      }
      // Intersect only the underlying fabric. Testing against the sewing
      // itself can report a hit even with the whole row detached.
      g.setIndex(Array.from(g.index.array).filter(k=>!thread.has(k)))
      const cloth=new Mesh(g,new MeshBasicMaterial({side:DoubleSide}))
      const mid=k=>new Vector3().fromBufferAttribute(g.attributes.position,k)
        .lerp(new Vector3().fromBufferAttribute(g.attributes.position,k+1),.5)
      const ray=new Raycaster()
      assert.ok(piece.needleHoles.length>8)
      for(const [a,b] of piece.needleHoles) {
        const crest=mid((a+b)/2)
        for(const index of [a,b]){
          const start=mid(index)
          const line=crest.clone().sub(start)
          ray.far=line.length()
          ray.set(start,line.normalize())
          assert.ok(ray.intersectObject(cloth,false).length,'unseated stitch at '+start.toArray())
        }
      }
      g.dispose()
      cloth.material.dispose()
    }
  })
  test(level+' boots have a flat landing surface, raised toe and handed last',()=>{
    const bounds=[]
    for(const s of [-1,1]){
      const v=vertices(workBoot(s,fine))
      const box=new Box3().setFromPoints(v)
      assert.ok(close(box.min.y,-.158))
      assert.ok(v.filter(p=>close(p.y,box.min.y)).length>=10)
      assert.ok(v.some(p=>p.z>.19 && p.y>-.036),'moc seam and vamp')
      assert.ok(v.some(p=>p.z<.03&&p.y>.10),'shaft')
      assert.ok(v.filter(p=>p.z>=box.max.z-.0001).every(p=>p.x*s>0))
      bounds.push(box)
    }
    assert.ok(close(bounds[0].min.x,-bounds[1].max.x))
  })
}

test('species silhouettes stay in range across both detail levels',()=>{
  for(const fine of [false,true]) for(const key of ['Tech','Boh Boh','Yuzu']){
    const m=resident(residents[key],fine)
    const {face,ears}=m.userData.rig
    const h=new Box3().setFromObject(m,true).max.y
    const head=new Box3().setFromObject(face.children[0],true)
    const squirrel=key==='Tech'
    function matches(ratio,reference){
      assert.ok(Math.abs(ratio*100-reference)<3,key+' '+(ratio*100).toFixed(1)+' vs '+reference)
    }
    matches(head.min.y/h,squirrel?39.2:42.5)
    matches(head.getSize(new Vector3()).x/h,squirrel?65.1:47.4)
    matches(head.getSize(new Vector3()).y/h,squirrel?53.8:37.5)
    for(const ear of ears)assert.ok(new Box3().setFromObject(ear,true).intersectsBox(head))
    m.userData.dispose()
  }
})

test('arms keep their reach when raised, across both detail levels and body shapes',()=>{
  const center = part => part.getWorldPosition(new Vector3())
  const bounds = part => new Box3().setFromObject(part,true)
  for(const fine of [false,true]) for(const id of ['Yuzu','Boh Boh','Tech','Fashion','Muay Thai']){
    const model=resident({...residents[id],tilt:0,prop:'None'},fine,true)
    const {arms,wrists}=model.userData.rig
    const height=bounds(model).max.y
    const interval=arms.map((arm,i)=>center(arm).distanceTo(center(wrists[i])))
    for(let step=0;step<=48;step++){
      for(const [i,arm] of arms.entries()){
        const sign=i?1:-1
        arm.rotation.set(.64*Math.sin(step*Math.PI/24),0,sign*Math.PI*step/48-arm.children[0].rotation.z,'YXZ')
        assert.ok(close(interval[i],center(arm).distanceTo(center(wrists[i]))),id+' shoulder stretch')
      }
      if(step===24 && residents[id].head!=='Human'){
        const span=bounds(wrists[1]).max.x-bounds(wrists[0]).min.x
        const target=id==='Tech'?60.1:57.6
        assert.ok(Math.abs(span*100/height-target)<1, id+' span '+(span*100/height).toFixed(2))
      }
    }
    model.userData.dispose()
  }
})

// All lengths are percentages of total height including the ears. Use a
// level, unadorned rig so a tilt or held device cannot inflate a hand.
test('animal skull depth and extended paws agree with the measured side and front views',()=>{
  for(const id of ['Yuzu','Boh Boh','Tech'])for(const fine of [true,false]){
    const model=resident({...residents[id],hat:'None',prop:'None',tilt:0},fine,true)
    const {face,arms,wrists}=model.userData.rig
    const squirrel=id==='Tech'
    for(const [i,arm] of arms.entries())arm.rotation.z=(i?1:-1)*Math.PI/2-arm.children[0].rotation.z
    model.updateMatrixWorld(true)
    const bounds=object=>new Box3().setFromObject(object,true)
    const height=bounds(model).max.y
    const compare=(actual,target,tolerance)=>{
      const fraction=100*actual/height
      assert.ok(Math.abs(fraction-target)<tolerance,id+' '+fraction.toFixed(2)+' vs '+target)
    }
    compare(bounds(face.children[0]).getSize(new Vector3()).z,squirrel?60.4:41.4,1.1)
    for(const hand of wrists){
      const box=bounds(hand)
      compare(box.getCenter(new Vector3()).y,squirrel?33.7:36.8,.55)
      compare(box.getSize(new Vector3()).y,squirrel?5.6:4.6,squirrel?1:.45)
    }
    model.userData.dispose()
  }
})

test('the training singlet stays tucked through bends and turns', async()=>{
  const {villagePose}=await import('../src/guys/village-motion.mjs')
  for (const fine of [false,true]) {
    const model=resident(residents['Muay Thai'],fine)
    const rig=model.userData.rig
    const jersey=rig.torso.children.find(o=>o.material?.uniforms?.part?.value===6)
    const belt=rig.body.children.find(o=>o.isMesh)
    const top=belt.geometry.boundingBox.max.y
    const hem=jersey.geometry.boundingBox.min.y
    const p=new Vector3()
    const vertices=jersey.geometry.attributes.position
    const edge=[]
    for(let i=0;i<vertices.count;i++) if(vertices.getY(i)<hem+.009)edge.push(i)
    assert.ok(edge.length>=16)
    for(const action of ['rest','walk','sit','warm','wave','watch','surprise'])for(let k=0;k<=20;k++){
      villagePose(rig,action,k/20)
      model.updateMatrixWorld(true)
      for(const i of edge){
        belt.worldToLocal(jersey.localToWorld(p.fromBufferAttribute(vertices,i)))
        assert.ok(p.y<top-.03,action+' shirt gap at '+k+' '+(top-p.y).toFixed(4))
      }
    }
    model.userData.dispose()
  }
})

test('the visible leg ends inside the shorts, below the moving hip crease',()=>{
  // The seat belongs to the pelvis, and each leg opening follows the thigh.
  // Check the overlap in their common leg space, independent of hip rotation.
  for(const fine of [false,true]) for(const bottoms of ['Trunks','Shorts']){
    const model=resident({...residents['Muay Thai'],bottoms},fine)
    for(const leg of model.userData.rig.legs){
      const part=id=>leg.children.find(m=>m.material?.uniforms?.part?.value===id)
      const skin=part(14).geometry
      const seam=part(10).geometry
      const hem=seam.boundingBox.min.y
      assert.ok(skin.boundingBox.max.y<-.03, bottoms+' exposes a bare hip')
      assert.ok(skin.boundingBox.max.y>hem+.04, bottoms+' does not overlap the hem')
      const shell=new Mesh(seam,new MeshBasicMaterial({side:DoubleSide}))
      const origin=new Vector3(),point=new Vector3()
      const p=skin.attributes.position
      let samples=0
      for(let i=0;i<p.count;i++){
        point.fromBufferAttribute(p,i)
        if(point.y<hem+.044)continue
        origin.set(0,point.y,0)
        const ray=new Raycaster(origin,point.clone().sub(origin).normalize())
        // The return lip can lie inside the skin. Use the outer surface.
        const hit=ray.intersectObject(shell,false).at(-1)
        assert.ok(hit&&hit.distance>point.distanceTo(origin)+.006,bottoms+' leg crosses fabric at '+point.toArray()+' vs '+hit?.distance)
        samples++
      }
      assert.ok(samples>=12)
      shell.material.dispose()
    }
    model.userData.dispose()
  }
})

test('back sleeve stitching clears the shaped shoulder on both sides',()=>{
  const model=resident({...residents.Fashion,outfit:'Selvedge'},true)
  for(const [index,s] of [-1,1].entries()){
    const shaft=model.userData.rig.arms[index].children[0]
    const g=shaft.children.find(m=>m.material?.uniforms?.elbow).geometry
    const {needleHoles}=denimSleeve(s,ink('#2e4273'),true)
    const shell=g.clone()
    // Use the final, tapered sleeve, but exclude thread and the cuff stud.
    const start=needleHoles[0][0]
    shell.setIndex(Array.from(g.index.array).filter(k=>k<start))
    const jacket=new Mesh(shell,new MeshBasicMaterial({side:DoubleSide}))
    const mid=k=>new Vector3().fromBufferAttribute(g.attributes.position,k)
      .lerp(new Vector3().fromBufferAttribute(g.attributes.position,k+1),.5)
    let rows=0
    for(const [a,b] of needleHoles){
      const p=mid((a+b)/2)
      if(p.y<-.42) continue
      const ray=new Raycaster(new Vector3(0,p.y,0),new Vector3(p.x,0,p.z).normalize())
      const [hit]=ray.intersectObject(jacket,false)
      assert.ok(hit&&hit.distance+.0003<p.distanceTo(ray.ray.origin),'thread buried at '+p.toArray())
      for(const i of [a,b]){
        const end=mid(i)
        ray.set(end,p.clone().sub(end).normalize())
        ray.far=p.distanceTo(end)
        assert.ok(ray.intersectObject(jacket,false).length,'loose thread at '+end.toArray())
      }
      rows++
    }
    assert.ok(rows>=20)
    shell.dispose()
    jacket.material.dispose()
  }
  model.userData.dispose()
})

test('all kinds of feet are closed from below at both resolutions',()=>{
  for(const fine of [false,true])for(const shoes of ['Paws','Wraps','Moc toes','Boots','Trainers','High tops','Combat boots']){
    const base=shoes==='Paws'?residents.Yuzu:residents.Fashion
    const model=resident({...base,shoes},fine)
    for(const foot of model.userData.rig.feet){
      const g=foot.children.find(o=>o.isMesh).geometry
      const mesh=new Mesh(g,new MeshBasicMaterial())
      // Only exterior triangles below the welt count. Reach the recessed
      // rubber between the tread blocks as well as the flat wedge soles.
      const ray=new Raycaster(new Vector3(),new Vector3(0,1,0),0,shoes==='Combat boots'?.069:.054)
      for(const z of [-.021,.012,.022,.038,.059,.065,.07])for(const x of [-.023,0,.023]){
        ray.ray.origin.set(x,-.2,z)
        const [hit]=ray.intersectObject(mesh,false)
        assert.ok(hit&&hit.face.normal.y<-.5,shoes+' '+[x,z]+' has no sole')
      }
      mesh.material.dispose()
    }
    model.userData.dispose()
  }
})


test('lifting the thigh never opens the back of the shorts',()=>{
  for(const fine of [false,true])for(const bottoms of ['Shorts','Trunks']){
    const model=resident({...residents['Muay Thai'],bottoms},fine)
    for(const leg of model.userData.rig.legs){
      const shorts=leg.children.find(m=>m.material?.uniforms?.part?.value===10)
      const mesh=new Mesh(shorts.geometry,new MeshBasicMaterial())
      // The upward-facing end of each leg becomes the back panel on a
      // bench. A test on the outer silhouette alone would miss these holes.
      const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.21)
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6
        for(const radius of [0,.04,.084]){
          ray.ray.origin.set(radius*Math.sin(a),.25,radius*Math.cos(a))
          assert.ok(ray.intersectObject(mesh,false).length,bottoms+' open behind thigh')
        }
      }
      mesh.material.dispose()
    }
    model.userData.dispose()
  }
})


test('black high cuts retain the supplied mesh, recessed arch, rocker and dark dye',()=>{
  for(const fine of [true,false]){
    const model=resident(residents.Fashion,fine)
    const rig=model.userData.rig
    for(const foot of rig.feet){
      const {geometry,material}=foot.children[0]
      assert.equal(geometry.index.count,398*3)
      for(const attr of ['position','normal','tangent','uv']){
        const a=geometry.attributes[attr]
        assert.equal(a.count,351)
        assert.ok(a.array.every(Number.isFinite))
      }
      assert.ok(close(geometry.boundingBox.min.y,-.158))
      // A rigid uniform fit of the original last, including its full shaft.
      const size=geometry.boundingBox.getSize(new Vector3())
      assert.ok(Math.abs(size.x-.194)<.003 && Math.abs(size.y-.25)<.003 && Math.abs(size.z-.33)<.003)
      const {data,width,height}=material.uniforms.clothMap.value.image
      assert.equal(width,256)
      assert.equal(height,128)
      const pixel=(x,y)=>data[((height-1-y)*width+x)*4]
      assert.ok(pixel(47,40)<=32,'black upper')
      assert.ok(pixel(47,40)>pixel(47,7),'darker welt')
      assert.ok(pixel(114,35)<pixel(47,40),'laces')
      const mesh=new Mesh(geometry,new MeshBasicMaterial())
      const y=z=>new Raycaster(new Vector3(0,-.2,z),new Vector3(0,1,0)).intersectObject(mesh,false)[0].point.y
      assert.ok(y(-.06)<-.157&&y(.105)<-.155)
      assert.ok(y(.005)>-.145&&y(.005)<-.129)
      assert.ok(y(.218)>y(.124))
      mesh.material.dispose()
    }
    model.userData.dispose()
  }
})

test("the painter's legs keep the source taper and fall over the boot shafts",()=>{
  for(const fine of [true,false]){
    assert.equal(residents.Fashion.bottoms,"Painter's pants")
    assert.equal(residents.Fashion.shoes,'Combat boots')
    const model=resident(residents.Fashion,fine)
    const {pants,feet,calves}=model.userData.rig
    assert.equal(pants.material.side,DoubleSide)
    assert.equal(pants.material.defines.TROUSER_LINING,1)
    const {position,legWeight,ankleWeight,uv}=pants.geometry.attributes
    assert.equal(position.count,487+26)
    assert.equal(uv.count,position.count)
    assert.equal(pants.geometry.index.count,(796+24)*3)
    const hem=[new Box3(),new Box3()]
    const pt=new Vector3()
    for(let i=0;i<position.count;i++){
      pt.fromBufferAttribute(position,i)
      const w=[...legWeight.array.slice(i*4,i*4+4),ankleWeight.getX(i),ankleWeight.getY(i)]
      assert.ok(w.every(v=>v>=0)&&w.reduce((a,b)=>a+b,0)<1.00001)
      if(pt.y<.11){
        const j=pt.x>0?1:0
        hem[j].expandByPoint(pt)
        assert.ok(w[j+4]>.999)
      }
    }
    model.updateMatrixWorld(true)
    for(const [i,foot] of feet.entries()){
      const boot=new Box3().setFromObject(foot.children[0],true)
      const cuff=hem[i]
      // Both surfaces use the ankle coordinate frame. The 12 points
      // of the folded return should match even at duplicated UV seams.
      const facing=foot.children[1]
      const seam=facing.geometry.attributes.position
      const rim=Array.from({length:12},(_,j)=>new Vector3().fromBufferAttribute(seam,j)
        .add(foot.position).add(calves[i].position).add(calves[i].parent.position))
      for(let j=0;j<position.count;j++){
        pt.fromBufferAttribute(position,j)
        if(pt.y>.11||Number(pt.x>0)!==i)continue
        assert.ok(rim.some(v=>v.distanceTo(pt)<1e-6))
      }
      assert.ok(cuff.min.y>.08 && cuff.max.y<.11,'shaft exposed')
      assert.ok(cuff.min.x<boot.min.x && cuff.max.x>boot.max.x)
      assert.ok(cuff.min.z<boot.min.z && cuff.max.z<boot.max.z-.06,'show the toe')
      assert.ok(cuff.max.x-cuff.min.x>.27)
    }
    model.userData.dispose()
  }
})

test('the moving cuff and lining stay joined and cover the boot loop through a stride',()=>{
  const model=resident(residents.Fashion,false), body=new Group()
  body.add(model)
  const rig=model.userData.rig, actor={model,rig,body,size:1}
  const {position,ankleWeight,legWeight}=rig.pants.geometry.attributes
  const p=new Vector3(),q=new Vector3(),target=new Vector3()
  const ray=new Raycaster(), inverse=new Matrix4()
  // Walk the fitted geometry through the same six joints used by the shader.
  // Cast from each exposed boot vertex out to the cloth at that height.
  const cloth=new Mesh(rig.pants.geometry.clone(),new MeshBasicMaterial({side:DoubleSide}))
  const clothP=cloth.geometry.attributes.position
  const weights=(i,j)=>j<4?legWeight.getComponent(i,j):ankleWeight.getComponent(i,j-4)
  for(const [dx,dy,action='walk'] of [[2.1,0],[1.47,1.25],[-1.16,-1.7],[10*rig.body.scale.z,0,'follow']]){
    for(let frame=0;frame<=96;frame++){
      travelPose(actor,action,frame/96,dx,dy)
      model.updateMatrixWorld(true)
      const joint=rig.pantJoints()
      const inner=[-Infinity,Infinity]
      for(let i=0;i<position.count;i++){
        p.fromBufferAttribute(position,i)
        target.copy(p)
        for(let j=0;j<6;j++){
          const w=weights(i,j)
          if(w>0)target.addScaledVector(q.copy(p).applyMatrix4(joint[j]).sub(p),w)
        }
        clothP.setXYZ(i,target.x,target.y,target.z)
        // The hems line up twice per stride in profile. Check clearance
        // across the body even when one cuff completely hides the other.
        if(p.y<.23){
          if(p.x<0)inner[0]=Math.max(inner[0],target.x)
          else inner[1]=Math.min(inner[1],target.x)
        }
      }
      assert.ok(inner[1]>inner[0],'cuffs collide at frame '+frame)
      cloth.geometry.computeBoundingBox()
      cloth.geometry.computeBoundingSphere()
      for(const [side,foot] of rig.feet.entries()){
        inverse.copy(rig.body.matrixWorld).invert().multiply(foot.matrixWorld)
        cloth.matrixWorld.copy(inverse).invert()
        const cuff=foot.children[1].geometry.attributes.position
        const facing=Array.from({length:12},(_,i)=>new Vector3().fromBufferAttribute(cuff,i).applyMatrix4(inverse))
        for(let i=0;i<position.count;i++)if(position.getY(i)<.11 && ankleWeight.getComponent(i,side)>.999){
          p.fromBufferAttribute(clothP,i)
          assert.ok(facing.some(v=>v.distanceTo(p)<1e-6),'open turn-up')
        }
        const boot=foot.children[0].geometry.attributes.position
        for(let i=0;i<boot.count;i++){
          p.fromBufferAttribute(boot,i)
          if(p.y<-.059)continue
          ray.ray.origin.copy(p)
          ray.ray.direction.set(p.x,0,p.z).normalize()
          ray.far=.185
          assert.ok(ray.intersectObject(cloth,false).length,'exposed shaft '+[frame,side,i,...p.toArray()])
        }
      }
    }
  }
  cloth.geometry.dispose()
  cloth.material.dispose()
  model.userData.dispose()
})

test('wide jeans give the calf room and stop inside the cuff above the black leather',()=>{
  for(const fine of [true,false]){
    const niko={...residents.Fashion,bottoms:'Wide jeans'}
    const rig=resident(niko,fine).userData.rig
    const old=resident({...niko,bottoms:'Cuffed',shoes:'Moc toes'},fine).userData.rig
    for(const [j,leg] of rig.legs.entries()){
      const layer=leg=>leg.children.find(o=>o.material?.uniforms.part.value===14)
      const radius=leg=>{
        const cloth=layer(leg)
        const attr=cloth.geometry.attributes.position
        let w=0
        for(let i=0;i<attr.count;i++){
          if(Math.abs(attr.getY(i)+.20)<.019)w=Math.max(w,Math.abs(attr.getX(i))*cloth.scale.x*leg.scale.x)
        }
        return w
      }
      assert.ok(radius(leg)>1.26*radius(old.legs[j]))
      const cuff=rig.calves[j].children.find(p=>p.isMesh)
      const cloth=layer(leg).geometry.boundingBox
      const rim=cuff.geometry.boundingBox
      assert.ok(cloth.min.y>rim.min.y-.21 && cloth.min.y<rim.max.y-.21)
      const boot=rig.feet[j].children[0].geometry.boundingBox
      assert.ok(boot.max.y-.213>rim.min.y)
      assert.ok(boot.max.y-.213<rim.max.y+.01)
    }
    rig.base.userData.dispose()
    old.base.userData.dispose()
  }
})

function atlas(mesh){
  const {data,width}=mesh.material.uniforms.clothMap.value.image
  return {
    pixel(x,y){return data.slice(4*(y*width+x),4*(y*width+x)+3)},
    count(test){
      let matches=0
      for(let i=0;i<data.length;i+=4)if(test(data[i],data[i+1],data[i+2]))matches++
      return matches
    },
  }
}

test('straight hips, tucked boot loops and gold seams leave both selvedge stripes intact',()=>{
  const gold=(r,g,b)=>r>102&&g>b*1.35&&r>g*1.2
  for(const fine of [false,true]){
    const model=resident(residents.Fashion,fine)
    const {pants,jacket,feet}=model.userData.rig
    const p=pants.geometry.attributes.position
    for(const sign of [-1,1]){
      const edge=[]
      for(let i=0;i<p.count;i++){
        const x=p.getX(i)*sign
        if(x>.266&&Math.abs(p.getZ(i))<.032&&p.getY(i)>.28&&p.getY(i)<.696)edge.push(x)
      }
      assert.ok(edge.length>=8)
      assert.ok(Math.max(...edge)-Math.min(...edge)<.006)
      assert.ok(Math.min(...edge)>.274)
    }
    for(const foot of feet){
      const boot=foot.children[0].geometry.attributes.position
      for(let i=0;i<boot.count;i++)if(boot.getY(i)>.076)
        assert.ok(boot.getZ(i)>-.105,'rear loop sticks out of the denim')
    }
    const top=atlas(jacket),jeans=atlas(pants)
    assert.equal(jacket.geometry.index.count,824*3)
    assert.ok(top.count(gold)>1800&&jeans.count(gold)>800)
    assert.deepEqual([...top.pixel(240,284)],[128,128,128],'leave the snap silver')
    for(const x of [182,295])for(let y=0;y<22;y++){
      const [r,g,b]=jeans.pixel(x,y)
      assert.ok(r>110&&r>3*g&&g<60&&b<60,'red tracer')
      assert.ok(jeans.pixel(x-2,y)[2]>100&&jeans.pixel(x+3,y)[2]>100,'ivory borders')
    }
    model.userData.dispose()
  }
})

test('the red singlet and matching shorts share black panels, with glove padding centered on each hand',()=>{
  const kit=residents['Muay Thai']
  assert.equal(kit.color,'Ring red')
  for(const fine of [false,true]){
    const model=resident(kit,fine), bare=resident(residents.Fashion,fine)
    const {pants,hands,wrists}=model.userData.rig
    let matched=false
    model.traverse(o=>{if(o.material?.defines?.MATCHING_KIT)matched=true})
    assert.ok(matched)
    assert.equal(pants.geometry.index.count,436*3)
    assert.ok(atlas(pants).count((r,g,b)=>r>60&&r>g*3&&r>b*3)>24000)
    assert.ok(pants.geometry.boundingBox.max.x<.29)
    assert.equal(pants.material.side,DoubleSide)
    for(const [i,wrist] of wrists.entries()){
      const hand=hands[i].position
      assert.ok(hand.equals(bare.userData.rig.hands[i].position))
      const glove=wrist.children.find(o=>o.isMesh)
      glove.updateMatrix()
      const p=glove.geometry.attributes.position
      const v=new Vector3()
      let widest=0,y=0
      for(let j=0;j<p.count;j++){
        v.fromBufferAttribute(p,j).applyMatrix4(glove.matrix)
        const outside=(i?1:-1)*v.x
        if(outside>widest){widest=outside;y=v.y}
      }
      assert.ok(widest>.12&&Math.abs(y-hand.y)<.017,'the bulb is the hand')
      const box=glove.geometry.boundingBox.clone().applyMatrix4(glove.matrix)
      assert.ok(box.min.y>hand.y-.113&&box.max.y>.12)
    }
    bare.userData.dispose()
    model.userData.dispose()
  }
})

test('the overall dress keeps the tabby body and the blue sweater leaves one flower paw free',()=>{
  for(const fine of [false,true]){
    const tabby=resident(residents.Yuzu,fine), calico=resident(residents['Boh Boh'],fine)
    const y=tabby.userData.rig,b=calico.userData.rig
    const vest=resident({...residents.Yuzu,outfit:'Vest',bottoms:'Fur'},fine)
    const original=vest.userData.rig
    assert.equal(y.recipe.outfit,'Overall dress')
    assert.equal(y.recipe.color,'Leaf green')
    const dress=atlas(y.jacket)
    assert.ok(dress.count((r,g,b)=>g>1.5*r&&g>1.3*b)>42000,'green straps, bib and skirt')
    assert.ok(dress.count((r,g,b)=>r>170&&g>66&&g<.73*r&&b<.66*g)>10000,'orange jersey stripes')
    const denim=resident({...residents.Yuzu,color:'Original'},fine)
    const old=denim.userData.rig.jacket
    assert.ok(atlas(old).count((r,g,b)=>b>1.5*r&&b>1.3*g)>42000,'saved denim wash')
    // Both washes share the folds, with small differences at the seams.
    // Decoding only the base or only the delta loses one of those details.
    const green=y.jacket.material.uniforms.clothNormal.value.image.data
    const blue=old.material.uniforms.clothNormal.value.image.data
    assert.equal(green.length,blue.length)
    let changed=0
    for(let i=0;i<green.length;i+=4){
      if(green[i]!==blue[i]||green[i+1]!==blue[i+1])changed++
    }
    assert.ok(changed>0&&changed<green.length/4*.1,'retain shared folds and wash-specific relief')
    for(const key of ['position','uv','armWeight']){
      assert.deepEqual(y.jacket.geometry.attributes[key].array,old.geometry.attributes[key].array)
    }
    denim.userData.dispose()
    assert.equal(y.recipe.bottoms,'Fur')
    assert.equal(y.jacket.geometry.index.count,840*3)
    assert.ok(y.jacket.material.defines.LOOSE_HEM)
    assert.equal(y.pants,undefined)
    tabby.updateMatrixWorld(true)
    vest.updateMatrixWorld(true)
    for(const part of ['arms','hands','legs','calves','feet']){
      for(const [j,joint] of y[part].entries()){
        assert.ok(joint.matrixWorld.equals(original[part][j].matrixWorld),part+' position')
      }
    }
    for(const [j,leg] of y.legs.entries()){
      const fur=o=>o.children.find(c=>c.material?.uniforms?.part.value===15)
      assert.deepEqual(fur(leg).geometry.attributes.position.array,fur(original.legs[j]).geometry.attributes.position.array)
    }
    vest.userData.dispose()
    assert.equal(b.jacket.geometry.index.count,1048*3)
    assert.ok(atlas(b.jacket).count((r,g,b)=>b>1.6*g&&b>3*r)>100000)
    for(const coat of [b.jacket,y.jacket])assert.ok(coat.geometry.attributes.armWeight.array.some(w=>w>.9))
    assert.ok(y.jacket.geometry.attributes.armWeight.array.every((w,i)=>i%4<2||w===0))
    assert.equal(b.prop.geometry.index.count,264*3)
    assert.equal(b.prop.parent,b.hands[0])
    const bloom=atlas(b.prop)
    assert.ok(bloom.count((r,g,b)=>r>230&&g>230&&b>230)>550,'white petals')
    assert.ok(bloom.count((r,g,b)=>r>190&&g>115&&b<72)>500,'gold center')
    assert.ok(bloom.count((r,g,b)=>g>50&&g>r*1.6&&g>b*1.2)>900,'green stem')
    assert.ok(b.prop.position.length()<.045,'stem crosses the paw')
    tabby.userData.dispose()
    calico.userData.dispose()
  }
})

test('the shorts print stays continuous over a staggered stance while the leg openings follow the knees',()=>{
  const model=resident(residents['Muay Thai'],true)
  const {position,legWeight}=model.userData.rig.pants.geometry.attributes
  let belt=0, hem=0
  for(let i=0;i<position.count;i++){
    const point=new Vector3().fromBufferAttribute(position,i)
    if(point.z<.12)continue
    const thigh=legWeight.getX(i)+legWeight.getY(i)
    if(point.y>.59 && point.y<.65){
      assert.ok(thigh<.14,'keep the joined star panel on the hips')
      belt++
    }
    if(point.y<.485){
      assert.ok(thigh>.98,'the hem clears a raised knee')
      hem++
    }
  }
  assert.ok(belt>8&&hem>4)
  model.userData.dispose()
})
