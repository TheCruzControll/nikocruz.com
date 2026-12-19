// Exercise the actual pointer path. Measure the rendered transform chain,
// including crossfades, in CSS pixels on the orthographic hill.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { recordPointer } from './motion-pointer.mjs'

const url=new URL(process.env.SITE||'http://localhost:5186')
assert.ok(['localhost','127.0.0.1'].includes(url.hostname))
const out=process.env.OUT||'planning/villager/verification/carry'
const phone=!!process.env.PHONE
const width=phone?390:1240, height=phone?844:800
const record=!!process.env.FILM
const probe=`
  window.measureCarry=id=>{
    const actor=people.get(id), {rig:r}=actor
    actor.base.updateMatrixWorld()
    const at=(obj,y=0)=>obj.localToWorld(new T.Vector3(0,y,0))
    const px=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)*d.scale
    const belt=r.legs[0].position.y
    const collar=at(r.torso,r.neck/r.height)
    const neck=px(collar,at(r.hinge))
    const hip=px(at(r.torso,belt),at(r.body,belt))
    const root=at(r.body)
    const head=at(r.hinge,.49)
    const fingers=r.hands.map(h=>at(h))
    return {neck,hip,angle:actor.body.rotation.z,
      reach:px(fingers[0],fingers[1]),headX:(head.x+d.w/2)*d.scale,headY:(d.h-head.y)*d.scale,
      center:(root.x+d.w/2)*d.scale,height:actor.height*d.scale,
      benchGap:(Math.abs(root.x-bench.root.position.x)-2*seatOffset*unit)*d.scale,
      abovePlank:(root.y-bench.root.position.y-seatLevel*unit)*d.scale,
      state:actor.play?.state||(actor.perch?'seat':'idle')}
  }
`
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const reports=[],errors=[]
try{
  for(const id of process.env.ONE?[process.env.ONE]:['Fashion','Boh Boh','Tech','Muay Thai','Yuzu','Mitzi']){
    const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:record?2:1,
      hasTouch:phone,isMobile:phone,reducedMotion:'no-preference'})
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))})
    await p.routeWebSocket('**/*',()=>{})
    await p.route('**/*',async route=>{
      const u=new URL(route.request().url())
      if(route.request().method()!=='GET'||u.origin!==url.origin)return route.abort()
      if(u.pathname.startsWith('/api/'))return route.fulfill({json:{guests:[],providers:[],cap:3,ttl:86400000,now:Date.now()}})
      if(u.pathname==='/src/guys/commons.mjs'){
        const r=await route.fetch()
        return route.fulfill({response:r,body:(await r.text()).replace('function inspect()',probe+'\n  function inspect()')})
      }
      return route.continue()
    })
    const start=Date.UTC(2026,5,5,18)
    await p.clock.install({time:start})
    await p.clock.pauseAt(start+1000)
    await p.goto(url.href)
    const tick=t=>p.clock.runFor(t)
    for(let i=0;i<175&&!await p.isVisible('[data-prop=bench]');i++)await tick(32)
    await p.locator('.dismiss').evaluateAll(els=>els[0]?.click())
    await tick(160)
    const measure=()=>p.evaluate(id=>window.measureCarry(id),id)
    assert.deepEqual(errors,[])
    const b=await measure()
    const x=Math.round(b.headX),y=Math.round(b.headY+6)
    const cdp=phone?await p.context().newCDPSession(p):null
    const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x===undefined?[]:[{x,y}]})
    const move=(x,y)=>phone?touch('touchMove',x,y):p.mouse.move(x,y)
    const clip={x:Math.max(0,Math.min(width-368,x-(id==='Yuzu'?292:184))),y:Math.min(height-482,Math.max(0,y-254)),width:368,height:482}
    const path=mkdtempSync(join(tmpdir(),'carry-'))
    const key=(phone?'phone-':'desktop-')+id.replaceAll(' ','-')
    if(record)await p.evaluate(recordPointer)
    if(phone)await touch('touchStart',x,y)
    else {await move(x,y);await p.mouse.down()}
    const samples=[]
    try{
      for(let i=0;i<120;i++){
        const u=Math.min(1,Math.max(0,(i-11)/13)),v=Math.min(1,Math.max(0,(i-35)/12))
        const s=f=>f*f*(3-2*f)
        const direction=x>width*.63?-1:1
        // Start Yuzu on the bench, but release beyond its edge on grass.
        const delta=id==='Yuzu'?s(u)*1.28+s(v)*.33:s(u)*.62-s(v)*.49
        if(i>=11&&i<=56)await move(x+direction*b.height*delta,y-b.height*(.81*s(u)-.15*s(v)))
        if(i===58){
          if(phone)await touch('touchEnd')
          else await p.mouse.up()
        }
        await tick(i%3===2?34:33)
        samples.push({frame:i,...await measure()})
        if(record)await p.screenshot({clip,path:join(path,String(i).padStart(3,'0')+'.png')})
      }
      if(record)execFileSync('ffmpeg',['-loglevel','error','-y','-framerate','30','-i',join(path,'%03d.png'),'-an','-vcodec','libx264','-pix_fmt','yuv420p','-crf','14','-movflags','+faststart',join(out,key+'.mp4')])
    }finally{rmSync(path,{recursive:true,force:true})}
    await p.close()
    writeFileSync(join(out,key+'.json'),JSON.stringify(samples,null,2))
    const engaged=samples.filter(s=>['held','falling','recover'].includes(s.state))
    const max=k=>Math.max(...engaged.map(s=>Math.abs(s[k])))
    const states=[...new Set(samples.map(s=>s.state))]
    const row={key,states,frames:engaged.length,neck:max('neck'),hip:max('hip'),tilt:max('angle'),span:max('reach')/b.height}
    reports.push(row)
    console.log(JSON.stringify(row))
    assert.ok(states.includes('held')&&states.includes('falling')&&states.includes('recover'),key)
    assert.equal(samples.at(-1).state,'idle')
    const touchdown=samples.find(s=>s.state==='recover')
    const fall=samples.slice(58,touchdown.frame+1)
    const jumps=fall.map((s,i)=>Math.abs(s.center-(fall[i-1]||s).center))
    if(!process.env.BASELINE){
      assert.ok(Math.max(...jumps)<b.height*.16,key+' shifted '+Math.max(...jumps)+'px in one frame')
      if(id==='Yuzu'){
        assert.ok(fall[0].benchGap>0,key+' must be released outside the board')
        const drift=Math.abs(touchdown.center-samples[57].center)
        assert.ok(drift<b.height*.33,key+' drifted '+drift+'px from the release')
        assert.ok(touchdown.benchGap>b.height*.14||touchdown.abovePlank>b.height*.17||
          touchdown.abovePlank < -b.height*1.2,key+' appears to stand on the bench')
      }
    }
  }
  assert.deepEqual(errors,[])
  if(!process.env.BASELINE)for(const {key,neck,hip} of reports){
    assert.ok(neck<.1 && hip<.1,key+' opened at the collar or waist')
  }
}finally{await browser.close()}
