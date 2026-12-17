import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdirSync, writeFileSync} from 'node:fs'

const base=new URL(process.env.SITE||'http://localhost:5186')
assert.ok(['localhost','127.0.0.1'].includes(base.hostname))
const dir=process.env.OUT||'planning/villager/proof/encounter'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[], report={}
try{
  const p=await browser.newPage({viewport:{width:1240,height:800}})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
  await p.route('**/api/**',r=>r.fulfill({json:{guests:[],providers:[],cap:3,ttl:86400000,now:Date.now()}}))
  await p.goto(base.href)
  const ball=p.locator('[data-prop="ball"]'), bench=p.locator('[data-prop="bench"]')
  await ball.waitFor({state:'visible',timeout:10000})
  await p.evaluate(async()=>{
    const url=performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname==='/src/edition.mjs')
    const {view}=await import(url?.name||'/src/edition.mjs')
    window.encounters=view.encounters
  })
  const check=()=>p.evaluate(()=>window.encounters.inspect())
  const snap=label=>p.screenshot({path:dir+'/'+label+'.png'})
  const viewports=[[320,650],[375,667],[390,844],[844,390],[768,1024],[1024,768],[1440,940],[1920,1080],[1240,800]]
  for(const [width,height] of viewports){
    await p.setViewportSize({width,height})
    await p.waitForTimeout(355)
    await snap('bench-'+width)
    const hits=await ball.evaluate(b=>{
      const box=b.getBoundingClientRect()
      const hits=Array.from(document.querySelectorAll('[data-guy]')).filter(el=>{
        const g=el.getBoundingClientRect()
        return box.right>g.left && box.left<g.right && box.bottom>g.top && box.top<g.bottom
      }).map(el=>el.dataset.guy)
      const bubble=document.querySelector('.speech:not([hidden])')?.getBoundingClientRect()
      const targets=[...document.querySelectorAll('[data-guy], [data-prop]')].filter(el=>el.offsetWidth)
      const obscured=[], outside=[], covered=[]
      for(const el of targets){
        const r=el.getBoundingClientRect(), key=el.dataset.guy||el.dataset.prop
        if(r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight)outside.push(key)
        if(!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))obscured.push(key)
        if(bubble&&bubble.right>r.left&&bubble.left<r.right&&bubble.bottom>r.top&&bubble.top<r.bottom)covered.push(key)
      }
      return {hits, obscured, outside, covered, count:targets.length, size:[box.width,box.height]}
    })
    report[width]=hits
    assert.deepEqual(hits.hits,[],width+'px tap targets')
    assert.equal(hits.count,9,width+'px residents and three props')
    assert.deepEqual(hits.outside,[],width+'px target beyond viewport')
    assert.deepEqual(hits.obscured,[],width+'px unreachable center')
    assert.deepEqual(hits.covered,[],width+'px greeting covers a target')
    assert.ok(hits.size.every(n=>n>=44),JSON.stringify(hits))
    assert.deepEqual((await check()).seats,[null,'Yuzu'])
  }
  for(const [id,move] of [['Boh Boh','nudge'],['Yuzu','peek'],['Fashion','watch']]){
    if(id==='Boh Boh')await ball.click()
    else assert.ok(await p.evaluate(id=>window.encounters.request('ball',id),id))
    const state=await check()
    assert.equal(state.ball,id)
    assert.equal(state.actions[id],move)
    assert.equal(await p.evaluate(()=>window.encounters.request('ball','Tech')),false)
    await p.waitForFunction(()=>window.encounters.inspect().passing,null,{timeout:12000})
    if(move==='nudge')assert.ok((await check()).contact)
    await snap(id+'-roll')
    await p.waitForFunction(()=>!window.encounters.inspect().ball,null,{timeout:16000})
    report[id]={start:state,finish:await check()}
    await snap(id+'-end')
  }
  await bench.click({position:{x:15,y:19}})
  assert.ok((await check()).seats.every(Boolean))
  assert.equal(await p.evaluate(()=>window.encounters.request('bench')),false)
  await p.waitForTimeout(3450)
  await snap('shared')
  const cat=p.locator('[data-guy="Yuzu"]')
  const box=await cat.boundingBox()
  await p.mouse.move(box.x+box.width/2,box.y+box.height/2)
  await p.mouse.down()
  await p.mouse.move(box.x-74,box.y-106,{steps:9})
  await p.waitForTimeout(530)
  assert.equal((await check()).seats[1],null)
  await snap('pickup')
  await p.mouse.up()
  await p.waitForTimeout(1550)
  await snap('release')
  assert.deepEqual(errors,[])
  writeFileSync(dir+'/results.json',JSON.stringify(report,null,2)+'\n')
  console.log('Six residents, record player, bench and ball verified at '+viewports.length+' sizes. Responses and seat release verified on desktop.')
}finally{
  console.log(JSON.stringify({errors,targets:Object.keys(report)}))
  await browser.close()
}
