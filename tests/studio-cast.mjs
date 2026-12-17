// Check the real turntable, including its camera and high-DPI scaling.
// Only private drafts in disposable local contexts are used.
import { chromium } from 'playwright-core'
import {mkdirSync,writeFileSync} from 'node:fs'
import {residents} from '../src/guys/kit.mjs'
import assert from 'node:assert/strict'

const site = new URL(process.env.SITE || 'http://localhost:5186/')
if (!['localhost', '127.0.0.1'].includes(site.hostname)) throw Error('Local tests only')
const out = process.env.OUT || 'planning/villager/proof/studio-cast'
mkdirSync(out,{recursive:true})
// Use a fixed rasterizer for the byte-for-byte return-to-front check.
// Native GPU antialiasing can round edge pixels differently between frames.
const browser = await chromium.launch({channel:'chrome',args:[
  '--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader',
]})
const errors=[], measurements=[]
try {
  for(const width of [1240,390]){
    const phone=width<700
    const p=await browser.newPage({viewport:{width,height:phone?844:800},hasTouch:phone,deviceScaleFactor:phone?2:1, isMobile:phone, reducedMotion:'reduce'})
    p.setDefaultTimeout(25000)
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))})
    await p.route('**/*',route=>{
      const req=route.request()
      const url=new URL(req.url())
      if(url.origin!==site.origin)return route.abort()
      if(req.method()!=='GET'){errors.push('Unexpected write '+url.pathname);return route.abort()}
      if(url.pathname.startsWith('/api/'))return route.fulfill({json:{guests:[],providers:[],cap:3,ttl:86400000,now:Date.now()}})
      return route.continue()
    })
    await p.addInitScript(cast=>{
      const id=new URL(location.href).searchParams.get('fit')
      if(Object.hasOwn(cast,id))localStorage.setItem('little-guy-draft',JSON.stringify(cast[id]))
    },residents)
    for(const [name,r] of Object.entries(residents)){
      await p.goto(new URL('playground/little-guy-studio?fit='+encodeURIComponent(name),site).href)
      const canvas=p.locator('.turntable canvas[data-ready]')
      const painted=()=>canvas.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
      await canvas.waitFor()
      await p.locator('[data-create=manual]').click()
      await p.waitForTimeout(310)
      const rect=await canvas.boundingBox()
      assert.ok(rect?.width>200 && rect.height>160)
      measurements.push({name,width,rect})
      const path=out+'/editor-'+width+'-'+name+'.png'
      const bytes=await canvas.screenshot({path,scale:'css'})
      assert.ok(bytes.length>5000,name+' empty')
      assert.equal(await p.locator('[name=persist]').isChecked(),false)
      await canvas.press('ArrowLeft')
      await p.waitForTimeout(100)
      const turned=await canvas.screenshot({scale:'css'})
      assert.ok(!turned.equals(bytes),name+' should turn')
      if(!phone){
        for (let j=2;j<=12;j++) {
          await canvas.press('ArrowLeft')
          if(j===3||j%6===0){
            await painted()
            const pose=j===3?'quarter':j===6?'side':'back'
            const angle=await canvas.screenshot({path:out+'/editor-'+pose+'-'+name+'.png',scale:'css'})
            assert.ok(!angle.equals(bytes),name+' '+pose+' should differ from front')
            assert.ok(!angle.equals(turned),name+' '+pose+' should differ from first turn')
          }
        }
        await canvas.press('Home')
        await painted()
        const front=await canvas.screenshot({path:out+'/return-'+name+'.png',scale:'css'})
        assert.ok(front.equals(bytes),name+' should return to the same pose')
      }
      assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('little-guy-draft'))),r)
      if(name==='Fashion')await p.screenshot({path:out+'/manual-'+width+'.png',scale:'css'})
      assert.deepEqual(errors,[])
    }
    await p.close()
  }
  writeFileSync(out+'/turntable.json', JSON.stringify(measurements,null,2))
  console.log(measurements.length,'studio checks passed')
}finally{await browser.close()}
