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
    const current=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('little-guy-draft')))
    const before=await current()
    const snap=async id=>{
      await p.waitForTimeout(125)
      await p.screenshot({path:out+'/'+width+'-'+id+'.png'})
      assert.deepEqual(errors,[])
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    }
    await p.click('[data-tab=pose]')
    const canvas = p.locator('.turntable canvas')
    // Wait for the queued WebGL frame, then compare the visible pixels.
    // The compositor can round an unchanged channel by one level out of 255.
    const snapshotPose = async () => {
      await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
      const png = await canvas.screenshot()
      return p.evaluateHandle(async data => {
        const image = new Image()
        image.src = 'data:image/png;base64,' + data
        await image.decode()
        const {width,height} = image
        const ctx = new OffscreenCanvas(width,height).getContext('2d')
        ctx.drawImage(image,0,0)
        return ctx.getImageData(0,0,width,height)
      },png.toString('base64'))
    }
    const samePose = (a,b) => a.evaluate((first,second) =>
      first.width===second.width && first.height===second.height &&
      first.data.every((v,i)=>Math.abs(v-second.data[i])<=1), b)
    const idle = await snapshotPose()
    const poses = [idle]
    assert.equal(await p.locator('[data-gesture]').count(),6)
    for (const move of await p.locator('[data-gesture]').all()) {
      const label = await move.innerText()
      await move.click()
      assert.equal(await move.getAttribute('aria-pressed'),'true')
      const frame = await snapshotPose()
      for (const previous of poses)
        assert.ok(!await samePose(previous,frame),label+' needs its own still preview')
      poses.push(frame)
      await snap(label)
      assert.ok(await samePose(frame,await snapshotPose()),label+' moved under reduced motion')
    }
    await p.click('[data-turn="1"]')
    assert.ok(!await samePose(poses.at(-1),await snapshotPose()),'The held preview can be turned')
    await p.click('[data-turn="-1"]')
    assert.ok(await samePose(poses.at(-1),await snapshotPose()),'The same gesture stays on display')
    await p.click('[data-gesture][aria-pressed=true]')
    assert.ok(await samePose(idle,await snapshotPose()),'Tapping again returns to the saved pose')
    assert.deepEqual(await current(),before)
    await p.click('[data-tab=personality]')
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
    await p.selectOption('[data-temperament]','Snooty')
    const captions = new Set()
    for(const event of ['neighbor','music','butterfly','ball']){
      await p.click('[data-replay="'+event+'"]')
      captions.add(await p.innerText('[data-reaction]'))
    }
    assert.equal(captions.size,4,'Repeated gestures should still describe each encounter')
    await p.click('.parts details summary')
    await p.locator('[name=curiosity]').press('ArrowDown')
    assert.equal(await p.locator('[data-replay][aria-pressed=true]').count(),0)
    assert.equal(await p.innerText('[data-reaction]'),'')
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
