// Play a minute without moving the pointer. Exercise the real movement and
// collision code. A fast diagnostic mode omits only the WebGL draw call.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdirSync,writeFileSync} from 'node:fs'
import {residents,disposition,valid} from '../src/guys/kit.mjs'

const site=new URL(process.env.SITE||'http://localhost:5186')
assert.ok(['localhost','127.0.0.1'].includes(site.hostname))
const out=process.env.OUT||'planning/villager/verification/activity'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[]
const probe=`
  window.meadowRequest=request
  window.strikes=[]
  window.heads=()=>[...people.values()].map(a=>{
    const head=a.rig.hinge
    const p=head.getWorldPosition(new T.Vector3())
    // The parents compress depth. Use the local joint for orientation.
    return {id:a.name,x:p.x/a.size,y:p.y/a.size,q:head.quaternion.toArray(),clock}
  })
  // A center/radius approximation can report good contact even when the
  // rendered glove is clear of the ball. Measure the projected skin here.
  window.strikeGaps=()=>{
    const samples=[]
    for(const a of people.values()){
      const e=a.encounter
      if(!e?.strike)continue
      const age=clock-e.at-e.approach
      if(age<0||age>.8)continue
      const hand=a.rig.wrists[e.side>0?1:0].children.find(node=>node.isMesh)
      const vertices=hand.geometry.attributes.position
      const point=new T.Vector3()
      let gap=Infinity
      hand.updateWorldMatrix(true,false)
      for(let i=0;i<vertices.count;i++){
        point.fromBufferAttribute(vertices,i).applyMatrix4(hand.matrixWorld)
        gap=Math.min(gap,Math.hypot(point.x-ball.position.x,point.y-ball.position.y)-radius)
      }
      const rise=(ball.position.y-radius-shade.position.y)/radius
      samples.push({name:a.name,age,gap:gap*d.scale,ballX:ball.position.x*d.scale,rise,release:e.release})
    }
    return samples
  }
  // Follow the same vertices of the boot tread across frames, comparing
  // each heel or toe only while it bears weight.
  window.tread=()=>{
    const a=people.get('Fashion')
    if(a.response?.kind!=='walk'||clock<a.response.start)return
    const down={}
    for(const [j,foot] of a.rig.feet.entries()){
      const mesh=foot.children.find(o=>o.isMesh)
      mesh.updateWorldMatrix(true,false)
      const v=new T.Vector3(),p=mesh.geometry.attributes.position
      const local=a.rig.body.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
      const pivot=new T.Vector3()
      let low=Infinity
      for(let i=0;i<p.count;i++){
        const y=v.fromBufferAttribute(p,i).applyMatrix4(local).y
        if(y<low){low=y;pivot.copy(v);pivot.z-=p.getZ(i)}
      }
      // Evaluate support on the centerline in the flat boot frame.
      // This removes camera pitch across the width of the sole.
      pivot.x=a.rig.legs[j].position.x
      const level=a.base.worldToLocal(a.rig.body.localToWorld(pivot)).y
      if(Math.abs(level-a.rig.footing[j])>.00001)continue
      for(let i=0;i<p.count;i++){
        if(v.fromBufferAttribute(p,i).applyMatrix4(local).y>low+.0005)continue
        v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
        down[j+'-'+i]=[v.x*d.scale,v.y*d.scale]
      }
    }
    return down
  }
  window.inspectMeadow=()=>{
    const controls=[...document.querySelectorAll('[data-prop]:not([hidden])')].map(el=>{
      const r=el.getBoundingClientRect()
      return [el.dataset.prop,Math.round(r.x+r.width/2),Math.round(r.y+r.height/2),
        document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('[data-prop]')===el]
    })
    const actors=[...people.values()].map(a=>{
      const r=a.response
      const heading=(r?.task==='ball'||a.encounter?.committed)
        ? new T.Vector3(0,0,1).transformDirection(a.rig.hinge.matrixWorld) : null
      return {id:a.name,task:r?.task,kind:r?.kind,from:r?.from,to:r?.to,seated:!!a.perch?.settled,
        event:r?.event,friend:r?.friend?.name??r?.partner?.name,last:a.lastNeighbor,
        ...(${!!process.env.QUIRKS}?{observed:r?.observed,start:r?.start,halfway:r?.halfway,
          location:a.u,lowered:-a.rig.body.position.y/a.rig.height,
          pitch:a.rig.hinge.rotation.x-a.rig.home.x,quirk:a.traits.quirk}:{}),
        ...(${!!process.env.SOCIAL}?{helping:r?.patient?.name,glance:!!a.notice,
          yaw:a.rig.hinge.rotation.y-a.rig.home.y,unit:a.size*d.scale}:{}),
        lookingDown:heading?-heading.y:null,
        lookingToward:heading?Math.sign(ball.position.x-a.base.position.x)*heading.x:null,
        gear:r?.gear?.name,witness:r?.witness?.name,held:a.play?.state==='held',
        attached:a.rig.base.children.filter(o=>['lens','birdwatch','net'].includes(o.name)).length,
        reserved:d.visitors.some(b=>b.busyUntil>clock),arrival:typeof r?.arrive==='function',
        x:Math.round((a.base.position.x+d.w/2)*d.scale),y:Math.round((d.h-a.base.position.y)*d.scale)}
    })
    const welcome=document.querySelector('.speech[data-person=Fashion][data-page="0"]:not([hidden])')
    return {...inspect(),welcome:!!welcome,time:+clock.toFixed(3),actors,controls,
      ballX:ball.position.x*d.scale,ballY:ball.position.y*d.scale}
  }
`
async function pageFor(width,height,reduce=false,guests=[]){
  const p=await browser.newPage({viewport:{width,height},reducedMotion:reduce?'reduce':'no-preference'})
  await p.routeWebSocket('**/*',()=>{})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
  await p.route('**/*',async r=>{
    const req=r.request(),url=new URL(req.url())
    if(url.pathname==='/src/edition.mjs')p.edition=url.href
    if(req.method()!=='GET'||site.origin!==url.origin)return r.abort()
    if(url.pathname.startsWith('/api/'))return r.fulfill({json:{guests,providers:[],cap:3,ttl:86400000,now:Date.now()}})
    if(url.pathname==='/src/guys/commons.mjs'||((process.env.FAST||process.env.SMOOTH)&&url.pathname==='/src/valley.ts')){
      const resp=await r.fetch()
      let code=(await resp.text()).replace('function inspect()',probe+'\n  function inspect()')
      if(process.env.LONG)code=code.replace('b.release=elapsed',`
        b.release=elapsed
        window.strikes.push({time:clock,id:a.name,start:b.hit*d.scale})
      `).replace('const roll=rollAway',`
        Object.assign(window.strikes.at(-1),{bank:end.edge!=null,end:end.x*d.scale})
        const roll=rollAway`)
      if(process.env.FAST)code=code.replace('renderer.render(scene, camera)','scene.updateMatrixWorld()')
      if(process.env.SMOOTH)code=code.replace('cast?.step(dt)',`
        if(cast && dt && !window.firstPose) {
          const before=window.heads()
          cast.step(dt)
          window.firstPose=[before,window.heads()]
        } else cast?.step(dt)`)
      return r.fulfill({response:resp,body:code})
    }
    return r.continue()
  })
  await p.addInitScript(()=>{
    let seed=183228
    Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  })
  const start=Date.UTC(2026,5,5,18)
  await p.clock.install({time:start})
  await p.clock.pauseAt(start+1000)
  await p.goto(site.href)
  for(let i=0;i<180&&!await p.isVisible('[data-prop=ball]');i++)await p.clock.runFor(32)
  assert.deepEqual(errors,[])
  assert.ok(await p.isVisible('[data-prop=ball]'))
  return p
}
const read=p=>p.evaluate(()=>window.inspectMeadow())
async function welcomeOnLoad(){
  for(const [w,h,reduce] of [[1240,800,false],[390,844,false],[320,650,true]]){
    const p=await pageFor(w,h,reduce)
    const host=f=>f.actors.find(a=>a.id==='Fashion')
    const first=await read(p)
    assert.ok(first.welcome)
    const opening=new Set()
    for(let i=0;i<10;i++){
      await p.clock.runFor(1000)
      const s=await read(p)
      assert.ok(s.welcome&&host(s).x===host(first).x&&host(s).y===host(first).y)
      opening.add(s.actions.Fashion)
    }
    // Dismiss the greeting, then revisit in the same tab. Include the
    // flag left behind by older builds on a returning visitor's browser.
    await p.keyboard.press('Escape')
    assert.ok(!(await read(p)).welcome)
    await p.evaluate(()=>sessionStorage.setItem('greeted','yes'))
    await p.reload()
    for(let i=0;i<180&&!await p.isVisible('[data-prop=ball]');i++)await p.clock.runFor(32)
    const states=[]
    for(let i=0;i<60;i++){
      await p.clock.runFor(500)
      const s=await read(p),{x,y,kind}=host(s)
      states.push({time:s.time,x,y,kind,welcome:s.welcome,action:s.actions.Fashion})
    }
    writeFileSync(out+'/welcome-'+w+'.json',JSON.stringify(states,null,2)+'\n')
    console.log(w,'opening',Array.from(opening),'reloaded',states[0].welcome,'moved',states.some(f=>f.x!==host(first).x||f.y!==host(first).y))
    assert.ok(states.every(f=>f.welcome&&f.x===host(first).x&&f.y===host(first).y&&!f.kind&&f.action==='rest'),'Niko left his welcome on reload')
    assert.deepEqual([...opening],['rest'],'Niko performed before interaction')
    // Advancing the bubble should still start the real conversation.
    await p.locator('.speech .speak').press('Enter')
    await p.clock.runFor(680)
    assert.ok(await p.isVisible('.speech[data-person=Fashion][data-page="1"]'))
    if(!reduce)assert.equal((await read(p)).actions.Fashion,'flourish')
    await p.keyboard.press('Escape')
    assert.ok(!await p.isVisible('.speech'))
    if(!reduce){
      await p.clock.runFor(100)
      assert.ok(await p.evaluate(()=>window.meadowRequest('ball','Fashion')))
      assert.equal((await read(p)).ball,'Fashion')
    }
    await p.close()
  }
  assert.deepEqual(errors,[])
}
async function quirks(){
  const find=(frame,id)=>frame.actors.find(a=>a.id===id)
  const save=(p,file)=>process.env.FAST?null:p.screenshot({path:out+'/'+file+'.png'})
  for(const interrupt of [false,true]){
    const p=await pageFor(390,844)
    const frames=[]
    let breakAt,resting=false,done=false
    for(let i=0;i<260;i++){
      await p.clock.runFor(96)
      const frame=await read(p)
      const a=find(frame,'Boh Boh')
      frames.push({time:frame.time,...a})
      assert.ok(frame.welcome)
      assert.ok(frame.actors.filter(b=>b.halfway).length<=1,'two neighbors planned the same break')
      if(a.halfway){
        assert.equal(a.task,'flower')
        assert.equal(a.quirk,'Sit halfway')
        if(!breakAt){
          breakAt=a.start+a.halfway
          await save(p,'before')
        }
        const age=frame.time-breakAt
        if(age>.65&&age<2.57){
          assert.ok(Math.abs(a.location-(a.from+a.to)/2)<1e-6)
          assert.ok(a.lowered>.32&&!a.seated)
          assert.equal(frame.actions[a.id],'sit')
          if(!resting)await save(p,'halfway')
          resting=true
          if(interrupt){
            const box=await p.locator('[data-guy="Boh Boh"]').boundingBox()
            const x=box.x+box.width/2,y=box.y+box.height*.52
            await p.mouse.move(x,y)
            await p.mouse.down()
            await p.mouse.move(x-25,y-78,{steps:4})
            await p.clock.runFor(450)
            const held=find(await read(p),'Boh Boh')
            assert.ok(held.held&&!held.halfway&&!held.arrival)
            await save(p,'interrupted')
            await p.mouse.up()
            await p.clock.runFor(1500)
            const after=find(await read(p),'Boh Boh')
            assert.ok(!after.held&&!after.halfway&&!after.arrival&&!after.seated)
            done=true
            break
          }
        }
      }else if(resting){
        assert.equal(a.kind,'sniff')
        assert.ok(Math.abs(a.location-frames.at(-2).to)<.001)
        await p.clock.runFor(1050)
        await save(p,'arrival')
        done=true
        break
      }
    }
    assert.ok(done,'expected a long walk and a rest at its midpoint')
    const file=interrupt?'interrupted':'arrival'
    writeFileSync(out+'/'+file+'.json',JSON.stringify(frames,null,2)+'\n')
    console.log('Boh Boh stopped at',breakAt.toFixed(2),'s then',interrupt?'was carried':'reached the flower')
    await p.close()
  }
  // An ordinary visit by the fighter prompts a nod from Tech. Watch
  // both heads and check that the reply is delayed and actually moves.
  const p=await pageFor(844,390)
  const exchange=[]
  for(let i=0;i<420;i++){
    await p.clock.runFor(96)
    const frame=await read(p)
    const a=find(frame,'Muay Thai'),b=find(frame,'Tech')
    if(b.kind==='nod'&&b.friend===a.id||a.observed==='nod'){
      exchange.push({time:frame.time,a,b})
      if(b.kind==='nod'&&frame.time-b.start>.65&&frame.time-b.start<.75)await save(p,'nod')
      if(a.observed==='nod'&&frame.time-a.start>.65&&frame.time-a.start<.75)await save(p,'reply')
    }else if(exchange.length)break
  }
  const reply=exchange.filter(f=>f.a.observed==='nod')
  assert.ok(reply.length>12,'missing imitated nod')
  const first=exchange[0].b.start,second=reply[0].a.start
  assert.ok(second-first>.35&&second-first<2)
  assert.ok(reply.every(({a})=>a.kind==='nod'&&a.friend==='Tech'&&a.quirk==='Imitate'))
  for(const key of ['a','b']){
    const pitch=exchange.filter(f=>f[key].kind==='nod').map(f=>f[key].pitch)
    assert.ok(Math.max(...pitch)-Math.min(...pitch)>.12)
  }
  console.log('Tech nodded at',first.toFixed(2),'s and Muay Thai answered at',second.toFixed(2),'s')
  writeFileSync(out+'/nods.json',JSON.stringify(exchange,null,2)+'\n')
  await p.close()
  assert.deepEqual(errors,[])
}
async function transitions(){
  const p=process.env.PHONE?await pageFor(390,844):await pageFor(1240,800)
  // Assets can finish either side of the first animation frame. Include
  // the transition from the loaded pose even on a fast connection.
  await p.clock.runFor(32)
  const [loaded,live]=await p.evaluate(()=>window.firstPose)
  for(const [i,a] of loaded.entries()){
    const b=live[i]
    const delta=Math.hypot(b.x-a.x,b.y-a.y)
    assert.ok(delta<.055,a.id+' jumped '+delta+' units on the first frame')
  }
  for(const mode of ['quiet','passes']){
    let prev,peakTurn=0,peakTravel=0,frames=0
    const passes=['Boh Boh','Yuzu','Fashion','Tech','Muay Thai','Mitzi']
    for(let i=0;i<2000;i++){
      if(mode==='passes'&&i%320===0&&passes.length)
        assert.ok(await p.evaluate(name=>window.meadowRequest('ball',name),passes.shift()))
      await p.clock.runFor(16)
      const now=await p.evaluate(()=>window.heads())
      if(prev)for(const [j,h] of now.entries()){
        const last=prev[j]
        assert.equal(h.id,last.id)
        if(h.clock===last.clock)continue
        const dot=h.q.reduce((sum,x,k)=>sum+x*last.q[k],0)
        const turn=2*Math.acos(Math.min(1,Math.abs(dot)))
        const travel=Math.hypot(h.x-last.x,h.y-last.y)
        const label=mode+' '+h.id+' at '+h.clock.toFixed(3)
        assert.ok(turn<.215,label+' head snapped '+turn+' radians')
        assert.ok(travel<.055,label+' head moved '+travel+' units')
        peakTurn=Math.max(peakTurn,turn)
        peakTravel=Math.max(peakTravel,travel)
        frames++
      }
      prev=now
    }
    assert.ok(frames>11000)
    console.log(mode,frames,'head samples. Largest turn',(peakTurn*180/Math.PI).toFixed(2),'degrees, distance',peakTravel.toFixed(4))
  }
  await p.close()
  assert.deepEqual(errors,[])
}
async function rally(){
  const p=await pageFor(1240,800)
  await p.clock.runFor(596)
  assert.ok(await p.evaluate(()=>window.meadowRequest('ball')))
  const readings=[]
  let returned=false,watched=0,resting,retrieved=false,finished=false,acknowledged=false
  const pickup=[]
  for(let i=0;i<1010;i++){
    await p.clock.runFor(16)
    readings.push(...await p.evaluate(()=>window.strikeGaps()))
    if(i%4===0||resting&&!retrieved){
      const s=await read(p)
      if(s.ball==='Muay Thai')returned=true
      if(returned&&s.ball==='Boh Boh'&&s.passing){
        const fighter=s.actors.find(a=>a.id==='Muay Thai')
        assert.equal(fighter.to,undefined,'Fighter walked away during the final return')
        watched++
      }
      if(watched&&!s.ball&&s.actors.some(a=>a.id==='Muay Thai'&&a.task==='ball'))resting??=s
      if(resting&&!retrieved){
        if(s.contact&&s.ball==='Muay Thai')retrieved=true
        else{
          assert.ok(Math.hypot(s.ballX-resting.ballX,s.ballY-resting.ballY)<.1,
            'A resting ball moved before the glove reached it')
          const fighter=s.actors.find(a=>a.id==='Muay Thai')
          pickup.push({t:s.time,down:fighter.lookingDown,toward:fighter.lookingToward,action:s.actions[fighter.id]})
        }
      }
      if(retrieved&&!s.ball){
        finished=true
        assert.notEqual(s.actions['Muay Thai'],'warm','shadowboxing at the stopped ball')
        if(s.actions['Muay Thai']==='nod')acknowledged=true
      }
    }
  }
  await p.close()
  assert.ok(watched>=15&&finished,'The partner should collect the last pass, tap once and settle')
  assert.ok(acknowledged,'missing acknowledgement at the end of the exchange')
  writeFileSync(out+'/retrieval.json',JSON.stringify(pickup,null,2)+'\n')
  assert.ok(pickup.some(f=>f.action==='walk')&&pickup.some(f=>f.action==='nudge'))
  for(const f of pickup){
    assert.ok(f.toward>.27&&f.down>.2,'Lost sight of the ball at '+JSON.stringify(f))
  }
  assert.deepEqual(errors,[])
  writeFileSync(out+'/rally.json',JSON.stringify(readings,null,2)+'\n')
  const returns=[]
  for(const reading of readings){
    if(reading.name!==returns.at(-1)?.[0].name)returns.push([])
    returns.at(-1).push(reading)
  }
  assert.deepEqual(returns.map(roll=>roll[0].name),['Boh Boh','Muay Thai','Boh Boh','Muay Thai'])
  for(const roll of returns){
    const name=roll[0].name
    const contact=roll.filter(r=>r.release===undefined||r.age<=r.release)
    assert.ok(contact.length>=7 && contact.at(-1).age>=.12 && contact.at(-1).age<.16,name+' missed or held the ball')
    assert.ok(Math.abs(contact.at(-1).ballX-contact[0].ballX)>4,name+' no push through contact')
    assert.ok(contact.every(r=>Math.abs(r.gap)<.7),name+' lost the ball during the push')
    const free=roll.find(r=>r.age>r.release)
    assert.ok(free&&Math.abs(free.gap)<2,name+' discontinuous ball release')
    assert.ok(roll.every(r=>r.gap>-.7),name+' pushed into the ball after release')
    assert.ok(roll.at(-1).gap>1,name+' did not release the ball')
    assert.ok(contact.every(r=>Math.abs(r.rise)<.001),'lift before release')
    const peak=Math.max(...roll.map(r=>r.rise))
    assert.ok(name==='Muay Thai'?peak>.75&&peak<.81:peak<.001,name+' unexpected bounce height '+peak)
    assert.ok(Math.abs(roll.at(-1).rise)<.001,name+' never settled')
    console.log(name,contact.length,'contact samples. First release gap',free.gap.toFixed(2),'px')
  }
}

async function unattended(width,height){
  const p=await pageFor(width,height)
  const frames=[await read(p)]
  for(let i=0;i<(process.env.LONG?900:300);i++){
    await p.clock.runFor(200)
    frames.push(await read(p))
    if(process.env.SHOTS&&i<135&&i%2===0)await p.screenshot({path:out+'/'+width+'-'+String(i/2).padStart(2,'0')+'.jpg',quality:95})
  }
  writeFileSync(out+'/'+width+'.json',JSON.stringify(frames))
  if(process.env.LONG){
    // A contact can come and go between 200 ms samples. Count actual
    // releases at the simulation rate, including both sides of a rally.
    const strikes=await p.evaluate(()=>window.strikes)
    writeFileSync(out+'/strikes-'+width+'.json',JSON.stringify(strikes,null,2)+'\n')
    console.log(width,strikes.length,'strikes, last at',strikes.at(-1)?.time.toFixed(1),
      'seconds,',strikes.filter(s=>s.bank).length,'banks')
    assert.ok(strikes.some(s=>s.time>60),'residents stopped playing after the first minute')
    for(const s of strikes){
      if(s.end===undefined)continue // a pass or still in progress
      assert.ok(Math.abs(s.end)<=width/2-23+.01,'resting ball outside its tap margin')
      if(s.bank)assert.ok(Math.abs(s.end-s.start)>width*.04,'edge tap left the ball stuck')
    }
  }
  const begun=(pick)=>frames.flatMap((f,i)=>pick(f)&&(!i||pick(f)!==pick(frames[i-1]))?[pick(f)]:[])
  const walked=frames[0].actors.flatMap(({id},k)=>begun(f=>f.actors[k].to).map(()=>id))
  const calls=begun(f=>f.ball)
  const music=begun(f=>f.music).length
  const taps=begun(f=>f.actors.find(a=>a.kind==='cue')?.id)
  const maxRange=Object.fromEntries(frames[0].actors.map(({id,x,y},k)=>[id,Math.round(Math.max(...frames.map(f=>Math.hypot(f.actors[k].x-x,f.actors[k].y-y))))]))
  const covered=frames.reduce((r,f)=>{
    for(const [id,,,open] of f.controls)if(!open)r[id]=(r[id]||0)+1
    return r
  },{})
  console.log(JSON.stringify({width,walks:walked.length,movers:new Set(walked).size,maxRange,calls,music,taps,covered}))
  await p.close()
  assert.deepEqual(errors,[])
  if(process.env.DIAG)return
  assert.ok(frames.every(f=>!f.sound&&f.seats[1]==='Yuzu'))
  assert.ok(frames.every(f=>f.welcome),'Niko lost the first line before a visitor interacted')
  assert.equal(maxRange.Fashion,0)
  assert.ok(frames.every(f=>f.controls.every(([name])=>name!=='timer')))
  for(const [person,gear] of [['Yuzu','birdwatch'],['Boh Boh','net'],['Mitzi','lens']]){
    assert.ok(frames.some(f=>f.actors.some(a=>a.id===person&&a.gear===gear)),person+' missed '+gear)
  }
  const goals={greet:['joy','wave'],ball:['nudge'],music:['cue'],flower:['sniff','study','examine']}
  for(let i=1;i<frames.length;i++){
    for(const [index,prev] of frames[i-1].actors.entries()){
      if(prev.to==null)continue
      if(prev.kind==='follow')assert.equal(prev.task,'ball','an unprompted sprint')
      assert.ok(prev.arrival&&prev.task in goals,'unexpected aimless walk by '+prev.id)
      if(frames[i].actors[index].to!=null)continue
      const next=frames[i].actions[prev.id]
      assert.ok(goals[prev.task].includes(next),prev.id+' walked to '+prev.task+' then '+next)
    }
  }
  assert.ok(calls.length>=2&&frames.some(f=>f.passing),'ball remains idle')
  assert.ok(music&&taps.length&&frames.some(f=>Object.values(f.actions).some(k=>k==='listen'||k==='dance')),'no music response')
  assert.ok(walked.length>=5&&new Set(walked).size>=3,'walks too rare')
  assert.deepEqual(covered,{},'unreachable prop')
}

async function bootWalk(){
  for(const [w,h] of [[1240,800],[390,844]]){
    const p=await pageFor(w,h)
    await p.clock.runFor(96)
    let elapsed=0,prior={},peak=0,compared=0
    const actors=['Boh Boh','Yuzu','Fashion','Tech']
    const samples=[]
    // Match the first four requests in the directed pass recording.
    for(let frame=0;frame<630;frame++){
      const time=Math.round(1000*frame/30)
      if(actors.length&&frame%150===20)
        assert.ok(await p.evaluate(id=>window.meadowRequest('ball',id),actors.shift()))
      await p.clock.runFor(time-elapsed)
      elapsed=time
      if(frame<410)continue
      const hit=await p.evaluate(()=>window.tread())
      if(!hit){prior={};continue}
      let drift=0,count=0
      for(const [id,[x,y]] of Object.entries(hit)){
        if(!prior[id])continue
        drift=Math.max(drift,Math.hypot(x-prior[id][0],y-prior[id][1]))
        count++
      }
      if(count)compared++
      peak=Math.max(peak,drift)
      samples.push({frame,drift,count})
      prior=hit
    }
    await p.close()
    writeFileSync(out+'/tread-'+w+'.json',JSON.stringify(samples,null,2)+'\n')
    console.log(w,samples.length,'walk frames sampled',compared,'consecutive matches, peak CSS pixel motion',peak)
    assert.ok(compared>90)
    assert.ok(peak<.25,'Support tread slid '+peak+' pixels')
  }
  assert.deepEqual(errors,[])
}

async function visitorPriority(){
  // Match the two directed hill films, including the first request to Niko.
  for(const event of ['ball','butterfly']){
    const hill=await pageFor(1240,800)
    await hill.clock.runFor(650)
    for(const name of ['Boh Boh','Yuzu','Fashion']){
      assert.ok((await read(hill)).welcome,'greeting lost before '+name)
      assert.ok(await hill.evaluate(([kind,id])=>window.meadowRequest(kind,id),[event,name]))
      await hill.clock.runFor(5000)
    }
    assert.equal((await read(hill)).welcome,false,'direct '+event+' request to Niko')
    await hill.close()
  }
  for(const when of ['approach','pass']){
    const p=await pageFor(1240,800)
    let state
    // Allow the initial pause and Boh Boh's ten unhurried steps.
    for(let i=0;i<100;i++){
      await p.clock.runFor(100)
      state=await read(p)
      if(when==='approach'?state.actors.some(a=>a.task==='ball'):state.ball)break
    }
    assert.ok(when==='approach'?state.actors.some(a=>a.task==='ball'):state.ball)
    assert.ok(await p.evaluate(()=>window.meadowRequest('ball','Tech')))
    assert.equal((await read(p)).ball,'Tech')
    assert.ok(!(await read(p)).actors.some(a=>a.task==='ball'))
    assert.equal(await p.evaluate(()=>window.meadowRequest('ball','Fashion')),false)
    assert.ok((await read(p)).welcome,'a rejected request dismissed the welcome')
    await p.close()
  }
  for(const [width,height] of [[1240,800],[390,844],[320,568],[844,390]]){
    const hill=await pageFor(width,height)
    await hill.clock.runFor(596)
    assert.ok(await hill.evaluate(()=>window.meadowRequest('bench')))
    await hill.clock.runFor(7400)
    const state=await read(hill)
    assert.equal(state.actors.filter(a=>a.seated).length,2,width+' bench invitation should reach the seat')
    assert.ok(state.welcome)
    await hill.close()
  }
  const p=await pageFor(390,844)
  for(let i=0;i<90&&!(await read(p)).music;i++)await p.clock.runFor(200)
  assert.equal((await read(p)).music,true)
  const button=p.locator('[data-prop="music"]')
  const r=await button.boundingBox()
  await p.mouse.click(r.x+r.width/2,r.y+r.height/2)
  for(let i=0;i<44;i++){
    const state=await read(p)
    assert.ok(!state.music&&!state.sound,'visitor stopped the record')
    await p.clock.runFor(1000)
  }
  await p.close()
  const still=await pageFor(390,844,true)
  const first=await read(still)
  await still.clock.runFor(16000)
  const last=await read(still)
  assert.deepEqual(last.actors,first.actors)
  assert.ok(!last.ball&&!last.music&&!last.sound)
  assert.ok(await still.evaluate(()=>window.meadowRequest('ball','Boh Boh')))
  assert.equal((await read(still)).ball,null)
  await still.close()
  assert.deepEqual(errors,[])
  console.log('Manual rolls, record stop and reduced motion verified')
}
async function interruptGear(){
  for(const [id,gear] of [['Mitzi','lens'],['Yuzu','birdwatch'],['Boh Boh','net']]){
    const p=await pageFor(1240,800)
    const actor=async()=> (await read(p)).actors.find(a=>a.id===id)
    for(let i=0;i<120&&(await actor()).gear!==gear;i++)await p.clock.runFor(250)
    await p.clock.runFor(1100)
    const before=await actor()
    assert.equal(before.gear,gear)
    assert.equal(before.attached,1)
    if(gear==='net')assert.ok(before.reserved)
    const box=await p.locator('[data-guy="'+id+'"]').boundingBox()
    const x=box.x+box.width/2,y=box.y+box.height*.33
    await p.mouse.move(x,y)
    await p.mouse.down()
    await p.mouse.move(x-34,y-76,{steps:4})
    await p.clock.runFor(350)
    const during=await actor()
    assert.ok(during.held,JSON.stringify(during))
    assert.equal(during.attached,0)
    if(gear==='net')assert.ok(!during.reserved)
    await p.mouse.up()
    await p.clock.runFor(1500)
    const after=await actor()
    assert.ok(!after.held)
    assert.equal(after.attached,0)
    assert.ok((await read(p)).welcome)
    await p.close()
    console.log(id,gear,'stowed on pickup')
  }
  const p=await pageFor(390,844)
  await p.evaluate(async url=>{
    const {view}=await import(url)
    view.doc.landscape={...view.doc.landscape,birds:0,butterflies:0}
  },p.edition)
  for(let i=0;i<40;i++){
    await p.clock.runFor(1000)
    const f=await read(p)
    assert.ok(!f.actors.some(a=>a.gear==='net'||a.gear==='birdwatch'))
    assert.ok(f.welcome)
  }
  await p.close()
  assert.deepEqual(errors,[])
  console.log('No birdwatching or netting on a hill without wildlife')
}
async function checkOnNeighbor(){
  const guests=['Sisterly','Sisterly','Normal'].map((type,i)=>{
    const recipe={...residents.Yuzu,...disposition(type),fur:'Smoke',markings:'Mask',outfit:'Sweater',color:'Cream',name:['Miso','Nori','Coco'][i]}
    assert.ok(valid(recipe))
    return {id:'guest-'+i,recipe,mine:false,expires:Date.now()+86400000}
  })
  const samples=[]
  for(const [id,lift,dx,expected,again] of [
    ['Fashion',.7,0,'stumble',true],['Fashion',1.52,294,'sit'],
    ['Fashion',.2,0,'soft'],['Boh Boh',1.4,0,'paws'],['Muay Thai',.8,0,'stumble'],
    ['Fashion',1.5,0,'still']
  ]){
    const reduced=expected==='still'
    const p=await pageFor(1240,800,reduced,guests)
    const tick=n=>p.clock.runFor(n)
    const button=p.locator('[data-guy="'+id+'"]')
    await p.locator('.dismiss').evaluateAll(els=>els[0]?.click())
    await tick(160)
    const pick=async()=>{
      const box=await button.boundingBox()
      const x=box.x+box.width/2,y=box.y+box.height*.37
      await p.mouse.move(x,y)
      await p.mouse.down()
      await tick(336)
      assert.equal(await button.getAttribute('data-motion'),'held')
      return {x,y,h:box.height}
    }
    const {x,y,h}=await pick()
    await p.mouse.move(x+dx,y-h*lift,{steps:10})
    await tick(256)
    await p.mouse.up()
    for(let i=0;i<64&&!reduced&&!await button.getAttribute('data-landing');i++)await tick(16)
    assert.equal(await button.getAttribute('data-landing'),reduced?null:expected)
    const helpers=s=>s.actors.filter(a=>a.event==='tumble')
    const impact=await read(p)
    await tick(512)
    const state=await read(p)
    const fallen=state.actors.find(a=>a.id===id)
    const near=state.actors.filter(a=>['guest-0','guest-1'].includes(a.id))
      .map(a=>({id:a.id,gap:Math.hypot(fallen.x-a.x,fallen.y-a.y)/a.unit}))
      .filter(a=>a.gap<6).sort((a,b)=>a.gap-b.gap)
    const chosen=helpers(state)
    samples.push({id,expected,near,chosen,answer:fallen.yaw,impact:impact.time,time:state.time})
    console.log(id,expected,fallen.x,fallen.y,near,chosen.map(a=>[a.id,a.kind,a.yaw]))
    const next=['sit','stumble'].includes(expected)?near.slice(0,1).map(a=>a.id):[]
    assert.deepEqual(chosen.map(a=>a.id),next,'one nearby friend checks on the fall')
    if(chosen.length){
      const a=chosen[0]
      assert.equal(a.kind,'check')
      assert.equal(a.helping,id)
      assert.ok(a.yaw*Math.sign(fallen.x-a.x)>.15,'turning toward the fallen neighbor')
      assert.ok(fallen.yaw*Math.sign(a.x-fallen.x)>.15,'looking back after impact')
      if(!process.env.FAST)await p.screenshot({path:out+'/check-'+expected+'.png'})
    }
    if(again){
      await pick()
      assert.equal(helpers(await read(p)).length,0,'lifting again interrupts the check')
      await p.mouse.up()
    }
    await tick(3200)
    const settled=await read(p)
    assert.equal(helpers(settled).length,0,'no delayed check after recovery')
    assert.ok(settled.actors.every(a=>!a.glance),'no delayed look after recovery')
    await p.close()
  }
  assert.deepEqual(samples.map(s=>s.chosen.length),[1,1,0,0,0,0])
  assert.equal(samples[1].near.length,2,'both helpers in reach')
  assert.deepEqual(errors,[])
  writeFileSync(out+'/neighbors.json',JSON.stringify(samples,null,2)+'\n')
}
try{
  if(process.env.WELCOME)await welcomeOnLoad()
  else if(process.env.SMOOTH)await transitions()
  else if(process.env.QUIRKS)await quirks()
  else if(process.env.RALLY)await rally()
  else if(process.env.TREAD)await bootWalk()
  else if(process.env.GEAR)await interruptGear()
  else if(process.env.PRIORITY)await visitorPriority()
  else if(process.env.SOCIAL)await checkOnNeighbor()
  else
  for(const [w,h] of [[1240,800],[390,844],[320,650],[844,390]]){
    if(!process.env.WIDTH||+process.env.WIDTH===w)await unattended(w,h)
  }
}finally{await browser.close()}
