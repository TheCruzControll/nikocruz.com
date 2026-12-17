// The same four decisions at both camera distances. Replays are local.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { residents } from '../src/guys/kit.mjs'
const site=new URL(process.env.SITE||'http://localhost:5186/')
assert.ok(['localhost','127.0.0.1'].includes(site.hostname))
const out=process.env.OUT||'planning/villager/proof/replays'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[]
try{
  for(const [width,height] of [[1240,800],[390,844],[320,568],[844,390]]){
    const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',isMobile:width<700,hasTouch:width<700})
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,220))})
    p.setDefaultTimeout(9500)
    await p.route('**/*',r=>{
      const url=new URL(r.request().url())
      if(url.origin!==site.origin)return r.abort()
      if(r.request().method()!=='GET'){errors.push('unexpected write');return r.abort()}
      if(url.pathname.startsWith('/api/'))return r.fulfill({json:{guests:[],providers:[],cap:3,ttl:86400000,now:Date.now()}})
      return r.continue()
    })
    await p.addInitScript(r=>localStorage.setItem('little-guy-draft',JSON.stringify(r)),residents['Boh Boh'])
    await p.goto(new URL('playground/little-guy-studio',site).href)
    await p.locator('.turntable canvas[data-ready]').waitFor()
    await p.click('[data-create=manual]')
    await p.click('[data-tab=personality]')
    const current=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('little-guy-draft')))
    const before=await current()
    const snap=async id=>{
      await p.waitForTimeout(125)
      await p.screenshot({path:out+'/'+width+'-'+id+'.png'})
      assert.deepEqual(errors,[])
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    }
    for(const event of ['ball','butterfly','neighbor','music']){
      await p.click('[data-replay="'+event+'"]')
      const result=await p.innerText('[data-reaction]')
      assert.ok(result.includes('Boh Boh')&&!result.includes('undefined'),result)
      if(event==='ball')assert.match(result,/nudge/)
      await snap(event)
      await p.click('.studio [data-size]')
      assert.equal(await p.innerText('[data-reaction]'),result)
      const contrast=await p.locator('.studio [data-size]').evaluate(el=>{
        function luminance(rgb) {
          const [r,g,b]=rgb.match(/\d+/g).map(v=>v/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
          return .2126*r+.7152*g+.0722*b
        }
        const style=getComputedStyle(el)
        const ink=luminance(style.color), surface=luminance(style.backgroundColor)
        return (Math.max(ink,surface)+.05)/(Math.min(ink,surface)+.05)
      })
      assert.ok(contrast>=4.5,'Active size toggle contrast ratio '+contrast)
      console.log(width,event,'Studio size contrast',contrast.toFixed(2),'saved recipe unchanged')
      await snap(event+'-small')
      await p.click('.studio [data-size]')
      assert.deepEqual(await current(),before)
    }
    await p.selectOption('[data-temperament]','Peppy')
    assert.match(await p.innerText('[data-reaction]'),/joy/)
    await p.selectOption('[name=hobby]','Fitness')
    assert.match(await p.innerText('[data-reaction]'),/warm/)
    assert.equal((await current()).personality,'Peppy')
    await p.selectOption('[data-temperament]','Normal')
    await p.selectOption('[name=hobby]','Education')
    assert.match(await p.innerText('[data-reaction]'),/closer/)
    assert.equal((await current()).personality,'Normal')
    await p.close()
    console.log(width,'4 events, 2 sizes, 2 changes')
  }
}finally{
  await browser.close()
  if(errors.length)console.log(errors)
}
