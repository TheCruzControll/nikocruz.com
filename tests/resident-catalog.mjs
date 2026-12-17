// Drive the actual manual editor in an isolated, read-only local browser.
// Empty canvases and duplicated icons are easy to miss at mobile sizes.
import { chromium, webkit } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { newDraft, residents, valid, looks, fits, villageLook } from '../src/guys/kit.mjs'
const site = new URL(process.env.SITE || 'http://localhost:5186/')
if (!['localhost','127.0.0.1'].includes(site.hostname))throw Error('Local tests only')
const out=process.env.OUT||'planning/villager/proof/parts'
mkdirSync(out,{recursive:true})
const browser=process.env.ENGINE==='webkit'?await webkit.launch():await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[]
try{
for(const width of [1240,390,320]){
 const mobile=width<700
 const p=await browser.newPage({viewport:{width,height:mobile?width===320?640:844:800},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
 p.setDefaultTimeout(6000)
 p.on('pageerror',e=>{console.error(e.stack?.slice(0,440));errors.push(e.message)})
 await p.route('**/*',route=>{
   const req=route.request(), url=new URL(req.url())
   if(url.origin!==site.origin)return route.abort()
   if(req.method()!=='GET'){errors.push('Unexpected write '+url.pathname);return route.abort()}
   if(url.pathname.startsWith('/api/'))return route.fulfill({json:{guests:[],providers:[],cap:3,ttl:86400000,now:Date.now()}})
   return route.continue()
 })
 const touch=async selector=>{if(mobile)await p.tap(selector);else await p.click(selector)}
 const draft=async()=>{
    const r=await p.evaluate(()=>JSON.parse(localStorage.getItem('little-guy-draft')))
    if(!r)return newDraft()
    assert.ok(valid(r),JSON.stringify(r))
    return r
 }
 const snap=async name=>{
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    await p.screenshot({path:out+'/'+name+'-'+width+'.png',scale:'css'})
 }
 const tab=name=>touch('[data-tab="'+name+'"]')
 const part=(key,value)=>touch('[data-part="'+key+'"][data-pick="'+value+'"]')
 await p.goto(new URL('playground/little-guy-studio',site).href)
 await p.locator('.turntable canvas[data-ready]').waitFor()
 await touch('[data-create=manual]')
 const tabs=await p.locator('[data-tab]').evaluateAll(items=>items.map(b=>b.dataset.tab))
 let icons=0
 for(const head of ['Human','Cat','Squirrel']){
   await tab('body')
   const before=await draft()
   await part('head',head)
   const after=await draft()
   assert.equal(after.head,head)
   if(after.head!==before.head){
     await touch('[data-undo]')
     assert.deepEqual(await draft(),before)
     await touch('[data-redo]')
     assert.deepEqual(await draft(),after)
   }
   for(const name of tabs){
     await tab(name)
     if(['eyes','tops','shoes','head','hair'].includes(name)&&(head==='Human'||head==='Cat'&&name==='head'))await snap(head+'-'+name)
     const groups=await p.locator('.parts .tiles').evaluateAll(items=>items.map(g=>{
       const seen=new Map(), problems=[]
       const buttons=[...g.querySelectorAll('[data-part]')]
       for(const b of buttons){
         const c=b.querySelector('canvas'),key=b.dataset.pick
         const buffer=c.getContext('2d').getImageData(0,0,c.width,c.height).data
         if(!buffer.some((v,i)=>i%4===3&&v>20))problems.push(key+' blank')
         const sig=c.toDataURL()
         if(seen.has(sig))problems.push(key+' repeats '+seen.get(sig))
         seen.set(sig,key)
       }
       return {key:buttons[0]?.dataset.part,values:buttons.map(b=>b.dataset.pick),selected:buttons.filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.dataset.pick),problems}
     }))
     for(const {key,values,selected,problems} of groups){
       if(problems.length)errors.push([head,key,problems])
       icons+=values.length
       assert.deepEqual(values,looks[key].filter(v=>fits(head,key,v)))
       assert.deepEqual(selected,[after[key]],head+' '+name+' '+key)
     }
     const overflow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1||document.querySelector('.studio .parts').scrollWidth>document.querySelector('.studio .parts').clientWidth+2)
     if(overflow)errors.push([width,head,name,'overflow'])
   }
 }
 await tab('body')
 await touch('.studio-alternates summary')
 for(const [key,r] of Object.entries(residents)){
   const summary=p.locator('.studio-alternates summary')
   if(!await p.locator('.studio-alternates').evaluate(d=>d.open))await summary.click()
   await touch('[data-template="'+key+'"]')
   assert.deepEqual(await draft(),r)
   assert.equal(await p.locator('[name=name]').inputValue(),r.name)
 }
 await tab('eyes')
 const saved=await draft()
 await part('eyeset','Almond')
 assert.deepEqual(await draft(),{...saved,eyeset:'Almond'})
 await touch('[data-undo]')
 assert.deepEqual(await draft(),saved)
 await touch('[data-redo]')
 await tab('mouth')
 await part('nose','Button')
 assert.deepEqual(await draft(),{...saved,eyeset:'Almond',nose:'Button'})
 await tab('personality')
 await p.selectOption('[data-temperament]','Peppy')
 await p.selectOption('[name=hobby]','Music')
 assert.equal((await draft()).personality,'Peppy')
 assert.equal((await draft()).hobby,'Music')
 for(let i=0;i<5;i++){await touch('[data-shuffle]');assert.equal((await draft()).version,3)}
 await touch('[data-reset]')
 assert.deepEqual(await draft(),newDraft())
 await tab('body')
 await touch('.studio-alternates summary')
 await touch('[data-village]')
 assert.deepEqual(await draft(),villageLook)
 await touch('[data-modern]')
 assert.deepEqual(await draft(),{...newDraft(),name:villageLook.name})
 await touch('[data-undo]')
 assert.deepEqual(await draft(),villageLook)
 await touch('[data-undo]')
 assert.deepEqual(await draft(),newDraft())
 assert.equal(await p.locator('[name=persist]').isChecked(),false)
 await tab('eyes')
 const turn=p.locator('.turntable canvas[data-ready]')
 const initial=await turn.screenshot({scale:'css'})
 await turn.press('ArrowRight')
 await turn.press('ArrowRight')
 await turn.press('ArrowRight')
 await turn.press('ArrowRight')
 const profile=await turn.screenshot({scale:'css'})
 assert.notDeepEqual(profile,initial)
 await tab('mouth')
 assert.deepEqual(await turn.screenshot({scale:'css'}),initial,'Face panel returns to front')
 await tab('body')
 assert.notDeepEqual(await turn.screenshot({scale:'css'}),initial,'Body fits the full model')
 const chosen={...newDraft(),head:'Squirrel'}
 await part('head',chosen.head)
 await tab('head')
 const portrait=await turn.screenshot({scale:'css'})
 const tail=(await draft()).tail
 await part('tail',tail)
 await snap('Tail')
 assert.notDeepEqual(await turn.screenshot({scale:'css'}),portrait,'Tail choice shows the back even if already selected')
 await part('markings',(await draft()).markings)
 assert.deepEqual(await turn.screenshot({scale:'css'}),portrait,'Return to the same face to inspect markings')
 await tab('accessories')
 assert.equal(await p.locator('[name=fit]').isVisible(),false)
 await part('hat','Headphones')
 assert.ok(await p.locator('[name=fit]').isVisible())
 await touch('[data-undo]')
 assert.equal(await p.locator('[name=fit]').isVisible(),false)
 await tab('tops')
 await part('outfit','Hoodie')
 await part('color','Plum')
 await tab('shoes')
 await part('shoes','Trainers')
 const mixed=await draft()
 assert.equal(mixed.color,'Plum')
 assert.equal(mixed.head,chosen.head)
 assert.equal(mixed.outfit,'Hoodie')
 assert.equal(mixed.shoes,'Trainers')
 await touch('[data-save]')
 await p.waitForSelector('[data-guy=Guest]')
 assert.deepEqual(await p.evaluate(()=>JSON.parse(sessionStorage.getItem('little-guy-private'))),mixed)
 assert.deepEqual(errors,[])
 console.log(width,icons,'part illustrations checked')
 assert.deepEqual(errors,[])
 await p.close()
}
}finally{await browser.close()}
