import {chromium} from 'playwright-core'
import {mkdirSync,renameSync} from 'node:fs'
import {residents} from '../src/guys/kit.mjs'
import assert from 'node:assert/strict'

const url=new URL('/playground/little-guy-studio',process.env.SITE||'http://localhost:5186')
assert.ok(['localhost','127.0.0.1'].includes(url.hostname))
const out=process.env.OUT||'planning/villager/proof/studio-starters'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
  for (const width of [1280,390]) {
    const phone=width<500, size={width,height:phone?844:800}
    const p=await browser.newPage({viewport:size,isMobile:phone,hasTouch:phone,
      recordVideo:process.env.RECORD?{dir:out,size}:undefined})
    p.setDefaultTimeout(12000)
    const video=p.video()
    const errors=[]
    let attempts=0,classic=0,release
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',async route=>{
      const req=route.request(),target=new URL(req.url())
      if(target.origin!==url.origin)return route.abort()
      if(/\/cast(?:-[\w-]+)?\.bin$/.test(target.pathname))classic++
      if(target.pathname==='/api/hill'&&req.method()==='GET')
        return route.fulfill({json:{guests:[],providers:['openai'],cap:3,ttl:86400000,now:Date.now()}})
      if(target.pathname==='/api/describe'){
        const {context}=req.postDataJSON()
        attempts++
        if(attempts===1)return route.fulfill({status:502,json:{error:'unavailable'}})
        if(attempts===3)await new Promise(resolve=>{release=resolve})
        return route.fulfill({json:{revision:context.revision,operations:[{field:'hat',op:'set',value:attempts===2?'Star frames':'Heart frames'}]}})
      }
      if(req.method()!=='GET'){errors.push(req.method()+' '+target.pathname);return route.abort()}
      return route.continue()
    })
    const get=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('little-guy-draft')))
    const press=s=>phone?p.tap(s):p.click(s)
    const snap=async(name,delay=370)=>{
      await p.waitForTimeout(delay)
      assert.deepEqual(errors,[])
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
      await p.screenshot({path:out+'/'+width+'-'+name+'.png'})
    }
    await p.goto(url.href)
    await p.waitForSelector('.turntable canvas[data-ready]')
    await p.waitForFunction(()=>[...document.querySelectorAll('[data-start-with] img')].every(i=>i.naturalWidth>0))
    await snap('start')
    for(const [id,r] of Object.entries(residents)){
      const button=p.locator('[data-start-with="'+id+'"]')
      if(phone)await button.tap()
      else await button.press('Enter')
      assert.equal(await p.getAttribute('.studio','data-step'),'editor')
      assert.deepEqual(await get(),r)
      assert.equal(await p.isChecked('[name=persist]'),false)
      if(id==='Fashion') assert.ok(await p.isDisabled('[data-undo]'))
      await snap(id.replaceAll(' ','-'))
      if(['Fashion','Boh Boh','Tech'].includes(id)){
        await press('[data-tab=accessories]')
        const hat=id==='Tech'?'Star frames':'Heart frames'
        await press('[data-part=hat][data-pick="'+hat+'"]')
        assert.deepEqual(await get(),{...r,hat})
        await snap(r.head+'-frames')
        await press('[data-turn="1"]')
        await snap(r.head+'-angle')
        await press('[data-tab=pose]')
        await press('[data-gesture=walk]')
        await snap(r.head+'-walk',570)
        await p.waitForTimeout(1130)
        await press('[data-tab=personality]')
        await press('[data-replay=music]')
        assert.equal((await get()).hobby,r.hobby)
        await snap(r.head+'-music',720)
        await p.waitForTimeout(1150)
      }
      if(id!=='Muay Thai')await press('[data-back]')
    }
    assert.equal(classic,0,'modern starters should never download legacy geometry')
    const before=await get()
    await press('[data-edit-ai]')
    await p.fill('.studio textarea','Give me star frames')
    await press('[data-ai]')
    await p.getByText('Retry',{exact:true}).waitFor()
    assert.deepEqual(await get(),before)
    await snap('retry')
    await press('[data-ai]')
    await p.waitForSelector('[data-save]')
    assert.deepEqual(await get(),{...before,hat:'Star frames'})
    await snap('corrected',660)
    assert.equal(await p.innerText('.feedback'),'Accessories · '+before.hat+' → Star frames')
    const fit=p.locator('.studio [name=fit]')
    await fit.scrollIntoViewIfNeeded()
    assert.ok((await fit.boundingBox()).y+(await fit.boundingBox()).height<=(await p.locator('.feedback').boundingBox()).y)
    await press('[data-edit-ai]')
    await p.fill('.studio textarea','Try heart frames')
    await press('[data-ai]')
    await p.getByText('Stop',{exact:true}).waitFor()
    await snap('waiting')
    await press('[data-manual]')
    assert.equal(await p.innerText('[data-message]'),'Stopped. Nothing changed.')
    assert.equal(await p.inputValue('.studio textarea'),'Try heart frames')
    await snap('stopped')
    release()
    await press('[data-manual]')
    await p.waitForSelector('[data-save]')
    assert.deepEqual(await get(),{...before,hat:'Star frames'})
    await press('[data-tab=body]')
    await press('.studio-alternates summary')
    await snap('classic-choice')
    await press('[data-village]')
    await p.waitForSelector('.turntable canvas[data-ready]')
    assert.equal(classic,1)
    await snap('classic')
    assert.equal(await p.locator('.parts').evaluate(el=>el.scrollTop),0)
    await press('[data-undo]')
    assert.deepEqual(await get(),{...before,hat:'Star frames'})
    await press('[data-help]')
    assert.match(await p.innerText('#persist-tip'),/this tab.*24 hours/)
    await snap('privacy')
    await p.keyboard.press('Escape')
    assert.equal(await p.isVisible('#persist-tip'),false)
    await press('[name=persist]')
    assert.equal(await p.innerText('[data-save]'),'Share')
    await snap('public-choice')
    await press('[name=persist]')
    assert.equal(await p.innerText('[data-save]'),'Save')
    await snap('private-choice')
    await press('[data-save]')
    await p.waitForSelector('[data-guy=Guest]')
    await snap('private-hill',1000)
    const covers=await p.evaluate(()=>{
      const a=document.querySelector('.speech').getBoundingClientRect()
      return [...document.querySelectorAll('[data-prop]')].filter(el=>{
        const b=el.getBoundingClientRect()
        return a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top
      }).map(el=>el.dataset.prop)
    })
    assert.deepEqual(covers,[])
    console.log(width,'private guest greeting leaves all prop controls clear')
    const heights=await Promise.all(['Guest','Muay Thai'].map(async name=>
      (await p.locator('[data-guy="'+name+'"]').first().boundingBox()).height))
    assert.ok(Math.abs(heights[0]/heights[1]-1)<.06,'Guest and resident heights '+heights.join(', '))
    await p.evaluate(()=>{
      window.observedSteps=[]
      const observer=new MutationObserver(()=>{
        const step=document.querySelector('.studio')?.dataset.step
        if(step) window.observedSteps.push(step)
      })
      observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-step']})
    })
    await press('.speak.open-maker')
    await p.waitForSelector('.turntable canvas[data-ready]')
    assert.deepEqual(await p.evaluate(()=>[...new Set(window.observedSteps)]),['editor'])
    assert.equal(await p.locator('.parts').evaluate(el=>el.scrollTop),0)
    assert.deepEqual(await get(),{...before,hat:'Star frames'})
    await snap('reopened')
    console.log(width,'Edit or remove opens directly in the editor, scrollTop 0, draft matches, no intervening start screen')
    await p.close()
    if(video)renameSync(await video.path(),out+'/'+width+'-flow.webm')
    console.log(width,'six exact starters, three fits, animation, retry, cancel, legacy switch, private round trip')
  }
} finally {await browser.close()}
