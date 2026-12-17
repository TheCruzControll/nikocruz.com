import { chromium } from 'playwright-core'
import { mkdirSync,writeFileSync } from 'node:fs'
const out=process.env.OUT||'planning/villager/proof'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:1240,height:800}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/api/**',r=>r.fulfill({json:{guests:[],providers:[],cap:3,ttl:86400000,now:Date.now()}}))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,1400))})
 await p.goto(process.env.SITE||'http://localhost:5186/')
 await p.locator('[data-guy="Fashion"]').first().waitFor({state:'attached',timeout:10000})
 await p.waitForTimeout(680)
 await p.screenshot({path:out+'/hill-first.png'})
 if(process.env.HILL){
   await p.setViewportSize({width:390,height:844})
   await p.waitForTimeout(668)
   await p.screenshot({path:out+'/hill-phone.png'})
   await p.setViewportSize({width:1440,height:940})
   await p.evaluate(async()=>{
     const url=performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname==='/src/edition.mjs')
     const {view}=await import(url?.name||'/src/edition.mjs')
     const prev=view.doc
     const landscape={...prev.landscape,paper:'#ffdfb8',sky:'#fc9776',sun:83,grass:'#968235'}
     view.doc={...prev,landscape}
     view.visiting=true
     const style=document.documentElement.style
     style.setProperty('--paper',landscape.paper)
     style.setProperty('--hills-sky',landscape.sky)
     view.refresh(prev)
   })
   await p.waitForTimeout(1187)
   await p.screenshot({path:out+'/hill-evening.png'})
 }
 const images=await p.evaluate(async()=>{
   const {resident}=await import('/src/guys/resident.mjs')
   const {villagePose}=await import('/src/guys/village-motion.mjs')
   const {studioFloor,light}=await import('/src/guys/pose.mjs')
   const {perchPose}=await import('/src/guys/encounter-pose.mjs')
   const {makeBench,seatOffset}=await import('/src/guys/perch.mjs')
   const {seatedHeight,seatDepth}=await import('/src/guys/seat.mjs')
   const {residents}=await import('/src/guys/kit.mjs')
   const T=await import('/node_modules/three/build/three.module.js')
   const world=new T.Scene(), cam=new T.OrthographicCamera(-1.12,1.12,1.24,-1.24,.01,20)
   const gl=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
   gl.setSize(560,620);gl.setClearColor(0xf9edc7)
   const images={}
   const foot=studioFloor()
   const bench=makeBench()
   light(world)
   world.add(foot)
   for(const [id,look] of Object.entries(residents)){
     const m=resident(look,true);world.add(m)
     for(const [side,yaw] of Object.entries({front:0,quarter:-.68,profile:1.571,back:3.142})){
       m.rotation.y=yaw
       // Keep the extended tail within the turntable aperture.
       const aim={front:.149,quarter:.207,profile:-.206,back:-.149}
       cam.position.set(id==='Tech'?aim[side]:0,1.172,8)
       foot.follow(m.userData.rig);gl.render(world,cam)
       images[id+'-'+side]=gl.domElement.toDataURL()
     }
     if(id==='Fashion'){
       // Match the elevated three-quarter and rear views available in
       // the customization footage. Use the same unmodified face and dye.
       for(const [name,yaw] of [['front',0],['left',-.617],['rear',-2.349]]){
         m.rotation.y=yaw
         const center=1.782
         cam.position.set(0,center+2.012,8)
         cam.lookAt(0,center,0)
         gl.render(world,cam)
         images['turn-'+name]=gl.domElement.toDataURL()
       }
       cam.rotation.set(0,0,0)
     }
     // Gameplay views use a real resting phase. Keep the neutral turnarounds
     // for inspection of the seams, distinct from the stance on the hill.
     villagePose(m.userData.rig,'rest',.084)
     for(const [name,yaw] of [['field',0],['field-side',-Math.PI/2]]){
       m.rotation.y=yaw
       cam.position.set(0,1.155+2.73,10)
       cam.lookAt(0,1.155,0)
       foot.follow(m.userData.rig);gl.render(world,cam)
       images[id+'-'+name]=gl.domElement.toDataURL()
     }
     m.rotation.y=({Fashion:.32,'Muay Thai':-.52,Tech:.25,Mitzi:-.22,Yuzu:-.33,'Boh Boh':.42})[id]
     villagePose(m.userData.rig,'rest',.32)
     cam.position.set(0,2.37,10)
     cam.lookAt(0,1.165,0)
     foot.follow(m.userData.rig);gl.render(world,cam)
     images[id+'-rest']=gl.domElement.toDataURL()
     for(const [phase,name] of [[.04,'idle'],[.61,'glance']]){
       villagePose(m.userData.rig,'rest',phase)
       m.rotation.y=({Fashion:-.3,'Muay Thai':.36,Tech:-.32,Mitzi:.26,Yuzu:.17,'Boh Boh':-.19})[id]
       cam.position.set(0,2.455,10)
       cam.lookAt(0,1.165,0)
       foot.follow(m.userData.rig);gl.render(world,cam)
       images[id+'-'+name]=gl.domElement.toDataURL()
     }
     // Keep the hand and foot positions visible at the front edge of
     // the bench. The field screenshots show the same pose at phone size.
     foot.visible=false
     world.add(bench.root)
     const rig=m.userData.rig
     const right=id==='Yuzu'||id==='Boh Boh'
     bench.jacket.scale.y=right?.62:1
     bench.support(0,right?0:1)
     bench.support(1,right?1:0)
     bench.root.position.x=right?-seatOffset:seatOffset
     m.rotation.y=0
     perchPose(rig,1.71)
     m.position.set(0,seatedHeight(rig,right?bench.jacket.scale.y:0),seatDepth)
     for(const [view,angle] of [['seat',.068],['seat-side',right?.845:-.845],['seat-profile',right?1.57:-1.57],['seat-back',-2.82]]){
       cam.position.set(9*Math.sin(angle),2.364,9*Math.cos(angle))
       cam.lookAt(0,1.19,0)
       gl.render(world,cam)
       images[id+'-'+view]=gl.domElement.toDataURL()
     }
     world.remove(bench.root)
     foot.visible=true
     cam.rotation.set(0,0,0)
     world.remove(m);m.userData.dispose()
   }
   // Same distance, same camera, flat baseline. Keep each resident's real
   // layout size so a foreground placement can't change this comparison.
   const {residentUnit,desktop,portrait}=await import('/src/guys/positions.mjs')
   const lineup=['Fashion','Boh Boh','Yuzu','Mitzi','Tech','Muay Thai']
   const floorCamera=new T.OrthographicCamera(-6,6,2.9,-.12,.01,18)
   floorCamera.position.z=8
   gl.setSize(1800,453)
   foot.visible=false
   const cast=lineup.map((name,i)=>{
     const m=resident(residents[name],true)
     world.add(m)
     m.position.x=(i-2.5)*1.97
     villagePose(m.userData.rig,'rest',.084)
     return m
   })
   for(const tall of [false,true]){
     const layout=tall?{width:390,height:844,tall,scale:40}:{width:1440,height:900,tall,scale:72}
     for(const [i,m] of cast.entries()){
       const size=(tall?portrait:desktop)[lineup[i]][2]
       m.scale.setScalar(residentUnit(layout,size,m.userData.rig))
     }
     gl.render(world,floorCamera)
     images[tall?'lineup-phone':'lineup-desktop']=gl.domElement.toDataURL()
   }
   for(const m of cast)m.userData.dispose()
   gl.dispose()
   return images
 })
 if(errors.length)throw new Error(errors.join('\\n'))
 for(const [name,pic] of Object.entries(images))writeFileSync(out+'/'+name+'.png',Buffer.from(pic.split(',')[1],'base64'))
}finally{await browser.close()}
