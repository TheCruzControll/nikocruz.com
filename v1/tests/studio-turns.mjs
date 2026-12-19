// Use an empty, isolated local Worker for guest storage. Only the external
// provider transport is simulated. No prompt text or keys go into the report.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { automaticModel, generate } from '../server/generate.mjs'
import { disposition, residents, valid } from '../src/guys/kit.mjs'
import { familiarLine } from '../src/guys/interests.mjs'

const origin = new URL(process.env.BASE || 'http://localhost:8796')
assert.ok(['localhost','127.0.0.1'].includes(origin.hostname))
const out=process.env.OUT||'planning/villager/verification/turns'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({baseURL:origin.href,viewport:{width:1240,height:800}})
page.setDefaultTimeout(7500)
const attempts=[],writes=[],errors=[],checks=[]
const set=(field,value,op='set')=>({op,field,value})
const guest=()=>page.evaluate(async()=> (await (await fetch('/api/hill')).json()).guests)
const draft=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('little-guy-draft')))
const path='/playground/little-guy-studio'
const snap=async id=>{
  await page.waitForTimeout(240)
  await page.screenshot({path:out+'/'+id+'.png'})
}
let operations
let canShare=false
let ownId
page.on('pageerror',e=>errors.push(e.message))
await page.route('**/*',async route=>{
  const req=route.request(), url=new URL(req.url())
  if(url.origin!==origin.origin)return route.abort()
  if(url.pathname==='/api/describe'){
    const {prompt,context,...extras}=req.postDataJSON()
    assert.deepEqual(extras,{})
    const selected=automaticModel(['openai','anthropic'])
    const model=selected.id, effort='low'
    const mock=async(_,options)=>{
      const wire=JSON.parse(options.body)
      const input=JSON.parse(wire.input||wire.messages[0].content)
      assert.deepEqual(context.draft,input.draft)
      assert.equal(wire.model,model)
      assert.equal(wire.reasoning?.effort||wire.output_config.effort,effort)
      const bytes=Buffer.byteLength(options.body)
      assert(bytes<=12288)
      attempts.push({mode:context.mode,revision:context.revision,draft:context.draft,fields:operations.map(o=>o.field),model,effort,bytes})
      const text=JSON.stringify({operations})
      return Response.json(wire.input?{status:'completed',output:[{type:'message',content:[{type:'output_text',text}]}]}:
        {stop_reason:'end_turn',content:[{type:'text',text}]})
    }
    const result=await generate({},selected,effort,prompt,mock,context)
    return result?route.fulfill({json:result}):route.fulfill({status:502,json:{error:'invalid'}})
  }
  if(url.pathname==='/api/hill'&&req.method()==='GET'){
    const response=await route.fetch()
    const json=await response.json()
    return route.fulfill({response,json:{...json,providers:['openai','anthropic']}})
  }
  if(req.method()!=='GET'){
    writes.push(req.method()+' '+url.pathname)
    if(!canShare||url.pathname!=='/api/hill')return route.abort()
  }
  return route.continue()
})
const ask=async(id,words,fixture)=>{
  const before=await draft(),count=attempts.length
  operations=fixture
  await page.click(count?'[data-edit-ai]':'[data-create=ai]')
  await page.fill('textarea',words)
  await page.click('[data-ai]')
  await page.waitForSelector('[data-save]')
  assert.equal(attempts.length,count+(fixture?1:0))
  if(before&&fixture)assert.deepEqual(attempts.at(-1).draft,before)
  const after=await draft()
  assert.ok(valid(after))
  assert.equal(await page.isChecked('[name=persist]'),false)
  checks.push({id,changed:Object.keys(after).filter(k=>before?.[k]!==after[k]),calls:attempts.length,writes:writes.length})
  assert.deepEqual(errors,[])
  await snap(id)
  return after
}
try{
  await page.goto(path)
  await page.waitForSelector('.studio canvas[data-ready]')
  assert.deepEqual(await guest(),[],'Use a clean isolated local Worker')
  const cat=await ask('01-cat','Make a sleepy calico in a cream sweater. She loves playing with a ball.',[
    set('head','Cat'),set('markings','Calico'),set('hobby','Play'),set('expression','Sleepy'),set('energy','15'),
    set('outfit','Sweater'),set('color','Cream')])
  assert.equal(attempts[0].mode,'create')
  assert.deepEqual([cat.head,cat.markings,cat.hobby,cat.expression,cat.energy,cat.outfit,cat.color],['Cat','Calico','Play','Sleepy',15,'Sweater','Cream'])
  const jacket=await ask('02-jacket','Give her a denim jacket. Keep the rest.',[set('outfit','Denim jacket')])
  assert.deepEqual(jacket,{...cat,outfit:'Denim jacket',color:'Original'})
  await page.click('[data-tab=eyes]')
  await page.click('[data-part=iris][data-pick=Amber]')
  await page.click('[data-tab=personality]')
  await page.click('.studio-alternates:visible summary')
  await page.fill('[name=sociability]','63')
  const manual=await draft()
  assert.deepEqual(manual,{...jacket,iris:'Amber',sociability:63})
  const reserved=await ask('03-aloof','Make her a little more aloof. Keep her coat.',[set('sociability','-8','adjust')])
  assert.deepEqual(reserved,{...manual,sociability:55})
  assert.equal(await page.innerText('.feedback'),'Sociability · 63 → 55')
  assert.ok(await page.isVisible('[name=sociability]'))
  assert.deepEqual(await ask('04-undo','Undo that.'),manual)
  assert.equal(await page.innerText('.feedback'),'Undid · Sociability · 55 → 63')
  assert.deepEqual(await ask('04-redo','Redo.'),reserved)
  assert.equal(await page.innerText('.feedback'),'Redid · Sociability · 63 → 55')
  assert.ok(await page.isVisible('[name=sociability]'))
  const peppy=await ask('05-peppy','Try Peppy B, but keep her energy low and her hobby the same.',[set('personality','Peppy'),set('subtype','B'),set('energy','15')])
  assert.deepEqual(peppy,{...reserved,...disposition('Peppy'),subtype:'B',energy:15})
  await page.click('.feedback summary')
  const rail=await page.locator('.tabstrip').evaluate(el=>el.scrollHeight-el.clientHeight)
  assert.ok(rail<=1,'A change list should leave all eleven desktop tabs in view, overflow '+rail)
  assert.doesNotMatch(await page.innerText('.feedback'),/Subtype/)
  const differences=Object.keys(peppy).filter(key=>peppy[key]!==reserved[key])
  assert.equal(await page.locator('.feedback li').count(),differences.length)
  for(const key of differences){
    const value=r=>key==='subtype'?familiarLine(r,3):r[key]
    assert.ok((await page.innerText('.feedback')).includes(value(reserved)+' → '+value(peppy)))
  }
  assert.ok(await page.locator('.feedback ul').evaluate(el=>el.scrollHeight<=el.clientHeight+1))
  await snap('05-changes')
  await page.click('[data-undo]')
  assert.deepEqual(await draft(),reserved)
  await page.click('[data-redo]')
  assert.deepEqual(await draft(),peppy)
  assert.deepEqual(await ask('06-replay','Show me how she reacts to a butterfly.',[set('event','butterfly','show')]),peppy)
  const response=await page.innerText('[data-reaction]')
  assert.ok(response.length>0)
  await page.click('[data-replay=butterfly]')
  assert.equal(await page.innerText('[data-reaction]'),response)
  const final=await ask('07-boots','Just give her the same boots as Niko. Don’t change the jacket.',[set('shoes','Combat boots')])
  assert.deepEqual(final,{...peppy,shoes:residents.Fashion.shoes})
  assert.equal(attempts.length,6)
  assert.ok(attempts.slice(1).every(a=>a.mode==='edit'))
  await page.click('[data-edit-ai]')
  await page.fill('textarea','Give her the blue one')
  await page.click('[data-ai]')
  await page.waitForSelector('[data-answer="Blue eyes"]:visible')
  assert.deepEqual(await draft(),final)
  await page.click('[data-answer="Blue eyes"]')
  assert.deepEqual(await draft(),{...final,iris:'Sky'})
  await page.click('[data-undo]')
  assert.deepEqual(await draft(),final)
  assert.deepEqual(writes,[])
  await page.click('[data-save]')
  await page.waitForSelector('[data-guy=Guest]')
  assert.deepEqual(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('little-guy-private'))),final)
  assert.deepEqual(await guest(),[])
  assert.deepEqual(writes,[])
  await snap('08-private')
  const other=await browser.newPage({baseURL:origin.href})
  await other.goto('/')
  await other.waitForSelector('[data-guy=Fashion]')
  assert.equal(await other.locator('[data-guy=Guest]').count(),0)
  await page.goto(path)
  await page.click('[data-create=manual]')
  assert.deepEqual(await draft(),final)
  await page.check('[name=persist]')
  assert.deepEqual(writes,[])
  canShare=true
  await page.click('[data-save]')
  await page.waitForSelector('[data-guy=Guest]')
  const [posted]=await guest()
  ownId=posted.id
  assert.deepEqual(posted.recipe,final)
  assert.equal(posted.mine,true)
  assert.ok(posted.expires>Date.now())
  assert.deepEqual(writes,['POST /api/hill'])
  await other.reload()
  await other.waitForSelector('[data-guy=Guest]')
  const [seen]=await other.evaluate(async()=> (await (await fetch('/api/hill')).json()).guests)
  assert.deepEqual(seen,{...posted,mine:false})
  await other.screenshot({path:out+'/08-shared.png'})
  assert.deepEqual(errors,[])
  writeFileSync(out+'/checks.json',JSON.stringify({checks,attempts,writes,secondBrowser:true},null,2)+'\n')
  console.log('Eight steps, six mock model calls, zero automatic writes, one explicit share and a matching second session.')
}finally{
  if(canShare){
    const mine=(await guest()).find(g=>g.mine && (!ownId||g.id===ownId))
    if(mine)await page.evaluate(async id=>fetch('/api/hill',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})}),mine.id)
  }
  await browser.close()
}
