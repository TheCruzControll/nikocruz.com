// An unlabelled, continuous turn through the in-between angles of the design
// sheets. The six residents use the same meshes, clocks and shaders as Studio.
import { chromium } from 'playwright-core'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const out = process.env.OUT || 'planning/villager/proof/turns'
const site = process.env.SITE || 'http://localhost:5186/'
assert.ok(['localhost', '127.0.0.1'].includes(new URL(site).hostname))
const work = mkdtempSync(join(tmpdir(), 'resident-turns-'))
mkdirSync(out, {recursive:true})
const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']})
const errors = []
const crossing=!!process.env.CROSSING, gait=crossing||!!process.env.GAIT, act=!gait&&!!process.env.PLAY
const slug=crossing?'walking':gait?'gait':act?'gestures':'turn'
const fps=gait?60:act?30:24, frames=fps*(crossing?6.5:gait?7:act?14:8)
try {
  const page = await browser.newPage()
  page.on('pageerror', e=>errors.push(e.message))
  page.on('console', m=>{if(m.type()==='error') errors.push(m.text().slice(0,360))})
  await page.route('**/turn-view', route=>route.fulfill({contentType:'text/html', body:'<!doctype html><body></body>'}))
  await page.goto(new URL('turn-view',site).href)
  await page.evaluate(async({frames,fps,act,gait,crossing})=>{
    const {resident} = await import('/src/guys/resident.mjs')
    const {residents} = await import('/src/guys/kit.mjs')
    const {villagePose,seconds,restAt,travelPose,travelProgress,travelSeconds} = await import('/src/guys/village-motion.mjs')
    const {blend,transition} = await import('/src/guys/motion.mjs')
    const {restPose} = await import('/src/guys/pickup.mjs')
    const {studioFloor} = await import('/src/guys/pose.mjs')
    const T = await import('/node_modules/three/build/three.module.js')
    const scene = new T.Scene()
    const width = crossing?1520:gait?1680:2000, height = crossing?640:gait?704:432
    const renderer = new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    renderer.setClearColor(0xf9edc7)
    renderer.setSize(width,height)
    const h=crossing?1.48:gait?2.83:act?1.445:1.27, half=h*width/height
    const cam = new T.OrthographicCamera(-half,half,h,-h,.01,32)
    const cast = (crossing?['Fashion']:['Yuzu','Fashion','Tech','Muay Thai','Boh Boh','Mitzi']).map((id,k)=>{
      const m = resident(residents[id], true)
      const shade = studioFloor()
      const turn = new T.Group()
      turn.add(m)
      turn.position.x = (k-2.5)*1.93
      shade.position.x = turn.position.x
      scene.add(turn,shade)
      const actor={model:m,rig:m.userData.rig,dark:shade,body:turn,size:1}
      const neutral=restPose(actor)
      // Report performance samples separately from the unscripted hill.
      const marks=[
        [[3.6,'peek'],[8.1,'sniff']],
        [[2.1,'wave'],[5.8,'sleeve'],[9.6,'listen']],
        [[2.9,'study'],[7.7,'surprise'],[10.5,'nod']],
        [[3.8,'warm'],[8.23,'joy']],
        [[1.9,'doze'],[6.5,'wave'],[9.75,'joy']],
        [[1.7,'wave'],[5.3,'study'],[10.2,'sniff']]
      ][k]
      return {m,shade,turn,actor,neutral,marks}
    })
    window.draw = (i,readHem=false)=>{
      const angle = i/frames * Math.PI*2
      // Traverse raised, level and intermediate views without moving a limb
      // for the camera. Offset the natural glances, even on matching outfits.
      const pitch = gait?.065:act?.155:.19 + .154*Math.sin(angle*2+.2)
      cam.position.set(0,1.134+8*Math.tan(pitch),8)
      cam.lookAt(0,1.134,0)
      cast.forEach(({m,turn,shade,actor,neutral,marks},k)=>{
        const rig = m.userData.rig
        const time=i/fps
        if(gait){
          // Show the walk against a fixed background to reveal sliding.
          const run=!crossing&&time>=4.5
          // Track the middle 2.5 seconds of a level chase. Cancel only
          // horizontal travel, retaining the hill's footprint solver.
          const action=run?'follow':'walk'
          const distance=run?10*rig.body.scale.z:crossing?5.22:2.1
          const duration=travelSeconds(actor,action,distance,0)
          const t=run ? .5+(time-5.75)/duration : Math.min(1,time/duration)
          // Finish the trip with the hill's transition back into idle.
          if(t===1&&time-1/fps<duration)transition(actor,.22)
          neutral()
          const x=(crossing?0:(k%3-1)*2*half/3)+(run?0:distance*(travelProgress(t)-.5))
          turn.position.set(x,crossing?0:k<3?h/2:-h/2,0)
          shade.position.copy(turn.position)
          shade.position.y-=.003
          if(t<1)travelPose(actor,action,t,distance,0)
          else restAt(rig,time,k)
          blend(actor,1/fps)
        }else if(act){
          const [start,action]=marks.find(([at,kind])=>time>=at&&time<at+seconds[kind])||[]
          if(actor.last!==action){
            transition(actor,.19)
            actor.last=action
          }
          neutral()
          if(action)villagePose(rig,action,(time-start)/seconds[action])
          else restAt(rig,time,k)
          blend(actor,1/fps)
          turn.rotation.y = (2.5-k)*.13
        }else{
          restAt(rig,time,k)
          turn.rotation.y=angle
        }
        shade.follow(rig)
      })
      renderer.render(scene,cam)
      if(renderer.info.render.triangles===0)throw Error('Empty render')
      if(readHem)return
      return renderer.domElement.toDataURL()
    }
    // Reuse the walk after recording it. A narrow triangle turning
    // edge-on used to leave a flickering thread hanging below the hem.
    // Check coverage, independent of the denim color and stitching.
    window.checkHem=()=>{
      const {m,turn,shade}=cast[0]
      const jacket=m.userData.rig.jacket
      shade.visible=false
      m.traverse(o=>{if(o.isMesh)o.visible=o===jacket})
      renderer.setClearColor(0xffffff,0)
      const gl=renderer.getContext(), w=320, rows=135
      const pixels=new Uint8Array(w*rows*4)
      for(let frame=0;frame<frames;frame++){
        window.draw(frame,true)
        const left=Math.round(width/2+turn.position.x*height/(2*h)-w/2)
        gl.readPixels(left,150,w,rows,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
        let filled=0,clear=0
        for(let y=2;y<rows-2;y++)for(let x=2;x<w-2;x++){
          const alpha=4*(y*w+x)+3
          if(pixels[alpha]===0){clear++;continue}
          if(pixels[alpha]>192){filled++;continue}
          let joined=false
          for(let row=-2;row<=2&&!joined;row++)for(let col=-2;col<=2;col++){
            if(pixels[alpha+4*(row*w+col)]>192){joined=true;break}
          }
          if(!joined)throw Error('Isolated hem pixel at frame '+frame+' near '+[x,y])
        }
        if(!filled||!clear)throw Error('Missing hem or transparent background at frame '+frame)
      }
    }
    window.release = ()=>{
      for(const {m,shade} of cast){
        m.userData.dispose()
        shade.geometry.dispose()
        shade.material.dispose()
      }
      renderer.dispose()
    }
  },{frames,fps,act,gait,crossing})
  for(let i=0;i<frames;i++){
    const png=await page.evaluate(j=>window.draw(j),i)
    const bytes=Buffer.from(png.split(',')[1],'base64')
    assert.ok(bytes.length>18000)
    writeFileSync(join(work,String(i).padStart(3,'0')+'.png'),bytes)
  }
  if(crossing)await page.evaluate(()=>window.checkHem())
  await page.evaluate(()=>window.release())
  assert.deepEqual(errors,[])
  const base = ['-loglevel','error','-y','-framerate',String(fps),'-i',join(work,'%03d.png')]
  execFileSync('ffmpeg',[...base,'-an','-vcodec','libx264','-pix_fmt','yuv420p','-crf','15','-movflags','+faststart',join(out,slug+'.mp4')])
  // Keep the motion samples at normal speed. Stills give an overview only.
  const sheet=gait?'fps=1,scale=830:-2,tile=1x7':act?'select=eq(mod(n\\,30)\\,16),scale=998:-2:flags=lanczos,tile=1x14':'select=eq(mod(n\\,32)\\,11),scale=998:-2:flags=lanczos,tile=1x6'
  execFileSync('ffmpeg',[...base,'-vf',sheet,'-frames:v','1',join(out,slug+'.png')])
  const {streams}=JSON.parse(execFileSync('ffprobe',['-loglevel','error','-show_streams','-of','json',join(out,slug+'.mp4')]))
  assert.equal(streams.length,1)
  assert.equal(Number(streams[0].nb_frames),frames)
  console.log(crossing?'Niko crossing in':'Six independent poses in',frames,'silent frames.',slug)
} finally {
  await browser.close()
  rmSync(work,{recursive:true,force:true})
}
