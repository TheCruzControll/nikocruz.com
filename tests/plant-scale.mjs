// Read each rendered flower along its own stem. Projecting a high flower
// down to a foreground animal's feet would include the slope in the height.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync, writeFileSync} from 'node:fs'

const site=new URL(process.env.SITE||'http://localhost:5186/')
assert.ok(['localhost','127.0.0.1'].includes(site.hostname))
const out=process.env.OUT||'planning/villager/proof/plant-scale'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[], result=[]
try{
  const p=await browser.newPage({reducedMotion:'reduce'})
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url())
    if(req.method()!=='GET'||url.origin!==site.origin)return route.abort()
    if(url.pathname.startsWith('/api/'))return route.fulfill({json:{guests:[],providers:[],cap:3,ttl:86400000,now:Date.now()}})
    if(!['/src/border.ts','/src/guys/scene.mjs','/src/ridge.ts'].includes(url.pathname))return route.continue()
    const response=await route.fetch()
    const body=(await response.text()).replace('if (head) add(tip, head.matrixWorld);',`
      if(head){
        add(tip,head.matrixWorld)
        const geo=heads[tip-stems.length].geometry.attributes.position
        let top=-Infinity
        const v=new T.Vector3()
        for(let i=0;i<geo.count;i++)top=Math.max(top,v.fromBufferAttribute(geo,i).applyMatrix4(head.matrixWorld).y)
        const base=root.position
        ;(window.plants??=new Map()).set(plant,[base.x,base.y,top])
      }`)
      .replace('yard.layout()',`yard.layout()
        window.residentSizes=()=>{
          const heights={},feet=[]
          for(const [id,a] of people){
            a.base.updateMatrixWorld(true)
            const box=new T.Box3().setFromObject(a.rig.face,true)
            heights[id]=(box.max.y-a.base.position.y)*dims.scale
            if(!a.perch)feet.push([a.base.position.x,a.base.position.y,a.size])
          }
          return {heights,feet,w:dims.w,h:dims.h,scale:dims.scale}
        }`)
      .replace('flowers.start();',`flowers.start();window.plants?.clear()
        window.grassRise=()=>surfaces.flatMap(m=>{
          const foot=m.geometry.attributes.foot
          if(!foot || !m.material.uniforms.bladeHeight)return []
          return Array.from({length:Math.min(foot.count,m.geometry.instanceCount)},(_,i)=>[foot.getX(i),foot.getY(i),foot.getW(i)*m.material.uniforms.bladeHeight.value])
        })`)
    return route.fulfill({response,body})
  })
  await p.goto(site.href)
  await p.locator('[data-guy=Fashion]').waitFor({timeout:11000})
  for(const [width,height] of [[320,568],[390,844],[844,390],[1240,800],[1440,940],[1920,1080]]){
    await p.setViewportSize({width,height})
    await p.waitForTimeout(460)
    const row=await p.evaluate(()=>{
      const {heights,feet,scale,w,h}=window.residentSizes()
      const flowers=[...window.plants.values()].filter(([x,y,top])=>Math.abs(x)<w*.5&&y>=0&&top<h)
      const measure=values=>{
        const sorted=values.map(v=>v*scale).sort((a,b)=>a-b)
        return [sorted.length,...[.5,.95,1].map(t=>+sorted[Math.floor((sorted.length-1)*t)].toFixed(2))]
      }
      const grass=window.grassRise()
      const near=grass.filter(([x,y])=>feet.some(([px,py,size])=>Math.abs(px-x)<.54*size&&Math.abs(py-y)<.31*size))
      return {heights,flowers:measure(flowers.map(([,y,top])=>top-y)),grass:measure(grass.map(b=>b[2])),near:measure(near.map(b=>b[2]))}
    })
    const {Fashion:niko,'Boh Boh':cat}=row.heights
    assert.ok(niko>20&&cat>20&&row.flowers[0]>10&&row.grass[0]>1000)
    // Detached foreground blades and steeply staggered roots can cross a
    // sightline, but plants at the feet should leave most of each leg clear.
    assert.ok(row.near[0]>100&&row.near[2]/niko<.13)
    assert.ok(row.flowers[1]/niko<.46&&row.flowers[3]/niko<.58)
    console.log(width,Math.round(niko),Math.round(cat),row.flowers,row.grass,row.near)
    result.push({width,height,...row})
  }
  assert.deepEqual(errors,[])
  writeFileSync(out+'/dimensions.json',JSON.stringify(result,null,2)+'\n')
}finally{await browser.close()}
