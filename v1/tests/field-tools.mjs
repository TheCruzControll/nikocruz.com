import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
const site=new URL(process.env.SITE||'http://localhost:5186/')
assert.ok(['localhost','127.0.0.1'].includes(site.hostname))
const out=process.env.OUT||'planning/villager/proof/field-tools'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[],results=[]
try{
  for(const motion of ['reduce','no-preference']){
    const p=await browser.newPage({reducedMotion:motion,viewport:{width:1240,height:800}})
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))})
    await p.route('**/*',r=>{
      const req=r.request(),url=new URL(req.url())
      if(req.method()!=='GET'||url.origin!==site.origin)return r.abort()
      if(url.pathname.startsWith('/api/'))return r.fulfill({json:{guests:[],providers:[],cap:3,ttl:86400000,now:Date.now()}})
      return r.continue()
    })
    await p.goto(site.href)
    const prop=id=>p.locator('[data-prop="'+id+'"]')
    await prop('music').waitFor({state:'visible',timeout:12000})
    await p.evaluate(async()=>{
      const url=performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname==='/src/edition.mjs')
      const {view}=await import(url.name)
      window.encounters=view.encounters
    })
    const state=()=>p.evaluate(()=>window.encounters.inspect())
    const widths=motion==='reduce'?[[320,568],[390,844],[844,390],[1240,800]]:[[1240,800]]
    for(const [width,height] of widths){
      await p.setViewportSize({width,height})
      await p.waitForTimeout(280)
      assert.equal(await prop('timer').count(),0)
      await p.keyboard.press('Escape')
      await prop('music').focus()
      await p.keyboard.press('Space')
      assert.equal((await state()).music,true)
      assert.equal((await state()).sound,false)
      assert.ok(await prop('sound').isVisible())
      const blocked=await p.evaluate(()=>[...document.querySelectorAll('[data-prop],[data-guy]')].filter(el=>{
        const b=el.getBoundingClientRect()
        return b.width&&(!el.contains(document.elementFromPoint(b.x+b.width*.5,b.y+b.height*.5))||
          b.left<0||b.right>innerWidth||b.bottom>innerHeight)
      }).map(el=>el.dataset.prop||el.dataset.guy))
      const data=await state()
      console.log(width,motion,blocked,data.actions)
      assert.equal(data.actions.Fashion,'listen')
      assert.equal(data.actions.Yuzu,'peek')
      results.push({width,motion,blocked,data})
      await p.waitForTimeout(motion==='reduce'?120:1100)
      await p.screenshot({path:out+'/'+motion+'-'+width+'.png'})
      await prop('music').click({timeout:2000})
      assert.equal((await state()).music,false)
      assert.ok(!await prop('sound').isVisible())
    }
    await p.close()
  }
  assert.deepEqual(errors,[])
  writeFileSync(out+'/responses.json',JSON.stringify(results,null,2))
  for(const {blocked,width} of results)assert.deepEqual(blocked,[],width+'px hit targets')
}finally{
  console.log({errors})
  await browser.close()
}
