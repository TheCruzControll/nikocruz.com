// Measure a real scene after root motion, rig rotation and hill projection.
// The probe is injected only into the test browser's local module response.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { residents } from '../src/guys/kit.mjs'

const site = new URL(process.env.SITE || 'http://localhost:5186/')
assert.ok(['localhost', '127.0.0.1'].includes(site.hostname))
const out = process.env.OUT || 'planning/villager/proof/contact'
mkdirSync(out, {recursive:true})
const errors = []
const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const probe = `
  window.probeHill = () => {
    const px = d.scale
    const a = trip?.actor
    let gap = null
    if (a && trip.touch && trip.strike && trip.release===undefined) {
      // The glove is tapered and turns edge-on through the strike. Check
      // the displayed outline rather than a sphere around the wrist.
      const mesh=a.rig.wrists[trip.side>0?1:0].children.find(o=>o.isMesh)
      const vertices=mesh.geometry.attributes.position
      const point=new T.Vector3()
      let distance=Infinity
      mesh.updateWorldMatrix(true,false)
      for(let i=0;i<vertices.count;i++){
        point.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld)
        distance=Math.min(distance,Math.hypot(point.x-ball.position.x,point.y-ball.position.y))
      }
      gap=(distance-radius)*px
    }
    const feet = []
    for (const actor of people.values()) {
      if (!actor.rig.modern || actor.perch) continue
      const soles = actor.rig.feet.map((foot,j) => {
        const p = foot.localToWorld(new T.Vector3(0,-.158,0))
        const local = actor.base.worldToLocal(p.clone())
        const surface=actor.rig.footing?.[j]??0
        return [p.x * px,p.y * px,(local.y-surface) * actor.size * px]
      })
      feet.push({id:actor.name, soles})
    }
    const walker = [...people.values()].find(person => person.perch && !person.perch.settled)
    const clearance = walker ? walker.base.position.z - .71*walker.base.scale.z -
      (bench.root.position.z + .35 * bench.root.scale.z) : null
    // During the jump the pelvis moves back over the board. Check the
    // feet against its top and front faces in the tilted wood's frame.
    let footRoom=null
    if(walker){
      const wood=bench.root.children[1] // see makeBench, front edge .221 + .106
      wood.updateWorldMatrix(true,false)
      const local=wood.matrixWorld.clone().invert(),v=new T.Vector3()
      footRoom=Infinity
      for(const foot of walker.rig.feet){
        foot.updateWorldMatrix(true,true)
        for(const mesh of foot.children){
          if(!mesh.isMesh)continue
          const transform=local.clone().multiply(mesh.matrixWorld)
          const verts=mesh.geometry.attributes.position
          for(let i=0;i<verts.count;i++){
            v.fromBufferAttribute(verts,i).applyMatrix4(transform)
            footRoom=Math.min(footRoom,Math.max(v.y-seatLevel,v.z-.327))
          }
        }
      }
    }
    const mounting=walker?.perch.impact!==undefined
    return {t:clock, actor:a?.name, gap, feet, clearance, mounting, footRoom, info:inspect()}
  }
`

try {
  for (const [width,height] of [[390,844], [1240,800]]) {
    const p = await browser.newPage({viewport:{width,height},reducedMotion:'no-preference'})
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
    let edition
    await p.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url())
      if(url.origin!==site.origin||request.method()!=='GET')return route.abort()
      if(url.pathname==='/src/edition.mjs')edition=url.href
      if(url.pathname==='/src/guys/commons.mjs'){
        const response=await route.fetch()
        const body=(await response.text()).replace('function inspect()',probe+'\n  function inspect()')
        return route.fulfill({response,body})
      }
      if(url.pathname.startsWith('/api/')){
        const now = Date.now()
        const guests = ['Boh Boh','Yuzu','Tech'].map((name,i)=>({
          id:'guest-'+i,mine:false,expires:now+86400000,
          recipe:{...residents[name],name:['Pip','Miso','Otis'][i]}
        }))
        return route.fulfill({json:{guests,providers:[],cap:3,ttl:86400000,now,next:guests[0].expires}})
      }
      return route.continue()
    })
    const start = Date.UTC(2026,5,5,18)
    await p.addInitScript(()=>{
      let seed=47881
      Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
    })
    await p.clock.install({time:start})
    await p.clock.pauseAt(start+1000)
    await p.goto(site.href,{waitUntil:'load'})
    for(let i=0;i<140&&await p.locator('[data-guy=Guest]').count()<3;i++)await p.clock.runFor(32)
    assert.equal(await p.locator('[data-guy=Guest]').count(),3)
    await p.evaluate(async url=>{window.encounters=(await import(url)).view.encounters},edition)
    assert.deepEqual(errors,[])
    const frames = []
    for (let i=0;i<320;i++){
      if(i===3 || i===159) {
        const id=i===3?'Boh Boh':'Muay Thai'
        assert.ok(await p.evaluate(id=>window.encounters.request('ball',id),id))
      }
      await p.clock.runFor(32)
      const sample=await p.evaluate(()=>window.probeHill())
      if(sample.gap!=null && !frames.some(s=>s.actor===sample.actor && s.gap!=null))
        await p.screenshot({path:out+'/touch-'+width+'-'+sample.actor+'.png',scale:'css'})
      frames.push(sample)
    }
    assert.ok(await p.evaluate(()=>window.encounters.request('bench')))
    let crossing=0,jump=0,minimum=Infinity
    for(let i=0;i<280;i++){
      await p.clock.runFor(32)
      const sample=await p.evaluate(()=>window.probeHill())
      if(sample.clearance!=null){
        assert.ok(Number.isFinite(sample.footRoom)&&sample.footRoom>0,'Foot entered the seat at '+sample.t)
        if(sample.mounting){
          jump++
          minimum=Math.min(minimum,sample.footRoom)
        }else{
          crossing++
          assert.ok(sample.clearance>0, 'A resident walked behind the bench on approach')
        }
      }
      if(crossing && sample.clearance==null && sample.info.seats.every(Boolean)) break
    }
    assert.ok(crossing>5&&jump>=16,'Expected the approach and the whole hop onto the bench')
    assert.equal((await p.evaluate(()=>window.probeHill())).clearance,null,'Approach never settled')
    console.log(width,crossing,'walking and',jump,'mounting samples cleared the bench. Minimum foot clearance',minimum.toFixed(4))
    await p.close()
    assert.deepEqual(errors,[])
    writeFileSync(out+'/contact-'+width+'.json',JSON.stringify(frames)+'\n')
    for(const id of ['Boh Boh','Muay Thai']) {
      const gaps=frames.filter(f=>f.actor===id&&f.gap!=null).map(f=>f.gap)
      console.log(width,id,'gap at contact in pixels',gaps.map(n=>n.toFixed(2)))
      assert.ok(gaps.length>=4)
      assert.ok(gaps.every(gap=>Math.abs(gap)<.35),id+' lost contact on the slope')
    }
    for (const name of ['Fashion','Boh Boh','Tech','Muay Thai','Mitzi','guest-0','guest-1','guest-2']) {
      const draws=frames.flatMap(f=>f.feet.filter(o=>o.id===name).map(o=>Math.min(...o.soles.map(pt=>pt[2]))))
      assert.ok(draws.length === frames.length, 'Missing feet for '+name)
      assert.ok(draws.every(n=>Number.isFinite(n) && n>-.6),name+' stepped through the ground')
    }
  }
} finally {await browser.close()}
