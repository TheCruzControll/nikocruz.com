// Exercise real hit targets with a full hill. No writes or remote requests.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdirSync,writeFileSync} from 'node:fs'
import {residents, starter} from '../src/guys/kit.mjs'

const site = new URL(process.env.SITE||'http://localhost:5186/')
assert.ok(['localhost','127.0.0.1'].includes(site.hostname))
const out=process.env.OUT||'planning/villager/proof/full-hill'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[],bounds=[]
try{
  const p=await browser.newPage({reducedMotion:'reduce'})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,260))})
  const looks=[residents.Tech,residents['Boh Boh'],residents.Fashion]
  const covers=[[320,568],[320,650],[375,667],[390,844],[768,1024],[844,390],[1024,768],[1240,800],[1440,940],[1920,1080]]
  await p.route('**/*',route=>{
    const request=route.request(), url=new URL(request.url())
    if(url.origin!==site.origin||request.method()!=='GET')return route.abort()
    if(!url.pathname.startsWith('/api/'))return route.continue()
    const now=Date.now()
    const guests=looks.map((r,i)=>({
      id:'guest-'+i, mine:false, expires:now+86400000,
      recipe:{...r,name:['Pip','Miso','Otis'][i]}
    }))
    return route.fulfill({json:{guests,providers:[],cap:3,ttl:86400000,now,next:guests[0].expires}})
  })
  for(const fixture of ['current','saved']){
    if(fixture==='saved')looks.splice(0,3,...[5,6,4].map(i=>starter(i)))
    await p.goto(site.href)
    await p.locator('[data-guy=Guest]').nth(2).waitFor({timeout:11000})
    await p.evaluate(()=>document.fonts.ready)
    for(const [width,height] of covers){
      await p.setViewportSize({width,height})
      await p.waitForTimeout(295)
      const result=await p.evaluate(()=>{
        const frames={},problems=[]
        const visible=Array.from(document.querySelectorAll('[data-guy], [data-prop]')).filter(e=>e.offsetWidth)
        for(const el of visible){
          const key=el.dataset.guy==='Guest'?'guest-'+visible.indexOf(el):el.dataset.guy||el.dataset.prop
          const r=el.getBoundingClientRect()
          frames[key]=[r.x,r.y,r.width,r.height].map(Math.round)
          if(el.dataset.guy && Math.min(r.width,r.height)<43.9)problems.push(key+' has a small hit target')
          if(r.x<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5)problems.push(key+' runs off screen')
          const front=document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5)
          if(!el.contains(front))problems.push(key+' behind '+(front?.dataset.guy||front?.dataset.prop||front?.className))
        }
        // Both centers can be tappable even when a guest hides a face.
        for(const [id,[x,y,w,h]] of Object.entries(frames)){
          if(!id.startsWith('guest-'))continue
          for(const [name,[l,t,v,z]] of Object.entries(frames)){
            if(id===name||['ball','bench','music'].includes(name))continue
            const overlap=Math.max(0,Math.min(x+w,l+v)-Math.max(x,l))*
              Math.max(0,Math.min(y+h,t+z)-Math.max(y,t))
            if(overlap>.1*Math.min(w*h,v*z))problems.push(id+' overlaps '+name)
          }
        }
        const greetings=[]
        const speech=document.querySelector('#greeting')
        for(const guest of visible.filter(el=>el.dataset.guy==='Guest')){
          guest.focus({preventScroll:true})
          guest.click()
          const name=guest.getAttribute('aria-label').slice('Meet '.length)
          const r=speech.getBoundingClientRect(), b=guest.getBoundingClientRect()
          const gap=Math.round(Math.hypot(Math.max(0,r.left-b.right,b.left-r.right),Math.max(0,r.top-b.bottom,b.top-r.bottom)))
          if(!r.width||!speech.textContent.includes(name)||guest.getAttribute('aria-expanded')!=='true')problems.push('Missing greeting for '+name)
          const tag=guest.querySelector('.speaker-name')
          if(gap>30 && tag?.textContent!==name)problems.push(name+' missing speaker label')
          if(innerWidth>=1024 && gap>30)problems.push(name+' too far from greeting: '+gap)
          for(const node of [speech,tag].filter(Boolean)){
            const a=node.getBoundingClientRect()
            if(a.left<0||a.right>innerWidth||a.top<0||a.bottom>innerHeight)problems.push(name+' greeting outside hill')
            for(const other of visible){
              if(other===guest && node===tag)continue
              const o=other.getBoundingClientRect()
              if(a.left<o.right && a.right>o.left && a.top<o.bottom && a.bottom>o.top)
                problems.push(name+' '+(node===tag?'label':'greeting')+' covers '+(other.dataset.guy||other.dataset.prop))
            }
          }
          greetings.push({name,gap,tagged:!!tag})
          speech.querySelector('.dismiss').click()
          if(document.querySelector('.speaker-name'))problems.push('Stale speaker after closing '+name)
        }
        return {frames,problems,greetings}
      })
      if(result.problems.length)console.log(fixture,width,height,result.problems)
      bounds.push({fixture,width,height,...result})
      if(result.problems.length||fixture==='current'&&[390,1240].includes(width))
        await p.screenshot({path:out+'/'+fixture+'-'+width+'x'+height+'.png',scale:'css'})
    }
  }
  writeFileSync(out+'/bounds.json',JSON.stringify(bounds,null,2)+'\n')
  assert.deepEqual(errors,[])
  for(const result of bounds){
    assert.deepEqual(result.problems,[],result.fixture+' '+result.width+'×'+result.height)
    assert.equal(Object.keys(result.frames).length,12)
  }
  console.log(bounds.length,'full-hill layouts and',bounds.flatMap(b=>b.greetings).length,'guest greetings checked')
}finally{await browser.close()}
