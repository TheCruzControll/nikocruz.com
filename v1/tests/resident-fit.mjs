// Generate local turntables from the same Mesh and ShaderMaterial as the editor.
// Start a Vite server at SITE. No private reference files or live requests.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const out=process.env.OUT||'planning/villager/proof/fit'
const site=process.env.SITE||'http://localhost:5186/'
if(!['localhost','127.0.0.1'].includes(new URL(site).hostname))throw Error('Run against local Vite')
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[]
try{
  const p=await browser.newPage()
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,640))})
  await p.route('**/fit-view',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
  await p.goto(new URL('fit-view',site).href)
  await p.evaluate(async()=>{
    const {resident}=await import('/src/guys/resident.mjs')
    const {villagePose}=await import('/src/guys/village-motion.mjs')
    const {residents,looks}=await import('/src/guys/kit.mjs')
    const T=await import('/node_modules/three/build/three.module.js')
    const world=new T.Scene()
    const gl=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
    gl.setClearColor(0xf9edc7)
    gl.setSize(480,480)
    const cam=new T.OrthographicCamera(-1,1,1,-1,.01,32)
    // Presets exercise only half the available tops. A shared shader can
    // link for the new jacket but still break a saved selvedge outfit.
    cam.position.set(0,1.2,8)
    for(const indoors of [false,true])for(const outfit of looks.outfit){
      const color=outfit==='Selvedge'?'Navy denim':outfit==='Singlet'?'Ring red':'Original'
      const m=resident({...residents.Fashion,outfit,color},indoors)
      world.add(m)
      gl.render(world,cam)
      if(!gl.info.render.triangles || gl.getContext().getError()!==gl.getContext().NO_ERROR)
        throw Error('Cannot draw '+outfit+' in '+(indoors?'Studio':'field'))
      world.remove(m)
      m.userData.dispose()
    }
    const models=[resident(residents.Fashion,true),resident(residents.Fashion,false),resident(residents['Muay Thai'],true)]
    const scenes=['jacket','boots','raised','seated','day','evening','collar','waist']
    window.gaps = []
    window.frame=(scene,i)=>{
      const mode=scenes[scene]
      const training=mode==='waist'
      const m=models[training?2:mode==='evening'?1:0], rig=m.userData.rig
      const coat=rig.jacket||rig.torso.children.find(c=>c.isMesh&&c.material.uniforms.part.value===3)
      const a=training?i*Math.PI/9:i*Math.PI/36
      const garment=mode==='jacket'||mode==='collar'
      const isolate=garment||mode==='boots'
      world.clear()
      world.add(m)
      m.traverse(o=>{
        if(!o.isMesh)return
        o.visible=garment?(o===coat||o===rig.facing):mode==='boots'?rig.feet.includes(o.parent):true
        const uniform=o.material.uniforms.day
        if(mode==='evening')uniform.value.set(.978,.787,.71)
      })
      villagePose(rig,mode==='raised'?'wave':mode==='seated'?'sit':'rest',mode==='raised'?.456:mode==='seated'?.61:.07)
      if(training){
        const [action,phase]=[['rest',.07],['rest',.32],['warm',.59],['sit',.55]][Math.floor(i/18)]
        villagePose(rig,action,phase)
        for(const arm of rig.arms)arm.visible=false
      }
      if(isolate){
        rig.body.position.set(0,0,0)
        rig.torso.position.set(0,0,0)
        rig.torso.rotation.set(0,0,0)
        for(const part of [...rig.legs,...rig.calves,...rig.feet])part.rotation.set(0,0,0)
      }
      m.rotation.y=a
      const cy=mode==='collar'?1.117:mode==='jacket'?.955:mode==='boots'?.124:mode==='seated'?.898:1.157
      cam.zoom=mode==='collar'?2.63:mode==='jacket'?(rig.jacket?1.56:2.28):mode==='boots'?2.545:.799
      cam.position.set(0,cy+(mode==='collar'?19:isolate?2.4:1.23),8)
      cam.lookAt(0,cy,0)
      if(training){
        const waist=rig.body.localToWorld(new T.Vector3(0,.71,0))
        cam.zoom=2.1
        cam.position.copy(waist).add(new T.Vector3(0,.6,8))
        cam.lookAt(waist)
      }
      cam.updateProjectionMatrix()
      gl.setClearAlpha(garment||training ? 0 : 1)
      gl.render(world,cam)
      if(training){
        // Look through the torso without the gloves hiding a split. Exclude
        // both leg openings and the space outside the sides of the waist.
        const ctx=gl.getContext(),pixels=new Uint8Array(128*96*4)
        ctx.readPixels(176,192,128,96,ctx.RGBA,ctx.UNSIGNED_BYTE,pixels)
        let holes=0
        for(let k=3;k<pixels.length;k+=4)if(pixels[k]<250)holes++
        if(holes)window.gaps.push({mode,i,holes})
        gl.setClearAlpha(1)
        gl.render(world,cam)
      }
      // Use the alpha silhouette so the brass, thread and darkest fabric all count.
      if (garment) {
        const ctx = gl.getContext()
        const pixels = new Uint8Array(480 * 480 * 4)
        ctx.readPixels(0, 0, 480, 480, ctx.RGBA, ctx.UNSIGNED_BYTE, pixels)
        const mask = new Uint8Array(480 * 480)
        for (let p = 0; p < mask.length; ++p) mask[p] = pixels[p * 4 + 3] > 32 ? 1 : 0
        // Distinguish a hole through the garment from the space OUTSIDE
        // a point of the turned collar or a sleeve. Trace all four edges,
        // then check for enclosed gaps across the entire lining and sleeves.
        const outside=new Uint8Array(mask.length), reach=[]
        function enter(p){
          // Include partially covered edge pixels when deciding whether a
          // gap connects to the outside. Keep the full mask for hole checks.
          if(pixels[p*4+3]<255&&!outside[p]){outside[p]=1;reach.push(p)}
        }
        for(let i=0;i<480;i++){
          enter(i);enter(mask.length-i-1);enter(i*480);enter(i*480+479)
        }
        for(let n=0;n<reach.length;n++){
          const p=reach[n]
          if(p%480)enter(p-1)
          if(p%480!==479)enter(p+1)
          for(const y of [p-480,p+480]){
            if(y<0||y>=mask.length)continue
            enter(y)
            if(p%480)enter(y-1)
            if(p%480!==479)enter(y+1)
          }
        }
        const openings=[]
        for(let p=0;p<mask.length;p++){
          const x=p%480,y=479-Math.floor(p/480)
          if(!mask[p]&&(!outside[p]||(Math.abs(x-240)<43&&Math.abs(y-240)<48)))
            openings.push([x,y])
        }
        if(openings.length)window.gaps.push({mode,i,pixels:openings.length,first:openings[0]})
        const islands = []
        for (let p = 0; p < mask.length; ++p) {
          if (!mask[p]) continue
          const flood = [p]
          mask[p] = 0
          for (let n = 0; n < flood.length; n++) {
            const at = flood[n]
            for (const offset of [-481, -480, -479, -1, 1, 479, 480, 481]) {
              if (!mask[at + offset]) continue
              mask[at + offset] = 0
              flood.push(at + offset)
            }
          }
          if (flood.length >= 3) islands.push({x:p%480, y:479-Math.floor(p/480), size:flood.length})
        }
        if (islands.length !== 1) window.gaps.push({mode,i,islands})
      }
      if (garment) {
        gl.setClearAlpha(1)
        gl.render(world,cam)
      }
      if(!gl.info.render.triangles)throw Error('Empty pass')
      return gl.domElement.toDataURL()
    }
    window.release=()=>{for(const m of models)m.userData.dispose();gl.dispose()}
  })
  for(const [idx,mode] of ['jacket','boots','raised','seated','day','evening','collar','waist'].entries()){
    if(process.env.FIT_ONLY&&mode!==process.env.FIT_ONLY)continue
    const frames=['raised','seated','collar'].includes(mode)?12:72
    for(let i=0;i<frames;i++){
      const png=await p.evaluate(([s,j])=>window.frame(s,j),[idx,i*72/frames])
      const bytes=Buffer.from(png.split(',')[1],'base64')
      assert.ok(bytes.length>5000)
      writeFileSync(out+'/'+mode+'-'+String(i).padStart(2,'0')+'.png',bytes)
    }
    execFileSync('ffmpeg',['-loglevel','error','-y','-framerate',String(frames/4),'-i',out+'/'+mode+'-%02d.png','-frames:v',String(frames),'-vcodec','libx264','-pix_fmt','yuv420p','-crf','15','-movflags','+faststart',out+'/'+mode+'.mp4'])
    console.log(mode,frames)
  }
  const gaps = await p.evaluate(()=>window.gaps)
  writeFileSync(out+'/gaps.json',JSON.stringify(gaps))
  await p.evaluate(()=>window.release())
  assert.equal(gaps.length,0, JSON.stringify(gaps.slice(0,3)))
  assert.deepEqual(errors,[])
}finally{await browser.close()}
