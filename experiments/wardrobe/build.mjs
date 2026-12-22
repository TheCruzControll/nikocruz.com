// Build portable, offline HTML using only the portfolio's pinned Toe Beans package.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {deflateSync} from 'node:zlib'
import {crc32} from 'node:zlib'
import {Batch,raster} from './render.mjs'
import {initial,Motion} from './dynamics.mjs'
import {swatch} from './parts.mjs'
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8')
const root='../../node_modules/toe-beans-ui/'
const uri=(file,type)=>'data:'+type+';base64,'+readFileSync(new URL(root+file,import.meta.url)).toString('base64')
const css=read(root+'dist/foundations.css').replaceAll(/url\(\.\.\/([^)]*)\)/g,(_,p)=>'url('+uri(p,p.endsWith('ttf')?'font/ttf':'font/woff')+')')+'\n'+read('common.css')
const licenses=['Lora','DM-Sans','DM-Mono'].map(n=>read(root+'assets/fonts/'+n+'-OFL.txt')).join('\n')
function uint(v){const b=Buffer.alloc(4);b.writeUInt32BE(v);return b}
function chunk(k,data){
  const bytes=Buffer.concat([Buffer.from(k),data])
  return Buffer.concat([uint(data.length),bytes,uint(crc32(bytes))])
}
function poster(fn,config={},size=520,scale=.84){
  const b=new Batch(),s={...initial(),...config}
  b.begin(s.yaw,s.pitch,scale*size/520,size*.5,size*.5)
  fn(b,s,new Motion())
  const data=Buffer.from(raster(size,size)(b).buffer),rows=[]
  for(let y=0;y<size;y++)rows.push(Buffer.from([0]),data.subarray(y*size*4,(y+1)*size*4))
  const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',Buffer.concat([uint(size),uint(size),Buffer.from([8,6,0,0,0])])),chunk('IDAT',deflateSync(Buffer.concat(rows))),chunk('IEND',Buffer.alloc(0))])
  return 'data:image/png;base64,'+png.toString('base64')
}
const lab=process.argv[2]!=='archive',name=lab?'lab':'archive'
const pics=lab?['Zip','Snap','Cloth','Turn'].map(study=>poster(swatch,{study},384,1.38)):await (async()=>{
  const {noro}=await import('./noro.mjs')
  return [poster(noro,{hang:1,yaw:0,pitch:-.035,zip:.81},670,.97),...[{}, {yaw:Math.PI}, {roll:1}, {snap:1,zip:.1}].map(p=>poster(noro,{pitch:0,zip:.81,...p},176,.94))]
})()
const modules=['dynamics','render','parts',...lab?[]:['noro'],'stage',name]
const js='const POSTERS=[document.getElementById("still").src,...'+JSON.stringify(pics.slice(1))+'];\n'+modules.map(n=>read(n+'.mjs').replace(/^import .*$/gm,'').replace(/^export /gm,'')).join('\n')
new Function(js)
if (js.includes('</script>')) throw new Error('Inline script terminated early')
const html=read(name+'.html').replace('/*BASE*/',()=>css).replace('src="MARK"','src="'+uri('assets/identity/mark.svg','image/svg+xml')+'"').replace('src="POSTER"','src="'+pics[0]+'"').replace('/*CODE*/',()=>js).replace('</html>','<!-- '+licenses+' --></html>')
mkdirSync('dist',{recursive:true})
writeFileSync('dist/'+(lab?'Wardrobe-Lab':'Noro')+'.html',html)
