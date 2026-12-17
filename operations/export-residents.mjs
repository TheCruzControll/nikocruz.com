// Run against local Vite to make editable GLB snapshots of the generated
// residents. The live models always use their procedural Three.js sources.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { residents } from '../src/guys/kit.mjs'
import assert from 'node:assert/strict'

const out=process.env.OUT||'planning/villager/models'
const site=new URL(process.env.SITE||'http://localhost:5186')
if(!['localhost','127.0.0.1'].includes(site.hostname)) throw Error('Local Vite only')
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[]
try{
  const p=await browser.newPage()
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
  await p.route('**/export-resident',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
  await p.goto(new URL('export-resident',site).href)
  for(const [id,look] of Object.entries(residents)){
    const payload=await p.evaluate(async({id,look})=>{
      const {encode}=await import('/operations/resident-bake.mjs')
      return encode(id,look)
    },{id,look})
    assert.deepEqual(errors,[])
    const bytes=Buffer.from(payload.split(',')[1],'base64')
    assert.equal(bytes.toString('utf8',0,4),'glTF')
    assert.equal(bytes.readUInt32LE(8),bytes.length)
    const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
    assert.ok(doc.images.length&&doc.images.every(i=>i.bufferView!==undefined))
    const root=doc.nodes[doc.scenes[doc.scene].nodes[0]]
    assert.equal(root.name,id)
    assert.deepEqual(root.extras.recipe,look)
    const scale=root.scale??[1,1,1]
    assert.ok(scale.every(x=>x===scale[0]&&x>0))
    assert.ok(look.head==='Human'?scale[0]===1:scale[0]<1)
    if (id==='Fashion') {
      const jeans=doc.meshes.flatMap(m=>m.primitives).filter(p=>p.attributes._LEGWEIGHT!==undefined)
      assert.equal(jeans.length,1)
      const attrs=jeans[0].attributes
      assert.equal(doc.accessors[attrs._ANKLEWEIGHT]?.count,doc.accessors[attrs.POSITION].count)
    }
    writeFileSync(out+'/'+id+'.glb',bytes)
    console.log(id,doc.meshes.length,'meshes',doc.images.length,'embedded textures',bytes.length,'bytes')
  }
}finally{await browser.close()}
