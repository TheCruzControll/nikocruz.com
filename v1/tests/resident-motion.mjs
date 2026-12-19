// Record the real local hill at a controlled clock rate. This measures
// gesture timing and contact, not sustained device frame rate.
import { residents, valid } from '../src/guys/kit.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { recordPointer } from './motion-pointer.mjs'

const site=new URL(process.env.SITE||'http://localhost:5186')
assert.ok(['localhost','127.0.0.1'].includes(site.hostname))
const phone=!!process.env.PHONE
const out=process.env.OUT||'planning/villager/proof/motion'
const reel=process.env.REEL||'ball'
const landscape=reel==='neighbors'
const size=landscape?{width:844,height:390}:phone?{width:390,height:844}:{width:1240,height:800}
const fps=30
const twins=reel==='temperaments'||reel==='hobbies'
const guests=twins?[0,1].map(i=>{
  const recipe={...residents.Yuzu,fur:'Smoke',markings:'Mask',iris:'Olive',outfit:'Sweater',color:'Cream',eyeset:'Bright',name:i?'Nori':'Miso',
    personality:reel==='temperaments'?(i?'Peppy':'Snooty'):'Normal',
    hobby:reel==='hobbies'&&i?'Play':'Education'}
  assert.ok(valid(recipe))
  return {id:'guest-'+i,recipe,mine:false,expires:Date.now()+86400000}
}):[]
if(twins)assert.deepEqual(Object.keys(guests[0].recipe).filter(key=>guests[0].recipe[key]!==guests[1].recipe[key]).sort(),reel==='temperaments'?['name','personality']:['hobby','name'])
const scenes={
  temperaments:{seconds:10,events:[.74,5.7].flatMap(t=>[[t,'neighbor','guest-0'],[t,'neighbor','guest-1']])},
  hobbies:{seconds:12,events:[[.45,'ball','guest-0'],[6,'ball','guest-1']]},
  ball:{seconds:31,events:['Boh Boh','Yuzu','Fashion','Tech','Muay Thai','Mitzi'].map((id,i)=>[.65+5*i,'ball',id])},
  drop:{seconds:6,events:[[.4,'pickup','Yuzu'],[1.72,'release'],[3,'pickup','Boh Boh'],[4.38,'release']]},
  bench:phone
    ? {seconds:12,events:[[.5,'bench'],[8.1,'pickup','Yuzu'],[9.4,'release']]}
    : {seconds:9,events:[[.5,'bench'],[5.1,'pickup','Yuzu'],[6.4,'release']]},
  rally:{seconds:17,events:[[.5,'ball']]},
  seats:{seconds:19,events:[[.45,'bench'],[.46,'full']]},
  quiet:{seconds:60,events:[]},
  neighbors:{after:25,seconds:9,events:[]},
  butterfly:{seconds:31,events:['Boh Boh','Yuzu','Fashion','Tech','Muay Thai','Mitzi'].map((id,i)=>[.65+5*i,'butterfly',id])},
  hill:{seconds:12,events:[[.55,'music'],[6.7,'music'],[7.3,'neighbor','Boh Boh']]},
}
const scenario=scenes[reel]
assert.ok(scenario)
const name=(landscape?'landscape-':phone?'phone-':'desktop-')+reel
const scratch=mkdtempSync(join(tmpdir(),'resident-review-'))
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[],states=[],operations=[]
try{
  const p=await browser.newPage({viewport:size,deviceScaleFactor:1,reducedMotion:'no-preference'})
  await p.routeWebSocket('**/*',()=>{})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,280))})
  let edition
  await p.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url())
    if(url.origin!==site.origin||request.method()!=='GET')return route.abort()
    if(url.pathname==='/src/edition.mjs')edition=url.href
    if(url.pathname.startsWith('/api/'))return route.fulfill({json:{guests,next:guests[0]?.expires,providers:[],cap:3,ttl:86400000,now:Date.now()}})
    return route.continue()
  })
  await p.addInitScript(()=>{
    let seed=183228
    Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  })
  const start=Date.UTC(2026,5,5,18)
  await p.clock.install({time:start})
  await p.clock.pauseAt(start+1000)
  await p.goto(site.href,{waitUntil:'load'})
  for(let i=0;i<140&&!await p.isVisible('[data-prop=ball]');i++)await p.clock.runFor(32)
  assert.ok(await p.isVisible('[data-prop=ball]'),'Hill controls failed to load')
  if(twins){
    for(let i=0;i<100&&await p.locator('[data-guy=Guest]').count()<2;i++)await p.clock.runFor(32)
    assert.equal(await p.locator('[data-guy=Guest]').count(),2)
  }
  assert.ok(edition)
  await p.evaluate(async url=>{
    const {view}=await import(url)
    window.encounters=view.encounters
    await document.fonts.ready
  },edition)
  await p.clock.runFor(96)
  if(scenario.after)await p.clock.runFor(scenario.after*1000)
  const frames=fps*scenario.seconds
  let elapsed=0,last='',drag
  const landing=[]
  if(reel==='bench'||reel==='drop')await p.evaluate(recordPointer)
  for(let i=0;i<frames;i++){
    const time=Math.round((i+1)*1000/fps)
    for(const [when,action,id] of scenario.events){
      if(Math.round(when*fps)!==i)continue
      if(action==='full'){
        assert.equal(await p.evaluate(()=>window.encounters.request('bench')),false,'simultaneous seat')
      }else if(action==='pickup'){
        const box=await p.locator('[data-guy="'+id+'"]').boundingBox()
        assert.ok(box)
        const seated=await p.evaluate(selector=>{
          const el=document.querySelector(selector)
          const {x,y,width,height}=el.getBoundingClientRect()
          return [.22,.5,.78].map(u=>document.elementFromPoint(x+u*width,y+height*.5)?.dataset.guy)
        },'[data-guy="'+id+'"]')
        if(reel==='bench')assert.deepEqual(seated,[id,id,id],name+' neighbor covers the seated resident')
        drag={frame:i,x:box.x+box.width/2,y:box.y+box.height/2,
          dx:phone?-92:-180,dy:phone?-58:-81}
        if(reel==='drop'){
          const bench=await p.locator('[data-prop=bench]').boundingBox()
          drag.dx=bench.x+bench.width*(id==='Yuzu'?.75:.25)-drag.x
          drag.dy=bench.y+bench.height*.5-drag.y-box.height*(id==='Yuzu'?1.54:1.26)
        }
        await p.mouse.move(drag.x,drag.y)
        await p.mouse.down()
      }else if(action==='release'){
        drag=null
        await p.mouse.up()
      }else{
        const accepted=await p.evaluate(([event,id])=>window.encounters.request(event,id),[action,id])
        assert.equal(accepted,true,action+' '+(id||'')+' refused at '+i)
      }
      operations.push({frame:i,action,id})
    }
    if(drag){
      const t=Math.min(1,(i-drag.frame)/(.91*fps))
      const s=t*t*(3-2*t)
      await p.mouse.move(drag.x+s*drag.dx,drag.y+s*drag.dy-28*Math.sin(Math.PI*s))
    }
    await p.clock.runFor(time-elapsed)
    elapsed=time
    const state=await p.evaluate(()=>window.encounters.inspect())
    if(reel==='drop'||(reel==='bench'&&i>=fps*5)){
      const pose=await p.locator('[data-guy=Yuzu]').evaluate(el=>el.dataset.landing||el.dataset.motion||'standing')
      if(pose!==landing.at(-1))landing.push(pose)
    }
    if(JSON.stringify(state)!==last){
      states.push({frame:i,...state})
      last=JSON.stringify(state)
    }
    const path=join(scratch,String(i).padStart(4,'0')+'.png')
    await p.screenshot({path,scale:'css',timeout:10000})
  }
  assert.deepEqual(errors,[])
  writeFileSync(join(out,name+'.json'),JSON.stringify({fps,frames,operations,landing,states},null,2)+'\n')
  if(twins)writeFileSync(join(out,name+'-recipes.json'),JSON.stringify(guests.map(g=>g.recipe),null,2)+'\n')
  const input=['-loglevel','error','-y','-framerate',String(fps),'-i',join(scratch,'%04d.png')]
  const file=join(out,name+'.mp4')
  execFileSync('ffmpeg',[...input,'-an','-vcodec','libx264','-pix_fmt','yuv420p','-crf','15','-movflags','+faststart',file])
  const {streams}=JSON.parse(execFileSync('ffprobe',['-loglevel','error','-show_streams','-of','json',file]))
  assert.equal(streams.length,1)
  assert.equal(Number(streams[0].nb_frames),frames)
  if(reel==='neighbors'){
    const nod=states.find(s=>s.actions.Tech==='nod')
    const reply=states.find(s=>s.actions['Muay Thai']==='nod')
    assert.ok(nod&&reply&&reply.frame>nod.frame,'expected an exchange of nods')
  }
  if(phone&&reel==='quiet'){
    const sits=states.filter(s=>s.actions['Boh Boh']==='sit')
    assert.ok(sits.some(s=>!s.seats.includes('Boh Boh')),'no rest on the grass')
    for(const s of states){
      const resting=Object.keys(s.actions).filter(id=>s.actions[id]==='sit'&&!s.seats.includes(id))
      assert.ok(resting.length<=1,'overlapping grass breaks at frame '+s.frame)
    }
    assert.ok(states.some(s=>s.frame>sits[0].frame&&s.actions['Boh Boh']==='sniff'))
  }
  if(reel==='temperaments'){
    assert.ok(states.some(s=>s.actions['guest-0']==='peek'&&s.actions['guest-1']==='joy'),JSON.stringify(states[1]))
    assert.ok(states.some(s=>s.frame>=5.7*fps&&s.actions['guest-0']==='nod'&&s.actions['guest-1']==='wave'),'second greeting')
  }
  if(reel==='hobbies'){
    assert.ok(states.some(s=>s.ball==='guest-0'&&s.actions['guest-0']==='watch'))
    assert.ok(states.some(s=>s.ball==='guest-1'&&s.contact))
  }
  if(reel==='rally'){
    const stops=states.filter((s,i)=>s.contact&&!states[i-1]?.contact).map(s=>s.ball)
    assert.deepEqual(stops,['Boh Boh','Muay Thai','Boh Boh','Muay Thai'])
    assert.equal(states.at(-1).ball,null)
    const after=states.slice(states.findLastIndex(s=>s.ball)+1)
    assert.ok(after.some(s=>s.actions['Muay Thai']==='nod'))
    assert.ok(after.every(s=>s.actions['Muay Thai']!=='warm'))
  }
  if(reel==='seats'){
    assert.ok(states.some(s=>s.seats.every(Boolean)))
    assert.ok(states.some(s=>s.leaving.length))
    assert.deepEqual(states.at(-1).seats,[null,'Yuzu'])
    assert.ok(await p.evaluate(()=>window.encounters.request('bench')),'seat failed to release')
  }
  if(reel==='ball'){
    assert.ok(states.some(s=>s.contact&&s.ball==='Boh Boh'))
    assert.ok(states.some(s=>s.passing&&s.ball==='Yuzu'&&!s.contact))
    assert.ok(states.some(s=>s.passing&&s.ball==='Fashion'&&!s.contact))
    assert.ok(states.some(s=>s.passing&&s.ball==='Tech'&&!s.contact))
    assert.ok(states.some(s=>s.contact&&s.ball==='Muay Thai'))
    assert.equal(states.at(-1).ball,null)
  }
  if(reel==='butterfly'){
    for(const [,event,id] of scenario.events)assert.ok(states.some(s=>s[event]===id),'Missing visitor by '+id)
    assert.equal(states.at(-1).butterfly,null)
  }
  if(reel==='hill'){
    assert.ok(states.some(s=>s.music&&s.actions.Yuzu==='peek'))
    assert.ok(states.every(s=>!s.sound))
    assert.ok(!states.at(-1).music&&states.every(s=>!('timer' in s)))
  }
  if(reel==='drop'){
    assert.deepEqual(landing,['standing','held','falling','standing'])
    assert.deepEqual(states.at(-1).seats,['Boh Boh','Yuzu'])
  }
  if(reel==='bench'){
    assert.deepEqual(landing,['standing','held','falling','paws','standing'])
    assert.ok(states.some(s=>s.seats.every(Boolean)))
    assert.equal(states.at(-1).seats[1],null)
    assert.ok(states.at(-1).seats[0],'the other sitter stays on the bench')
  }
  console.log(file,frames,'frames,',operations.length,'requests,',states.length,'state changes')
}finally{
  await browser.close()
  rmSync(scratch,{recursive:true,force:true})
}
