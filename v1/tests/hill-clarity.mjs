import assert from 'node:assert/strict'
import {mkdirSync, writeFileSync} from 'node:fs'
import {chromium} from 'playwright-core'

const site=new URL(process.env.SITE||'http://localhost:5186')
assert.ok(['localhost','127.0.0.1'].includes(site.hostname))
const out=process.env.OUT||'planning/villager/verification/clarity'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--enable-unsafe-swiftshader']})
const errors=[],results=[]
try{
  for(const [width,height,deviceScaleFactor] of [[1440,900,2],[390,844,3],[1240,800,1]]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor})
    page.on('pageerror',e=>errors.push(e.message))
    await page.routeWebSocket('**/*',()=>{})
    await page.route('**/*',r=>{
      const req=r.request(),url=new URL(req.url())
      if(req.method()!=='GET'||url.origin!==site.origin)return r.abort()
      if(url.pathname.startsWith('/api/'))return r.fulfill({json:{guests:[],providers:[],cap:3,ttl:86400000,now:Date.now()}})
      return r.continue()
    })
    // Drive a perfectly even 30 Hz browser. A large but regular interval
    // should not be mistaken for repeated missed refreshes.
    await page.addInitScript(()=>{
      let frameTime=100, counter=0, seed=183228
      const queue=new Map()
      Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
      Date.now=()=>Date.UTC(2026,5,5,18)+frameTime
      window.requestAnimationFrame=cb=>{queue.set(++counter,cb);return counter}
      window.cancelAnimationFrame=id=>queue.delete(id)
      window.tick=(interval=1000/30)=>{
        frameTime+=interval
        const next=[...queue.values()]
        queue.clear()
        for(const callback of next)callback(frameTime)
      }
    })
    await page.goto(site.href)
    for(let i=0;i<150;i++){
      const ready=await page.evaluate(()=>{
        window.tick()
        return !!document.querySelector('[data-guy=Fashion]')
      })
      if(ready)break
      await page.waitForTimeout(30)
    }
    const read=()=>page.evaluate(()=>{
      const c=document.querySelector('#art canvas')
      if(!document.querySelector('[data-guy=Fashion]'))throw Error('hill never finished mounting')
      return [c.width,c.height]
    })
    const first=await read()
    const run=async(count,interval)=>{
      for(let i=0;i<count;i+=16){
        await page.evaluate(ms=>{for(let j=0;j<16;j++)window.tick(ms)},interval)
      }
    }
    await run(160,1000/30)
    const after=await read()
    const row={width,height,dpr:deviceScaleFactor,first,after}
    console.log(JSON.stringify(row))
    results.push(row)
    await page.screenshot({path:out+'/'+width+'.png',scale:'device',timeout:10000})
    if(!process.env.BASELINE&&deviceScaleFactor===3){
      await run(160,50)
      const limited=await read()
      assert.ok(limited[0]<first[0]&&limited[0]>=width,'sustained overload should reduce supersampling')
      await run(640,1000/60)
      const recovered=await read()
      assert.deepEqual(recovered,first,'a short overload left the hill permanently soft')
      console.log('Under load',limited,'recovered',recovered)
    }
    await page.close()
  }
  assert.deepEqual(errors,[])
  writeFileSync(out+'/buffers.json',JSON.stringify(results,null,2)+'\n')
  if(!process.env.BASELINE)for(const r of results){
    assert.deepEqual(r.first,[r.width*r.dpr,r.height*r.dpr])
    assert.deepEqual(r.after,r.first)
  }
}finally{await browser.close()}
