// Five matched orthographic views of the original rig, in uniform clay light.
// Portraits retain their outfit. Unrotate the arms and tail for the animal
// proportion study, then include the normal wearing angle for comparison.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const base = new URL(process.env.SITE || 'http://localhost:5186/')
assert.ok(['localhost','127.0.0.1'].includes(base.hostname))
const dir=process.env.OUT || 'planning/villager/proof/shapes'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[]
try {
  const page=await browser.newPage()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))})
  await page.route('**/shape-study',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
  await page.goto(new URL('shape-study',base).href)
  const {captures,sizes}=await page.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {resident}=await import('/src/guys/resident.mjs')
    const {residents}=await import('/src/guys/kit.mjs')
    const gl=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    const world=new T.Scene(), captures={}, sizes={}
    const clay=new T.MeshStandardMaterial({color:new T.Color(.68,.62,.5),roughness:1,side:T.DoubleSide})
    const sun=new T.DirectionalLight(0xfffbef,2.1)
    sun.position.set(4,7,4)
    world.add(sun,new T.HemisphereLight(0xfffcee,0xd7ccbf,2.01))
    gl.setClearColor(0xf6f5f1)
    const bounds=o=>new T.Box3().setFromObject(o,true)
    for (const id of ['Fashion','Yuzu','Tech','Mitzi','Boh Boh']){
      const r=residents[id]
      const human=id==='Fashion'
      const m=resident({...r,tilt:0,hat:'None',prop:'None'},true,true)
      const rig=m.userData.rig
      world.add(m)
      const crown=rig.face.children.find(o=>o.material?.uniforms?.part?.value===2)
      if(human){
        m.traverse(o=>{if(o.isMesh)o.visible=o===crown})
      }else{
        for(const [i,a] of rig.arms.entries())a.rotation.z=(i?1:-1)*Math.PI/2-a.children[0].rotation.z
        rig.bindTail?.()
      }
      m.updateMatrixWorld(true)
      // The clay override bypasses the garment shader. Freeze the sleeves
      // at the same arm angles as the paws before fitting the camera.
      const top=rig.jacket
      if(!human&&top?.geometry.attributes.armWeight){
        top.onBeforeRender(gl)
        const {position,normal,armWeight}=top.geometry.attributes
        const joints=top.material.uniforms.joints.value
        const skin=new T.Matrix4(), v=new T.Vector3()
        for(let i=0;i<position.count;i++){
          skin.identity()
          for(let j=0;j<4;j++){
            const w=armWeight.getComponent(i,j)
            if(!w)continue
            for(let k=0;k<16;k++)skin.elements[k]+=w*(joints[j].elements[k]-(k%5===0?1:0))
          }
          v.fromBufferAttribute(position,i).applyMatrix4(skin)
          position.setXYZ(i,v.x,v.y,v.z)
          v.fromBufferAttribute(normal,i).transformDirection(skin)
          normal.setXYZ(i,v.x,v.y,v.z)
        }
        top.geometry.computeBoundingBox()
        top.geometry.computeBoundingSphere()
      }
      const box=bounds(human?crown:m),h=box.max.y-box.min.y
      const skull=bounds(rig.face.children[0])
      const ratio=n=>+(n*100/h).toFixed(2)
      if(!human)sizes[id]={
        chin:ratio(skull.min.y),width:ratio(skull.max.x-skull.min.x),
        skull:ratio(skull.max.y-skull.min.y),armSpan:ratio(bounds(rig.wrists[1]).max.x-bounds(rig.wrists[0]).min.x)
      }
      const px=human?262:351
      const w=human?1800:1830,y=human?424:445, space=human?353:360
      const camera=new T.OrthographicCamera(-space*h/(2*px),space*h/(2*px),y*h/(2*px),-y*h/(2*px),.01,30)
      camera.position.set(0,(box.min.y+box.max.y)*.5,9)
      gl.setSize(w,y)
      gl.setScissorTest(false)
      gl.clear()
      gl.setScissorTest(true)
      world.overrideMaterial=clay
      for(const [i,yaw] of (human?[0,-38,90,140,180]:[0,40,90,145,180]).entries()){
        // Give the full-length profile space on either side, keeping
        // the pixels per unit of height fixed in all five views.
        const cell=id==='Tech'?[346,363,412,363,346][i]:space
        const x=id==='Tech'?[0,346,709,1121,1484][i]:Math.round(w/2+space*(i-2.5))
        camera.right=cell*h/(2*px)
        camera.left=-camera.right
        camera.updateProjectionMatrix()
        gl.setViewport(x,0,cell,y)
        gl.setScissor(x,0,cell,y)
        m.rotation.y=yaw*Math.PI/180
        // Avoid cutting off the extended profile of the squirrel plume.
        camera.position.x=id==='Tech'?[0,-.124,-.206,-.089,0][i]*h:0
        gl.render(world,camera)
      }
      captures[id]=gl.domElement.toDataURL()
      world.remove(m)
      m.userData.dispose()
    }
    gl.dispose()
    clay.dispose()
    return {captures,sizes}
  })
  assert.deepEqual(errors,[])
  for(const [key,url] of Object.entries(captures)){
    const data=Buffer.from(url.split(',')[1],'base64')
    assert.ok(data.length>6000)
    writeFileSync(dir+'/'+key+'.png',data)
  }
  console.log(sizes)
  writeFileSync(dir+'/measurements.json',JSON.stringify(sizes,null,2)+'\n')
} finally { await browser.close() }
