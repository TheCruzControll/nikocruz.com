// Only local tryouts. Visits must not write a public guest or contact an AI provider.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium, webkit } from 'playwright-core'
import { personalities, personalityOf, villageLook } from '../src/guys/kit.mjs'
import { reactions } from '../src/guys/village-motion.mjs'

const base = new URL(process.env.BASE || 'http://127.0.0.1:8787')
if (!['localhost','127.0.0.1'].includes(base.hostname)) throw Error('Local tests only')
const dir = process.env.OUT || 'planning/villager'
mkdirSync(dir,{recursive:true})
const wk = process.env.ENGINE === 'webkit'
const browser = wk ? await webkit.launch() : await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors = []
try {
  for (const mobile of [false,true]) {
    const size = mobile ? {width:390,height:844} : {width:1280,height:800}
    const p = await browser.newPage({baseURL:base.origin,viewport:size,hasTouch:mobile,isMobile:mobile})
    p.setDefaultTimeout(8500)
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',route=>{
      const req = route.request()
      if(new URL(req.url()).origin !== base.origin) return route.abort()
      if(req.method()!=='GET') {
        errors.push('Unexpected write to '+req.url())
        return route.abort()
      }
      return route.continue()
    })
    const snap=key=>p.screenshot({path:dir+'/'+(wk?'wk':'cr')+size.width+'-'+key+'.png'})
    const current=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('little-guy-draft')))
    const tab=k=>p.click('[data-tab='+k+']')
    await p.goto('/playground/little-guy-studio')
    await p.waitForSelector('.studio canvas[data-ready]')
    await p.click('[data-create=manual]')
    await tab('body')
    await p.click('.studio-alternates summary')
    await p.click('[data-village]')
    assert.deepEqual(await current(),villageLook)
    assert.equal(await p.isChecked('[name=persist]'),false)
    await p.waitForTimeout(720)
    await snap('wave')
    await p.click('[data-undo]')
    assert.notEqual((await current()).head,'Village')
    await p.click('[data-redo]')
    assert.deepEqual(await current(),villageLook)
    await tab('pose')
    for(const key of Object.keys(reactions)){
      await p.click('[data-gesture='+key+']')
      await p.waitForTimeout(90)
    }
    await tab('personality')
    assert.equal(await p.inputValue('[data-temperament]'),'Niko')
    for(const name of Object.keys(personalities)){
      await p.selectOption('[data-temperament]',name)
      assert.equal(personalityOf(await current()),name)
    }
    await p.selectOption('[data-temperament]','Peppy')
    await p.click('[data-replay]')
    assert.match(await p.innerText('[data-reaction]'),/jumps/)
    await p.focus('[name=energy]')
    await p.keyboard.press('ArrowLeft')
    assert.equal(await p.inputValue('[data-temperament]'),'')
    await p.selectOption('[data-temperament]','Niko')
    await p.click('[data-replay]')
    assert.match(await p.innerText('[data-reaction]'),/watches/)
    await p.waitForTimeout(640)
    await snap('personality')
    await tab('tops')
    await p.click('[data-part=outfit][data-pick=Tech]')
    await tab('pose')
    assert.equal(await p.isVisible('[data-moves]'),false)
    await tab('body')
    await p.click('[data-village]')
    await p.click('[data-save]')
    await p.waitForSelector('[data-guy=Guest][aria-label="Meet Niko"]')
    assert.deepEqual(await p.evaluate(()=>JSON.parse(sessionStorage.getItem('little-guy-private'))),villageLook)
    await p.waitForTimeout(720)
    await snap('guest')
    await p.keyboard.press('Escape')
    await p.waitForTimeout(3100)
    await p.click('[data-guy=Guest]')
    await p.waitForSelector('[data-person=Guest]')
    assert.deepEqual(errors,[])
    console.log(wk?'WebKit':'Chrome',size.width,'Studio, preferences, gestures and private hill OK')
    await p.close()
  }
} finally {
  await browser.close()
}
