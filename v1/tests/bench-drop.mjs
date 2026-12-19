// Exercise the actual gesture and project the carried mesh into the same space
// as the ground, props and occupied seats. The test probe never ships.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdirSync,writeFileSync } from 'node:fs'

const url=new URL(process.env.SITE||'http://localhost:5186')
assert.ok(['localhost','127.0.0.1'].includes(url.hostname))
const out=process.env.OUT||'planning/villager/proof/placement'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[],checks=[]
const probe=`
  window.seatCheck=id=>{
    const a=people.get(id),b=bench.root.position
    const px=x=>(x+d.w/2)*d.scale,py=y=>(d.h-y)*d.scale
    a.base.updateMatrixWorld()
    const bounds=new T.Box3().setFromObject(a.body)
    const here=a.body.getWorldPosition(new T.Vector3())
    let plankOverlap=0
    if(a.perch?.settled){
      // Compare the rendered shoe or paw to the tilted front plank.
      const plank=bench.root.children[1]
      plank.updateWorldMatrix(true,false)
      const inverse=plank.matrixWorld.clone().invert()
      const matrix=new T.Matrix4(),pt=new T.Vector3()
      for(const foot of a.rig.feet)foot.traverse(obj=>{
        if(!obj.isMesh)return
        matrix.multiplyMatrices(inverse,obj.matrixWorld)
        const vertices=obj.geometry.attributes.position
        for(let i=0;i<vertices.count;i++){
          pt.fromBufferAttribute(vertices,i).applyMatrix4(matrix)
          plankOverlap=Math.max(plankOverlap,Math.min(seatLevel-pt.y,pt.y-.343,.327-pt.z,pt.z-.115))
        }
      })
    }
    return {seats:inspect().seats,i:a.perch?.i,settled:!!a.perch?.settled,
      plankOverlap,
      joints:[a.rig.hinge,...a.rig.legs,...a.rig.arms].map(joint=>joint.quaternion.toArray()),
      x:px(here.x),bottom:py(here.y),height:a.height*d.scale,
      left:px(targetX(0)),right:px(targetX(1)),y:py(b.y+seatLevel*unit),
      dz:bounds.min.z,near:bounds.max.z,fold:bench.jacket.scale.y,
      gap:a.perch?.settled?(here.y-b.y-a.perch.rise)*d.scale:null,
      motion:a.button.dataset.motion,landing:a.button.dataset.landing}
  }
`
try{
  for(const [width,height,reduced] of [[1240,800,false],[390,844,false],[1240,800,true]]){
    const label=width+(reduced?'-still':'')
    const touch=width<500
    const p=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,
      reducedMotion:reduced?'reduce':'no-preference'})
    const cdp=touch?await p.context().newCDPSession(p):null
    const sample=id=>p.evaluate(id=>window.seatCheck(id),id)
    const snap=name=>p.screenshot({path:out+'/'+label+'-'+name+'.png',scale:'css'})
    const tick=n=>p.clock.runFor(n)
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',async r=>{
      const req=r.request(),u=new URL(req.url())
      if(req.method()!=='GET'||u.origin!==url.origin)return r.abort()
      if(u.pathname.startsWith('/api/'))return r.fulfill({json:{guests:[],providers:[],cap:3,ttl:86400000,now:Date.now()}})
      if(u.pathname==='/src/guys/commons.mjs'){
        const response=await r.fetch()
        return r.fulfill({response,body:(await response.text()).replace('function inspect()',probe+'\n  function inspect()')})
      }
      return r.continue()
    })
    const start=Date.UTC(2026,5,5,18)
    await p.clock.install({time:start})
    await p.clock.pauseAt(start+1000)
    await p.goto(url.href)
    for(let i=0;i<160&&!await p.isVisible('[data-prop=bench]');i++)await tick(32)
    await p.locator('.dismiss').evaluateAll(els=>els[0]?.click())
    await tick(160)
    const select=id=>p.locator('[data-guy="'+id+'"]')
    const pointer=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]})
    async function grip(id,delay=336){
      const box=await select(id).boundingBox()
      const x=box.x+box.width/2,y=box.y+box.height*.37
      if(touch)await pointer('touchStart',x,y)
      else{await p.mouse.move(x,y);await p.mouse.down()}
      await tick(delay)
      const a=await sample(id)
      assert.equal(a.motion,'held',label+' missed pickup '+JSON.stringify(a))
      return a
    }
    async function move(x,y){
      if(touch)await pointer('touchMove',x,y)
      else await p.mouse.move(x,y)
      await tick(160)
    }
    const release=()=>touch?pointer('touchEnd'):p.mouse.up()
    function front(a){
      assert.ok(a.dz>.7 && a.near<3.99,'Carried figure crosses the scene or near plane '+JSON.stringify(a))
    }
    function continuous(from,to,seconds){
      if(reduced)return
      const angles=to.joints.map((q,j)=>{
        const dot=q.reduce((sum,x,k)=>sum+x*from.joints[j][k],0)
        return 2*Math.acos(Math.min(1,Math.abs(dot)))
      })
      assert.ok(Math.max(...angles)<.001+seconds*10,'Drop skipped a pose '+JSON.stringify(angles))
    }
    const id='Yuzu'
    const bench=await grip(id)
    assert.deepEqual(bench.seats,[null,null])
    for(const selector of ['[data-prop=ball]','[data-prop=music]','[data-prop=bench]']){
      const b=await p.locator(selector).boundingBox()
      await move(b.x+b.width*.56,b.y+b.height*.5)
      front(await sample(id))
    }
    await move(bench.right,bench.y+bench.height*.15)
    const low=await sample(id)
    front(low)
    assert.ok(low.bottom>bench.y,'Test must cross below the seat')
    await snap('held')
    await move(bench.right,bench.y-bench.height*1.65)
    const high=await sample(id)
    await release()
    const frames=[await sample(id)]
    continuous(high,frames[0],0)
    assert.deepEqual(frames[0].seats,[null,id])
    for(let i=0;i<36&&!frames.at(-1).settled;i++){
      await tick(32)
      const a=await sample(id)
      continuous(frames.at(-1),a,.032)
      if(!a.settled)front(a)
      if(i===9)await snap('falling')
      frames.push(a)
    }
    const end=frames.at(-1)
    assert.ok(end.settled && end.gap!==null && Math.abs(end.gap)<.01)
    assert.equal(end.motion,undefined)
    assert.ok(Math.abs(end.x-bench.right)<.05)
    if(reduced)assert.equal(frames.length,1)
    else{
      assert.ok(frames.length>9 && end.bottom-high.bottom>bench.height*.5)
      for(let i=1;i<frames.length;i++)assert.ok(frames[i].bottom>=frames[i-1].bottom-.1,'Pop in descent')
    }
    await tick(496)
    await snap('seated')
    assert.ok((await sample(id)).fold<.64,'The folded jacket must compress')
    // The right end is taken. A drop on the plank should take the other seat.
    await grip('Boh Boh')
    await move(bench.right,bench.y)
    const held=await sample('Boh Boh')
    await release()
    let previous=await sample('Boh Boh')
    continuous(held,previous,0)
    for(let i=0;i<27;i++){
      await tick(32)
      const pose=await sample('Boh Boh')
      if(!previous.settled)continuous(previous,pose,.032)
      previous=pose
      assert.equal(pose.plankOverlap,0,'Paw entered the bench at '+(i+1)*32+' ms')
    }
    const other=await sample('Boh Boh')
    assert.deepEqual(other.seats,['Boh Boh',id])
    assert.ok(other.settled && Math.abs(other.x-bench.left)<.05)
    await snap('shared')
    await grip('Tech')
    await move(bench.left,bench.y-bench.height*1.48)
    await release()
    await tick(3328)
    const full=await sample('Tech')
    assert.deepEqual(full.seats,['Boh Boh',id])
    await snap('full')
    assert.ok(!full.settled && !full.motion && full.dz<0,JSON.stringify(full))
    if(!reduced&&!touch){
      await grip(id)
      await move(bench.right,bench.y-bench.height*1.64)
      await release()
      await tick(128)
      await grip(id,16)
      assert.deepEqual((await sample(id)).seats,['Boh Boh',null])
      await move(bench.right,bench.y-bench.height*1.14)
      await release()
      await tick(96)
      assert.deepEqual((await sample(id)).seats,['Boh Boh',id])
      await p.emulateMedia({reducedMotion:'reduce'})
      await p.waitForTimeout(100)
      await tick(160)
      assert.ok((await sample(id)).settled,JSON.stringify(await sample(id)))
      await p.setViewportSize({width:1100,height:740})
      await tick(320)
      assert.deepEqual((await sample(id)).seats,['Boh Boh',id])
    }
    assert.deepEqual(errors,[])
    checks.push({label,low,frames,other,full})
    console.log(label,frames.length,'fall samples, two sitters and clear full-bench release')
    await p.close()
  }
  writeFileSync(out+'/results.json',JSON.stringify(checks,null,2)+'\n')
}finally{await browser.close()}
