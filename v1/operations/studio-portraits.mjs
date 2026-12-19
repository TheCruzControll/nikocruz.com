import {chromium} from 'playwright-core'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {residents,traits} from '../src/guys/kit.mjs'

const behavior=new Set([...traits,'quirk','personality','hobby','subtype'])
const appearance=look=>Object.fromEntries(Object.entries(look).filter(([key])=>!behavior.has(key)))
const site=new URL(process.env.SITE || 'http://localhost:5186')
assert.ok(['localhost','127.0.0.1'].includes(site.hostname))
const folder=process.env.MODELS || 'planning/villager/models/current'
const out=process.env.PORTRAITS || 'public/cast/starters'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage()
  await page.route('**/portraits',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
  await page.goto(new URL('/portraits',site).href)
  for(const [id,recipe] of Object.entries(residents)){
    const path=resolve(folder,id+'.glb')
    const bytes=readFileSync(path)
    const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
    const root=gltf.nodes[gltf.scenes[gltf.scene].nodes[0]]
    assert.equal(id,root.name)
    assert.deepEqual(appearance(root.extras.recipe),appearance(recipe),'Regenerate the model study before changing portraits')
    const url=new URL('/starter-'+encodeURIComponent(id)+'.glb',site).href
    await page.route(url,route=>route.fulfill({contentType:'model/gltf-binary',path}))
    const portrait=await page.evaluate(async({url,id})=>{
      const T=await import('/node_modules/three/build/three.module.js')
      const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
      const {scene}=await new GLTFLoader().loadAsync(url)
      const actor=scene.children[0]
      actor.scale.setScalar(1)
      actor.rotation.y=id==='Muay Thai'?-.38:id==='Fashion'?.24:0
      const bounds=new T.Box3().setFromObject(actor,true)
      const span=Math.max(1.56,bounds.max.y-1.02)
      const center=bounds.max.y-.46*span
      const cam=new T.OrthographicCamera(-span/2,span/2,span/2,-span/2,.1,20)
      cam.position.set(0,center+.35,8)
      cam.lookAt(0,center,0)
      const key=new T.DirectionalLight(0xfff1da,1.8)
      key.position.set(3,5,4)
      scene.add(key,new T.HemisphereLight(0xfffdf6,0xffebdb,2.12))
      const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
      renderer.setSize(192,192)
      renderer.render(scene,cam)
      const img=renderer.domElement.toDataURL('image/webp',.95)
      renderer.dispose()
      renderer.forceContextLoss()
      return img
    },{url,id})
    assert.match(portrait,/^data:image\/webp;base64,/)
    const buffer=Buffer.from(portrait.split(',')[1],'base64')
    writeFileSync(resolve(out,id.toLowerCase().replaceAll(' ','-')+'.webp'),buffer)
    console.log(id,buffer.length)
  }
} finally {await browser.close()}
