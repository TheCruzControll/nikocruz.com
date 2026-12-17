// Render variants with the actual Studio geometry and shaders, against
// a quiet backdrop. No user photos or planning inputs are required.
import {chromium} from 'playwright-core'
import {mkdirSync, writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const site=new URL(process.env.SITE||'http://localhost:5186/')
if(!['localhost','127.0.0.1'].includes(site.hostname))throw Error('Local tests only')
const out=process.env.OUT||'planning/villager/proof/catalog'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage()
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,450))})
 await page.route('**/*',r=>new URL(r.request().url()).origin!==site.origin?r.abort():r.request().url().includes('/api/')?r.fulfill({json:{guests:[],providers:[]}}):r.continue())
 // Isolate the lookbook from the live page's hot reload and hill canvas.
 await page.route(site.href,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Wardrobe test</title>'}))
 await page.goto(site.href)
 const list=await page.evaluate(async()=>{
   const {resident}=await import('/src/guys/resident.mjs')
   const {residents,looks,valid,changeSpecies}=await import('/src/guys/kit.mjs')
   const T=await import('/node_modules/three/build/three.module.js')
   const world=new T.Scene()
   const gl=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
   const scale=2
   const cards={}
   const modelList=[residents.Fashion,residents.Yuzu,residents.Tech]
   for(const source of modelList){
     const start={...source,hat:'None',prop:'None'}
     const hats=['Track cap','Headphones','Glasses','None']
     const groups={
       hair:looks.style.map(style=>({...start,style})),
       hairBack:looks.style.map(style=>({...start,style})),
       hats:looks.style.map(style=>({...start,style,fit:-3,hat:'Track cap'})),
       bands:looks.style.map(style=>({...start,style,fit:3,hat:'Headphones'})),
       fittings:hats.flatMap(hat=>[-3,0,3].map(fit=>({...start,hat,fit,detail:hat==='None'?'Flower':'None'}))),
       outfits:looks.outfit.flatMap((outfit,i)=>[0,1].map(side=>({
        ...start,outfit,bottoms:looks.bottoms[(i+side)%5],shoes:looks.shoes[(i+side)%4],
        prop:looks.prop[(i+side)%5],color:['Indigo','Cream','Coal','Sea','Pine','Brick'][i]
       }))),
       details:looks.outfit.flatMap(outfit=>[0,1].map(side=>({...start,outfit}))),
       changes: Object.values(residents).flatMap(r=>[0,1].map(()=>changeSpecies(r,start.head)))
     }
     for(const [name,recipes] of Object.entries(groups)){
       const full=['outfits','changes','details'].includes(name)
       const w=full?224:206,h=full?304:202
       gl.setSize(w*scale,h*scale)
       const c=document.createElement('canvas'),context=c.getContext('2d')
       c.width=w*scale*6;c.height=h*scale*2
       context.fillStyle='#f4eddc'
       context.fillRect(0,0,c.width,c.height)
       for (const [i,r] of recipes.entries()){
         if(!valid(r))throw Error(JSON.stringify(r))
         const model=resident(r,true)
         world.add(model)
         model.updateMatrixWorld(true)
         const b=new T.Box3().setFromObject(full?model:model.userData.rig.face,true)
         const cy=(b.min.y+b.max.y)/2
         const span=full?Math.max(2.76,b.max.y*1.1):Math.max(1.57,(b.max.y-b.min.y)*1.2)
         const a=span/2,cam=new T.OrthographicCamera(-a*w/h,a*w/h,a,-a,.1,40)
         cam.position.set(0,cy+(full?1.27:.95),10)
         cam.lookAt(0,cy,0)
         model.rotation.y=full?(i%2?-1.23:-.09):name==='hair'?-.32:name==='hairBack'?2.18:name==='hats'?-.81:name==='bands'?.13:[0,-.69,-1.57][i%3]
         gl.setClearColor(i%2?0xfbf6e9:0xf4eddc)
         gl.render(world,cam)
         context.drawImage(gl.domElement,i%6*w*scale,Math.floor(i/6)*h*scale)
         world.remove(model)
         model.userData.dispose()
       }
       cards[start.head+'-'+name]=c.toDataURL()
     }
   }
   gl.dispose()
   return cards
 })
 assert.deepEqual(errors,[])
 for(const [name,pic] of Object.entries(list))writeFileSync(out+'/'+name+'.png',Buffer.from(pic.split(',')[1],'base64'))
 console.log(Object.keys(list).length+' lookbook sheets, 282 looks')
}finally{await browser.close()}
