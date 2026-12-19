// Run with local Vite. Inspect the actual rasterised eyes at both atlas sizes.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const site = new URL(process.env.SITE || 'http://localhost:5186/')
assert.ok(['localhost', '127.0.0.1'].includes(site.hostname))
const out = process.env.OUT || 'planning/villager/proof'
const browser = await chromium.launch({ channel:'chrome' })
try {
  const p = await browser.newPage()
  await p.route('**/eye-check', r => r.fulfill({contentType:'text/html', body:'<!doctype html>'}))
  await p.goto(new URL('eye-check',site).href)
  const result = await p.evaluate(async()=>{
    const { drawEye } = await import('/src/guys/ink.mjs')
    const { looks, residents } = await import('/src/guys/kit.mjs')
    const surface = document.createElement('canvas')
    const width = 176
    surface.width = 4*width
    surface.height = 6*96 + 66
    const sheet = surface.getContext('2d')
    sheet.fillStyle = '#f9edc7'
    sheet.fillRect(0,0,surface.width,surface.height)
    sheet.fillStyle='#604536'
    sheet.font='14px system-ui'
    sheet.fillText('Niko · Round, cocoa iris',10,17)
    sheet.fillText('Boh Boh · Wide, sky blue iris',10,231)
    sheet.fillText('Yuzu · Half moon, yellow iris',10,445)
    const samples = [residents.Fashion,residents['Boh Boh'],residents.Yuzu]
    if(samples[1].eyeset!=='Wide'||samples[1].iris!=='Sky'||samples[2].eyeset!=='Half moon'||samples[2].iris!=='Yellow')
      throw Error('Cat eye defaults no longer match the residents')
    const canvas = document.createElement('canvas')
    const c = canvas.getContext('2d',{willReadFrequently:true})
    let checks = 0
    for(const [level,unit] of [512,192].entries()){
      const size = Math.round(unit*.29)
      canvas.width = canvas.height = size
      const k=unit/100
      for(const id of looks.eyeset){
        const sample=samples.findIndex(r=>r.eyeset===id)
        const recipe=id==='Sleepy'?{...residents['Boh Boh'],iris:'Amber'}:(samples[sample]||residents.Fashion)
        const r={...recipe,eyeset:id,small:level===1}
        for(const [index,[state,gaze]] of [['rest',-2.4],['rest',0],['rest',2.4],['peek',-2],['joy',0],['shut',0],['gasp',0]].entries()){
          const offsets=[]
          for(const side of [-1,1]){
            c.resetTransform()
            c.clearRect(0,0,size,size)
            c.setTransform(k,0,0,k,size/2,size/2)
            drawEye(c,r,side,state,gaze)
            const pixels=c.getImageData(0,0,size,size).data
            let ink=0,amber=0,pupil=0,centroid=0,blueIris=0,yellowIris=0
            for(let j=0;j<pixels.length;j+=4){
              const red=pixels[j],green=pixels[j+1],blue=pixels[j+2],alpha=pixels[j+3]
              if(alpha<160)continue
              const x=((j/4)%size-size/2)/k, y=(Math.floor(j/4/size)-size/2)/k
              ++ink
              if(blue>205&&green>140&&red<108)blueIris++
              if(red>220&&green>182&&blue<92)yellowIris++
              if(id==='Sleepy'&&state!=='gasp'&&red>173&&green<180&&blue<87){
                if(y< -1.7) throw Error('Colour above eyelid at '+unit+'px, gaze '+gaze)
                amber++
              }
              if(id==='Round' && state==='rest' && red<78 && green<61 && blue<57){
                centroid+=x
                pupil++
              }
            }
            if(!ink)throw Error('Blank '+id+' '+state)
            if(id==='Sleepy'&&index<3&&!!amber!==(gaze!==0))throw Error('Sleepy gaze '+gaze)
            if(id==='Round'&&state==='rest')offsets.push(centroid/pupil)
            if(state==='rest'&&sample===1&&blueIris<k*k*100)throw Error('Missing large blue iris')
            if(state==='rest'&&sample===2&&yellowIris<k*k*40)throw Error('Missing yellow iris')
            if(sample>=0&&index<4){
              const row=sample*2+level
              sheet.drawImage(canvas,index*width+(side<0?4:88),96*row+27+sample*22,84,84)
            }
            checks++
          }
          if(offsets.length){
            if(offsets.some(x=>!Number.isFinite(x)||(gaze?x*gaze<=0:Math.abs(x)>1.1)))throw Error('Unpaired gaze '+offsets)
            if(Math.abs(offsets[0]-offsets[1])>1.8)throw Error('Gaze divergence '+offsets)
          }
        }
      }
    }
    return {checks,eyeSets:looks.eyeset.length,proof:surface.toDataURL()}
  })
  assert.equal(result.eyeSets,26)
  mkdirSync(out,{recursive:true})
  writeFileSync(out+'/gaze.png',Buffer.from(result.proof.split(',')[1],'base64'))
  console.log(result.checks+' ink checks across '+result.eyeSets+' eye sets')
} finally { await browser.close() }
