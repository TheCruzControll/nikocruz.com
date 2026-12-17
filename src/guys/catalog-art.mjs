import {frames,drawFrames} from './eyewear.mjs'
import { colors, hairPalette, strands, fabrics, coats, complexions } from './kit.mjs'
import { drawEye, drawMouth, drawNose, drawBrow, facePrint } from './ink.mjs'

// All drawings share a 100-unit artboard. The canvas only paints the part
// being chosen. Keep the top right corner free for the selection check.
const fur = { 'Boh Boh': '#fff0cf', Yuzu: '#c18a58' }
const originalHair = {
  Village: '#27232a',
  Fashion: '#30282b',
  DJ: '#9277cd',
  Runner: '#713f29',
  'Muay Thai': '#432727',
  Tech: '#38272a',
  Yuzu: '#75492d',
  'Boh Boh': '#674335',
}
const faces = {
  Village: '#f5a860',
  Fashion: '#ce8a57',
  Tech: '#f3bb8d',
  'Muay Thai': '#bc7549',
  Runner: '#ebaa74',
  DJ: '#ffdcac',
  ...fur,
}
const indigo = '#253252',
  orange = '#f67b27',
  cream = '#fff7de',
  wine = '#b9302e'
const originalFabric = {
  Selvedge: '#263550',
  'Denim jacket': '#192545',
  Fashion: indigo,
  Tech: '#eea832',
  'Muay Thai': '#35366d',
  DJ: '#483b61',
  Runner: '#21a794',
  ...fur,
}

function match(part, r) {
  const seat = !!fur[r.outfit] || r.outfit === 'Tech'
  if (part === 'hat')
    return (
      { Runner: 'Track cap', DJ: 'Headphones', Tech: 'Glasses', 'Muay Thai': 'Headband' }[r.head] ||
      'Auto'
    )
  if (part === 'prop') return { DJ: 'Record', Fashion: 'Keys' }[r.outfit] || 'Auto'
  if (part === 'bottoms') return seat && r.shoes !== 'Matching' ? 'DJ' : r.outfit
  if (part === 'shoes') return seat && r.bottoms !== 'Matching' ? 'DJ' : r.outfit
}
export function faceIcon(r) {
  const c=document.createElement('canvas')
  c.width=c.height=600
  const ctx=c.getContext('2d')
  ctx.scale(6,6)
  illustrate(ctx,'portrait',r.head,r.head,null,strands[r.hair],r)
  return c.toDataURL()
}

export function drawCatalog(nodes, r) {
  for (const tile of nodes) {
    const { part, pick } = tile.closest('button').dataset
    const type = pick === 'Matching' ? match(part, r) : pick
    const color =
      part === 'outfit' || (part === 'bottoms' && pick === 'Matching') ? colors[r.color] : null
    const guide = ['style', 'expression', 'mouth'].includes(part) ? r.head : ''
    const modern=r.version===3
    const key = (modern ? [part,type,r.head,r.hair,r.iris,r.skin,r.markings,r.fur,r.color,r.eyeset]
      : [part, type, guide, color, part === 'style' ? r.hair : '']).join('/')
    if (tile.dataset.art === key) continue
    tile.width = tile.height = 224
    const ctx = tile.getContext('2d')
    ctx.scale(2.24, 2.24)
    illustrate(ctx, part, type, guide, modern&&part==='outfit'?fabrics[r.color]:color, modern?strands[r.hair]:hairPalette[r.hair], r)
    tile.dataset.art = key
  }
}
function illustrate(ctx, part, pick, head, color, dye, r) {
  const ink = '#493331',
    bone = '#ddd9ca',
    line = '#838274',
    blush = '#e7976e'
  ctx.lineCap = ctx.lineJoin = 'round'
  function oval(x, y, rx, ry, color, edge, width = 1.8) {
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    if (color) {
      ctx.fillStyle = color
      ctx.fill()
    }
    if (edge) {
      ctx.lineWidth = width
      ctx.strokeStyle = edge
      ctx.stroke()
    }
  }
  function stroke(path, color, width) {
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke(new Path2D(path))
  }
  function shape(path, color, edge, width = 1) {
    ctx.fillStyle = color
    ctx.fill(new Path2D(path))
    if (edge) stroke(path, edge, width)
  }
  function mirror(draw) {
    ctx.save()
    draw()
    ctx.translate(100, 0)
    ctx.scale(-1, 1)
    draw()
    ctx.restore()
  }
  function star(x, y, size, tint) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size, size)
    shape('M0 -1 Q.12 -.18 .72 0Q.12 .18 0 1Q-.12 .18 -.72 0Q-.12 -.18 0 -1', tint)
    ctx.restore()
  }
  function catEars(name) {
    mirror(() => {
      shape('M14 44Q10 13 17 13Q26 14 38 29Z', name === 'Yuzu' ? '#7d4b34' : '#99532d')
      shape('M18 38L18 19L31 31Z', '#f7a786')
    })
  }
  function eyes(name, mood) {
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.translate(50 + s * 19, mood === 'Curious' ? 50 - s * 2 : 50)
      if (mood === 'Happy') {
        stroke('M-11 4Q0 -13 11 4', '#482d24', 4.4)
        ctx.restore()
        continue
      }
      if (mood === 'Sleepy') ctx.scale(1, 0.48)
      if (mood === 'Curious') ctx.scale(1, s < 0 ? 0.84 : 1.17)
      if(name==='Village'){
        oval(0,0,7.6,12,cream)
        oval(.9,0,6.7,12,'#28232a')
        oval(1,-4,1.8,3.2,cream)
        stroke('M-8 -18Q0 -20 8 -18', '#302628', 3.1)
      } else if (fur[name] || name === 'DJ' || name === 'Runner') {
        stroke(name === 'Runner' ? 'M-11 3Q0 -12 11 3' : 'M-11 -2Q0 8 11 -2', '#482d24', 4.2)
      } else {
        oval(0, 0, 11, 11.5, cream, '#452d26', 1.6)
        oval(-s * 1.5, 0, 8.6, 11, '#302026')
        oval(-3, -5, 1.35, 1.35, '#ffffff90')
        if (name === 'Muay Thai') stroke(s > 0 ? 'M-9 -12L9 -19' : 'M-9 -19L9 -12', ink, 3.4)
      }
      ctx.restore()
    }
  }
  // Version-three tiles draw the selected part directly, using the same
  // palette and facial paths as the turntable. Never render mini models.
  if (r.version===3 && pick !== 'None') {
    const coat=coats[r.fur], human=r.head==='Human'
    const dark='#352729', blush='#ed9288', trim='#22172632', paw='#fff1d8'
    const paint=colour=>shape('M0 0H100V100H0Z',colour)
    if(['eyeset','expression','brow','nose','mouth'].includes(part)) {
      if(part==='mouth'||part==='nose'){
        ctx.translate(50,50)
        const scale=part==='nose'?5.6:3.45
        ctx.scale(scale,scale)
        if(part==='nose')drawNose(ctx,pick,human)
        else drawMouth(ctx,pick)
        return
      }
      for(const s of [-1,1]){
        ctx.save()
        ctx.translate(50+s*20,50)
        if(part==='brow'){
          ctx.scale(s*2.35,2.35)
          drawBrow(ctx,pick,dye)
        }else{
          const face={...r,expression:'Original',[part]:pick}
          ctx.scale(1.57,1.57)
          if(face.expression==='Curious')ctx.rotate(-.14*s)
          drawEye(ctx,face,s,'rest',face.eyeset==='Round'&&human?1.27:0)
        }
        ctx.restore()
      }
      return
    }
    if(part==='head'||part==='markings'||part==='portrait'){
      const species=part==='head'?pick:r.head
      const cat=species==='Cat'
      const hair=species==='Human'?complexions[r.skin]:part==='head'&&human?cat?'#b18059':'#e18a46':coat
      const mask=part==='portrait'?r.markings:part==='head'?cat?'Tabby':species==='Squirrel'?'Blaze':'Plain':pick
      const calico=mask==='Calico'
      const blue=mask==='Blue point'?'#548fce':null
      if(cat) {
        for(const s of [-1,1]){
          ctx.save()
          ctx.translate(50,0)
          ctx.scale(s,1)
          shape('M6 42L22 10Q24 6 25 12L31 52Z',calico?s>0?'#cc6d3a':dark:blue||hair,trim)
          shape('M15 39L23 19L27 44Z',blush)
          ctx.restore()
        }
      }else if(species==='Squirrel') mirror(()=>{
        oval(22,30,13,13,blue||hair,trim)
        oval(22,30,8.5,8.5,blush)
      })
      else mirror(()=>oval(17,59,7,8,hair))
      const face=new Path2D('M16 57C16 38 30 28 50 28S84 38 84 57Q84 83 50 83T16 57')
      ctx.fillStyle=hair
      ctx.fill(face)
      ctx.lineWidth=1
      ctx.strokeStyle=trim
      ctx.stroke(face)
      ctx.save()
      ctx.clip(face)
      if(calico){
        paint('#fff3d4')
        oval(26,34,22,24,dark)
        oval(79,35,23,25,'#d67635')
      }else if(mask==='Tabby'){
        mirror(()=>{
          stroke('M37 26L41 39M12 50L23 52M15 58L24 59',dark,3)
        })
        stroke('M50 26V42',dark,4)
      }else if(mask==='Mask')mirror(()=>oval(36,55,14,11,dark))
      else if(mask==='Blaze')shape('M47 24L37 69L63 69L53 24Z',paw)
      if(blue)shape('M18 58Q24 44 50 46Q76 44 82 58Q85 76 50 77Q15 76 18 58Z',blue)
      else if(species!=='Human')oval(50,76,24,13,paw)
      ctx.restore()
      if(part==='portrait'){
        ctx.translate(16,25)
        ctx.scale(.68,.66)
        facePrint(ctx,r,'rest',human?1.27:0)
        return
      }
      for(const s of [-1,1]){
        ctx.save()
        ctx.translate(50+s*14,56)
        ctx.scale(.77,.77)
        drawEye(ctx,{...r,head:species,eyeset:species==='Human'?'Round':cat?'Half moon':'Pip',expression:'Original'},s)
        ctx.restore()
      }
      ctx.translate(50,64)
      drawNose(ctx,species==='Human'?'Flat D':cat?'Triangle':'Oval',species==='Human')
      ctx.translate(0,6)
      drawMouth(ctx,cat?'Kitten':'Smile')
      return
    }
    if(part==='ears'){
      mirror(()=>{
        if(pick==='Round'){
          oval(30,50,18,20,coat,trim)
          oval(30,50,12,14,blush)
        }else{
          const fold=pick==='Fold'
          shape(fold?'M13 71Q15 29 25 26Q33 24 45 71Z':'M15 71L24 23Q26 15 29 24L47 71Z',coat,trim)
          shape('M22 63L27 34L39 63Z',blush)
          if(fold)shape('M17 33Q28 14 40 42L26 48Z',coat,trim)
          if(pick==='Tuft')stroke('M25 24L22 15M26 25L27 13',coat,3)
        }
      })
      return
    }
    if(part==='tail'){
      if(pick==='Curl'){
        stroke('M18 74Q40 79 54 54',coat,16)
        oval(57,46,30,30,coat,trim)
        stroke('M23 74C45 73 30 28 58 28C86 28 78 66 59 64C40 63 43 43 56 43Q64 43 61 49',paw,5)
      }else if(pick==='Short'){
        oval(50,56,21,20,coat,trim)
        oval(55,46,13,10,paw)
      }else {
        const path='M22 74C63 77 49 31 76 25'
        stroke(path,coat,19)
        ctx.setLineDash([4,18])
        if(pick==='Ringed')stroke(path,'#57372f',19)
        ctx.setLineDash([])
        oval(76,25,9.6,9.6,pick==='Ringed'?dark:paw)
      }
      return
    }
    if(part==='style'){
      const silhouettes={
        Fringe:'L76 44L70 51L60 41L51 48L41 40L31 49L24 43L18 64',
        Crop:'L75 48Q50 38 25 48L18 64',
        Bowl:'Q50 59 18 64',
        Part:'L75 49Q63 47 59 29Q54 48 26 53L18 64',
        'Side sweep':'L75 52L67 39Q50 64 27 55L18 64',
        Bob:'L82 76L67 80L68 51L32 51L33 80L18 76L18 64',
        Waves:'Q83 76 70 77L68 54Q59 56 55 40Q48 58 32 55L31 78Q15 75 18 64',
        Curtains:'Q53 65 50 34Q47 65 18 64',
        Pixie:'L72 46L60 49L63 39L36 54L40 48L18 64',
        Spikes:'L74 40L63 52L55 41L49 53L40 37L27 52L24 44L18 64',
        Buns:'L75 49Q60 52 51 37Q44 52 25 50L18 64',
      }
      if(pick==='Buns')mirror(()=>oval(25,32,13,13,dye,trim))
      if(pick==='Spikes'||pick==='Pixie')shape('M17 53L12 31L29 36L28 17L40 24L52 12L58 27L75 18L74 34L85 29L82 54Z',dye)
      shape('M18 64Q8 20 50 20Q92 20 82 64'+silhouettes[pick]+'Z',dye,trim)
      stroke('M27 39Q34 27 48 27','#ffffff30',3)
      return
    }
    if(part==='outfit'&&pick==='Gumdrop dress'){
      const dress='M37 16Q50 28 63 16L80 25L89 42L74 48L67 39L84 80Q50 90 16 80L33 39L26 48L11 42L20 25Z'
      shape(dress,color||'#f4c9c1',trim)
      ctx.save()
      ctx.clip(new Path2D(dress))
      const dots=['#f57365','#73c495','#fbac2e','#e7639c','#8a65be']
      for(let row=0;row<6;row++)for(let col=0;col<6;col++)
        oval(10+col*16+(row%2)*8,18+row*13,7.8,7.8,dots[(row*3+col)%dots.length])
      ctx.restore()
      stroke('M37 16Q50 32 63 16',cream,3)
      return
    }
    if(part==='outfit'&&pick==='Overall dress'){
      const denim=color||'#203c82'
      const green=r.color==='Leaf green'
      shape('M38 17Q50 26 62 17L76 21L90 40L76 50L68 40H32L24 50L10 40L24 21Z','#faf5e8',trim)
      stroke('M15 34L28 43M85 34L72 43M37 19Q50 27 63 19M26 30H74',green?'#f57f29':'#c62c21',5)
      mirror(()=>stroke('M32 20L39 43',denim,7))
      shape('M35 35H65Q67 61 81 80Q50 88 19 80Q33 61 35 35Z',denim,trim)
      stroke('M40 44H60V51Q50 60 40 51ZM30 60Q50 64 70 60M50 63V78',green?'#a7e2a6':'#afc6ec',1.5)
      mirror(()=>oval(38,36,3,3,'#e8b65e'))
      return
    }
    if(part==='outfit'&&(pick==='Aran knit'||pick==='Farmer overalls')){
      const bib=pick==='Farmer overalls'
      const fill=color||(bib?'#cf4b4c':'#254fa6')
      shape('M38 20L27 23Q22 24 18 35L7 66L21 72L30 52L26 79Q50 85 74 79L70 52L79 72L93 66L82 35Q78 23 73 23L62 20Z',fill,trim)
      stroke('M38 20Q50 27 62 20',fill,8)
      if(bib){
        mirror(()=>{
          stroke('M19 38L26 42M15 48L23 52M12 59L21 63','#fff2e0a0',4)
          stroke('M33 22L41 47','#4168b9',7)
        })
        shape('M35 42H65L74 79Q50 85 26 79Z','#3556aa')
        stroke('M39 55H61V64Q50 73 39 64Z','#96b1e0',1.4)
        mirror(()=>oval(39,44,3.2,3.2,'#f3bd52'))
      }else{
        stroke('M27 77Q50 82 73 77M11 65L21 69M79 69L89 65M40 22Q50 28 60 22','#07155747',5)
        for(const x of [35,50,65])for(const y of [34,50]){
          stroke('M'+x+' '+y+'l5 8 -5 8 -5 -8Z','#eef6ff55',2.5)
        }
      }
      return
    }
    if(part==='outfit'&&pick!=='Selvedge'&&pick!=='Denim jacket'){
      const long=pick==='Sweater'||pick==='Hoodie'
      const vest=pick==='Vest'||pick==='Singlet'
      const fill=color||{Sweater:'#f7ddaa',Shirt:'#88bfc0',Hoodie:'#a75d42',Vest:'#638367',Singlet:'#2d2b35'}[pick]
      if(pick==='Hoodie')oval(50,26,22,15,fill,trim)
      const garment=long?'M36 22Q16 23 14 43L8 69L21 73L30 50L28 79Q50 85 72 79L70 50L79 73L92 69L86 43Q84 23 64 22Z':
      vest?'M39 19Q50 25 61 19L70 24Q67 40 75 44L78 79Q50 86 22 79L25 44Q33 40 30 24Z':
      'M36 22L22 25L10 51L23 57L30 44L26 79Q50 85 74 79L70 44L77 57L90 51L78 25L64 22Z'
      shape(garment,fill,trim,1.4)
      if(long)stroke('M12 66L21 69M79 69L88 66',trim,5)
      stroke('M31 76Q50 79 69 76',trim,4)
      if(pick==='Sweater'){
        stroke('M36 23Q50 40 64 23',trim,5)
        const thread=fill===fabrics.Cream?'#af7756':paw
        stroke('M30 47H70M30 62H70M32 55L38 50L44 55L38 60ZM44 55L50 50L56 55L50 60ZM56 55L62 50L68 55L62 60Z',thread,1.65)
      }else if(pick==='Hoodie'){
        stroke('M36 22Q50 45 64 22',trim,6)
        stroke('M43 33L42 46M57 33L58 46',cream,2)
        shape('M39 56H61L68 70H32Z',trim)
      }else if(pick==='Shirt'){
        shape('M31 25L39 19L50 31L38 38ZM69 25L61 19L50 31L62 38Z',trim)
        stroke('M50 35V78',trim,1)
        for(const h of [39,51,64])oval(50,h,1.6,1.6,cream)
        shape('M55 43H68V54L61 57L55 54Z',trim)
        stroke('M57 43H66',cream,1.4)
        stroke('M64 43L66 38','#ed9533',2)
      }else if(pick==='Vest'){
        shape('M38 20L50 52L62 20Z',cream,'#ecbb72',1.3)
        for(const h of [56,65,73])oval(50,h,1.7,1.7,'#f9b74e',trim,.6)
      }else{
        stroke('M39 21Q50 41 61 21',trim,4)
        mirror(()=>{
          stroke('M32 43H43',wine,8)
          stroke('M32 43H43',cream,5)
          stroke('M32 43H43','#273669',2)
        })
        stroke('M44 54L50 58L56 54',cream,2)
      }
      return
    }
    if(part==='bottoms'&&pick==='Fur'){
      mirror(()=>{
        shape('M25 30Q31 24 44 30L43 66Q37 76 26 66Z',coat,trim)
        if(r.markings==='Tabby')stroke('M27 37L42 40M28 48L42 50',dark,4)
        oval(34,65,9,8,paw,trim,1)
      })
      return
    }
    if(part==='bottoms'&&pick==='Bib jeans'){
      mirror(()=>{
        shape('M50 23H21L23 75H44L50 45Z','#3557ae',trim)
        shape('M26 54H41V64H26Z','#223e82')
        stroke('M25 74H42','#b5c5ea',7)
      })
      stroke('M24 29H76M50 30V42','#7a90cd',2)
      return
    }
    if(part==='bottoms'&&pick==='Muay Thai'){
      shape('M23 25H77L84 74H53L50 65L47 74H16Z','#aa2925',trim)
      stroke('M26 30H74M25 30L19 71M75 30L81 71','#19171d',7)
      stroke('M46 30H54',cream,4)
      for(const x of [37,50,63])star(x,49,6,'#ffc154')
      return
    }
    if(part==='bottoms'&&pick==='Trunks'){
      shape('M25 26H75L85 70L57 74L50 51L43 74L15 70Z',dark)
      stroke('M25 33H75M17 68L42 71M58 71L83 68',wine,5)
      stroke('M26 29H74M24 37H76M17 66L42 69M58 69L83 66',cream,1.8)
      return
    }
    if(part==='prop'&&pick==='Computer'){
      shape('M14 27Q14 22 19 22H81Q86 22 86 27V73Q86 78 81 78H19Q14 78 14 73Z',dark)
      shape('M19 28H81V65H19Z','#83d2ac')
      stroke('M28 38L36 46L28 54M43 54H55','#29333e',3.5)
      oval(76,71,2,2,'#e95345')
      return
    }
    if(part==='prop'&&pick==='Flower'){
      stroke('M40 80Q55 56 51 35','#347343',4)
      shape('M48 67Q76 68 76 50Q52 52 48 67Z','#6da965')
      for(let i=0;i<8;i++){
        const t=i*Math.PI/4
        oval(51+Math.cos(t)*14,35+Math.sin(t)*14,9,9,cream,'#c6a983',1.1)
      }
      oval(51,35,10,10,'#f3b431')
      return
    }
    if(part==='prop'&&pick==='Gloves'){
      mirror(()=>{
        shape('M16 60Q6 31 23 26Q43 20 44 42L45 57L36 67Z',dark)
        oval(41,51,6,11,'#443740',dark)
        shape('M16 58L42 62L39 79L15 75Z',cream,dark,1.75)
        stroke('M18 60L40 63','#e95345',3)
      })
      return
    }
    if(part==='shoes'&&pick==='Wraps'){
      mirror(()=>{
        shape('M20 29H42L43 69H14Q10 62 20 56Z',dark)
        stroke('M21 33H41M21 39H41',cream,2)
        oval(27,70,14,5,complexions[r.skin])
      })
      return
    }
    if(part==='detail'&&['Peach','Blush'].includes(pick)) {
      mirror(()=>oval(29,51,13,7,pick==='Peach'?'#ffab6c':'#f18378'))
      return
    }
    if(part==='shoes'&&pick==='Paws')pick='Yuzu'
  }
  if (pick === 'None' || pick === 'Auto') {
    if (pick === 'Auto')
      stroke(
        'M30 52L30 38Q30 32 36 32H63L57 26M63 32L57 38 M70 48L70 62Q70 68 64 68H37L43 74 M37 68L43 62',
        line,
        3.8,
      )
    else {
      oval(50, 50, 22, 22, null, line, 3)
      stroke('M35 65L65 35', line, 3)
    }
  } else if (part === 'head') {
    const face = faces[pick]
    if (fur[pick]) catEars(pick)
    else mirror(() => oval(17, 56, 5, 7, face, '#70492e44', 1.4))
    oval(50, 51, 34, 31, face, '#643a2e30', 1.5)
    if (pick === 'Boh Boh') {
      shape('M16 48Q19 23 48 20Q48 35 35 42L30 45Q23 48 16 48', '#d9803a')
      shape('M48 20Q67 18 78 33Q59 37 48 20', '#694337')
    }
    if (pick === 'Yuzu') {
      for (let i = -1; i <= 1; i++) {
        ctx.save()
        ctx.translate(50 + i * 11, 22 + Math.abs(i) * 3)
        ctx.rotate(-i * 0.12)
        shape('M-3 0Q-3 16 0 17Q3 16 3 0Z', '#75432d')
        ctx.restore()
      }
    }
    ctx.save()
    ctx.translate(17, 22)
    ctx.scale(0.66, 0.66)
    eyes(pick, 'Original')
    ctx.restore()
    if (fur[pick]) {
      oval(50, 63, 2, 1.5, ink)
      stroke('M44 65q3 4 6 0q3 4 6 0', ink, 1.4)
      mirror(() => stroke('M21 59l7 2M22 65l6 -1', ink, 1.5))
    } else if(pick==='Village'){
      shape('M50 54L47 62H53Z','#e6682c')
      stroke('M44 66Q50 69 56 65',ink,1.7)
      mirror(()=>oval(29,62,4.5,2.8,'#fd815878'))
    } else if (pick === 'Runner') oval(50, 65, 4, 3, ink)
    else stroke('M46 65q4 3 8 0', ink, 1.7)
  } else if (part === 'style') {
    const fill = dye || originalHair[head]
    const cat = fur[head]
    const crop = pick === 'Crop'
    if (pick === 'Buns')
      mirror(() => {
        oval(25, 31, 13, 14, fill)
        stroke('M16 32Q17 22 25 21', '#ffffff2e', 2.3)
      })
    if (cat) catEars(head)
    if (pick === 'Bob') shape('M18 41Q13 72 21 78Q35 85 50 80Q65 85 79 78Q87 72 82 41Z', fill)
    else if (!crop && !cat && ['Fashion','Village'].includes(head))
      mirror(() => shape('M18 43Q21 69 13 69Q20 77 29 71L35 52Z', fill))
    oval(50, 53, 29, 29, '#e7e6dc', '#bcbcb0', 1.5)
    if (cat && !crop) {
      if (head === 'Yuzu') stroke('M41 26l2 9M50 24v13M59 26l-2 9', fill, 3.5)
      else shape('M22 49Q26 24 51 24Q49 38 22 49', fill)
    } else {
      const crown = 'M19 60C8 30 25 15 48 15C74 13 91 32 81 60'
      const bangs = crop
        ? 'L76 42Q49 29 24 42Z'
        : head==='Village'
          ? 'L72 36L69 43L65 32L55 42L53 30L42 42L39 32L29 44L28 38L24 49Z'
        : head === 'Muay Thai'
          ? 'L71 37L60 46L55 36L42 44L38 39L23 53Z'
          : 'L72 43Q61 41 52 31Q48 41 38 46L40 38Q35 45 29 46Z'
      shape(crown + bangs, fill)
      if (!crop) {
        stroke('M28 34Q32 23 46 21M48 22Q43 32 31 40M54 22Q61 32 70 35', '#ffffff22', 2.1)
        if (head === 'Muay Thai') shape('M26 26Q24 13 32 17L40 21Q42 6 52 16Q61 11 64 22Z', fill)
      }
    }
  } else if (part === 'expression') {
    eyes(head, pick)
  } else if (part === 'mouth') {
    if (pick === 'Surprised') oval(50, 50, 9, 12, '#69312c')
    else if (pick === 'Smile') stroke('M25 41Q50 71 75 41', '#69312c', 6)
    else if (pick === 'Pout') stroke('M29 55Q50 38 71 55', '#69312c', 6)
    else if (head === 'Runner') {
      oval(50, 50, 14, 12, ink)
      oval(50, 55, 8, 4, '#eb9076')
    } else if (fur[head]) stroke('M26 49Q38 62 50 45Q62 62 74 49', ink, 4)
    else stroke('M35 47Q50 57 65 47', '#69312c', 4.7)
  } else if (part === 'outfit') {
    const swatch = color || originalFabric[pick]
    const trim = '#13111d33'
    if (['Tech', 'DJ', 'Fashion','Selvedge','Denim jacket'].includes(pick) || fur[pick]) {
      const jumper =
        'M35 20Q50 16 65 20Q80 22 85 40L91 67Q87 73 77 73L71 55L72 78Q51 86 28 78L29 55L23 73Q13 73 9 67L15 40Q20 22 35 20Z'
      if (pick === 'Tech') oval(50, 26, 23, 16, '#b56d26')
      shape(jumper, swatch, '#58403026', 1.3)
      stroke('M30 78Q50 83 70 78 M12 68L21 71 M79 71L88 68', trim, 5)
      stroke('M35 21Q50 36 65 21', trim, 6)
      if (pick === 'DJ') {
        stroke('M50 30L50 75', '#ac96d1', 1.8)
        oval(50, 38, 1.8, 3, '#e1d9fb')
      } else if(pick==='Denim jacket'){
        shape('M31 23L42 18L50 27L39 31ZM69 23L58 18L50 27L61 31Z',swatch,'#dfa34d',1.3)
        stroke('M27 38H73M46 30V78M28 74Q50 78 72 74M14 62L23 66M86 62L77 66','#dfa34d',1.5)
        mirror(()=>stroke('M30 40H43V55H30ZM31 45H42','#dfa34d',1.4))
        for(const y of [32,43,54,65,76])oval(51,y,1.9,1.9,'#c0bcb1')
      } else if(pick==='Selvedge'){
        shape('M39 19H61L50 33Z',cream)
        shape('M29 26L39 17L49 32L36 37ZM71 26L61 17L51 32L64 37Z','#18233d','#bd945e',1)
        stroke('M46 34V78M54 34V78M29 74Q52 79 71 74','#cba570',1.2)
        mirror(()=>stroke('M31 46H43V59L37 61L31 59ZM31 49L37 51L43 49','#e3bc81',1.1))
        for(const y of [36,54,70]) oval(50,y,2,2,'#f4d199')
      } else if (pick === 'Fashion') {
        shape('M31 21L39 16L50 26L37 34ZM69 21L61 16L50 26L63 34Z', '#ffffff26')
        stroke('M50 27V77M31 42H44L43 52L37 55L32 52ZM56 42H69L68 52L62 55L57 52Z', '#fff2c372', 1)
        for (let y = 32; y < 76; y += 10) oval(50, y, 1.4, 1.4, '#e5ddd2')
        star(62, 47, 3.5, '#ffbb29')
      } else if (pick === 'Tech') {
        stroke('M43 27L41 45M57 27L59 42', cream, 2.4)
        shape('M38 54H62L67 69H33Z', trim)
      } else {
        if (pick === 'Yuzu') shape('M36 26Q50 33 64 26L67 40L50 64L33 40Z', cream)
        stroke('M33 21Q50 35 67 21', pick === 'Boh Boh' ? orange : '#28886b', 6)
        star(50, 33, 6, '#ecad29')
      }
    } else {
      const tank = pick === 'Muay Thai'
      shape('M21 79L23 44Q32 37 30 18L40 16Q50 35 60 16L70 18Q68 37 77 44L79 79Q53 87 21 79', swatch)
      stroke('M22 44Q32 37 30 18 M70 18Q68 37 78 44 M40 16Q50 35 60 16', tank ? trim : '#c4e83f', 3.4)
      stroke('M24 77Q48 83 76 77', trim, 1.6)
      if (tank) star(50, 51, 17, '#ffba34')
      else {
        ctx.fillStyle = cream
        ctx.fillRect(34, 39, 32, 26)
        ctx.fillStyle = orange
        ctx.fillRect(34, 39, 32, 5)
        stroke('M40 48H47V60H40ZM52 48H60L55 60', '#20303b', 2.6)
      }
    }
  } else if (part === 'bottoms') {
    const skirt = pick === 'Skirt'
    const shorts = ['Shorts', 'Runner', 'Muay Thai'].includes(pick)
    const fight = pick === 'Muay Thai'
    const painter=pick==="Painter's pants"
    const wide=pick==='Wide jeans'||painter
    const denim = wide||['Jeans', 'Fashion', 'Tech','Selvedge','Cuffed'].includes(pick)
    const fabric = skirt
      ? wine
      : fight
        ? color || '#284080'
        : shorts
          ? '#126352'
          : denim
            ? color || indigo
            : fur[pick]
              ? color || fur[pick]
              : '#433957'
    if (skirt) {
      shape('M28 23H72L86 71Q53 81 14 71Z', fabric)
      for (let i = -3; i <= 3; i++) stroke(`M${50 + i * 5} 30L${50 + i * 9} 72`, '#580c1a50', 2.5)
      stroke('M17 67Q50 75 83 67', cream, 2.6)
      stroke('M29 27H71', '#781d2c', 5)
    } else {
      const top = shorts ? 26 : 18
      const bottom = shorts ? 69 : 81
      ctx.translate(0, top)
      mirror(() => {
        shape(
          painter ? 'M50 0H21L15 62L42 63Q44 26 50 26Z' : wide ? 'M50 0H21L11 61L47 63L50 25Z' : `M50 0H23L17 ${bottom - top - 3}Q32 ${bottom - top + 2} 46 ${bottom - top}L50 26Z`,
          fabric,
          '#11111c22',
          1,
        )
        stroke(
          `M20 ${bottom - top - 5}L44 ${bottom - top - 3}`,
          denim ? '#afa899' : fight ? '#eeac44' : '#00000022',
          denim ? 6 : 3,
        )
        if (wide||['Cuffed','Selvedge'].includes(pick)){
          shape(painter?'M16 55L43 56L42 63L15 62Z':wide?'M12 51L47 53V64L10 62Z':'M17 51L46 54V64L16 61Z','#95a7c3')
          if(painter)stroke('M20 56L19 61','#f5ebcf',4.4)
          stroke(painter?'M20 56L19 61':'M21 53L20 60','#c93833',1.4)
        }
        stroke(painter?'M32 6L20 18':'M24 9Q28 18 35 10', painter?'#dda557':'#ffffff58', 1.3)
        if(painter)stroke('M20 20L17 54','#dda557',1.1)
      })
      stroke('M25 3H75', fight ? '#edac3d' : '#17171b3a', 7)
      stroke('M50 6V24', '#14112344', 2)
      if (denim) oval(50, 4, 1.5, 1.5, '#ede0bd')
      if (fight) stroke('M24 3H76', wine, 3)
    }
  } else if (part === 'shoes') {
    const moc = ['Selvedge','Moc toes'].includes(pick)
    const combat=pick==='Combat boots'
    const boot = combat || pick === 'Boots' || moc
    const runner = pick === 'Trainers' || pick === 'Runner'
    const high = pick === 'High tops' || pick === 'DJ'
    const fighter = pick === 'Muay Thai'
    const sneaker = r.version===3 && (runner || high)
    const shoe = sneaker ? (high ? '#ed5a47' : '#405d8b') : combat ? '#25252a' : moc ? '#94522d' : runner
      ? orange
      : high
        ? '#8271b8'
        : fighter
          ? '#c8824d'
          : pick === 'Tech'
            ? cream
            : '#302930'
    for (let i = 0; i < 2; i++) {
      ctx.save()
      ctx.translate(i ? 53 : 12, i ? 45 : 36)
      if (fur[pick]) {
        oval(16, 9, 14, 16, cream, '#8a684b', 1.5)
        oval(16, 15, 7, 4, blush)
        for (let j = -1; j <= 1; j++) oval(16 + 7 * j, 5 + Math.abs(j) * 2, 2.6, 3, blush)
      } else {
        const sole = sneaker ? '#fff1d8' : combat?'#121216':moc ? '#dca862' : runner ? '#aaca3c' : high ? '#4c377d' : fighter ? '#ae693a' : '#805339'
        shape('M1 14H37V21Q27 27 5 24Q0 24 1 14Z', sole)
        const top = combat?-20:boot ? -12 : high ? -6 : 0
        shape(`M1 17Q-1 10 10 7L18 ${top}H36L37 18Q12 23 1 17Z`, shoe, '#231c2933', 1)
        oval(26.7, top, 9.4, 3.2, fighter ? wine : '#20192c99', fighter ? wine : shoe, 2.2)
        if (boot || fighter)
          stroke(
            `M18 ${top + 5}Q26 ${top + 8} 36 ${top + 5}`,
            fighter ? wine : combat?'#424348':'#864b36',
            fighter ? 7 : 2.2,
          )
        if(combat){
          for(let j=0;j<5;j++)stroke(`M${5+j*7} 20v6`,sole,4)
          for(let j=0;j<4;j++)stroke(`M${18-j*1.6} ${-12+j*5}l7 3`, '#88878e',1.7)
          stroke('M2 17Q20 20 37 17','#5a595f',1.5)
        }
        if(moc) stroke('M5 13Q8 10 16 13M15 4L22 7M18 0L25 3',cream,1.55)
        if (sneaker || runner || pick === 'Tech') stroke('M12 9L21 10M15 6L24 7', sneaker || runner ? cream : '#b19969', 1.7)
        if (runner && !sneaker) stroke('M25 14L34 8', '#bddc29', 2.6)
      }
      ctx.restore()
    }
  } else if (part === 'prop') {
    if (pick === 'Record') {
      oval(50, 50, 33, 33, '#211f29')
      for (let n = 18; n < 32; n += 3) oval(50, 50, n, n, null, '#494652', 0.8)
      oval(50, 50, 13, 13, orange)
      oval(50, 50, 2, 2, ink)
      star(50, 43, 3.5, cream)
    } else {
      ctx.save()
      ctx.translate(43, 30)
      ctx.rotate(-0.36)
      oval(0, 0, 11, 15, null, '#615b54', 5)
      oval(0, 0, 11, 15, null, '#dbd4bb', 2)
      oval(0, 18, 6, 6, null, '#615b54', 2.6)
      stroke('M3 21L13 45L18 43', '#72695a', 4)
      oval(-4, 27, 6, 8, '#352931')
      oval(3, 28, 4, 5, '#ffb53b')
      shape('M-11 35Q-3 23 4 35L2 49H-9Z', '#a2cc31', '#709920', 1.3)
      ctx.restore()
    }
  } else if (part === 'hat') {
    if (pick === 'Headphones') {
      stroke('M19 56C14 7 86 7 81 56', '#3e3653', 8)
      stroke('M18 45C22 11 78 11 82 45', '#ad99dc', 4.5)
      mirror(() => {
        oval(26, 63, 12, 17, '#292532')
        oval(20, 62, 10, 16, '#7961ab')
        oval(20, 62, 7, 13, '#69549d', '#b9a7ee', 1.4)
        star(20, 62, 6, '#ffdc56')
      })
    } else if (frames[pick]) {
      drawFrames(ctx,pick,50,52,96)
    } else if (pick === 'Glasses') {
      mirror(() => {
        oval(30, 53, 16, 15, null, '#322633', 4.4)
        stroke('M15 49L9 38', ink, 3)
      })
      stroke('M46 49Q50 46 54 49', '#322633', 3.5)
    } else if (pick === 'Track cap') {
      shape('M17 55Q18 21 51 21Q81 22 84 55Z', '#25a48a')
      stroke('M19 55H82', '#bedd41', 6)
      shape('M14 55Q4 69 26 72Q51 73 80 58Z', '#176455')
      stroke('M20 68Q37 74 70 61', '#acd033', 2)
      oval(51, 21, 5, 3, '#19a288')
      star(41, 39, 7, cream)
    } else {
      const braid = 'M18 55C10 30 86 30 82 48Q78 63 18 55'
      stroke('M20 52L11 70M24 52L19 78', wine, 4)
      stroke(braid, wine, 7)
      ctx.setLineDash([4, 5])
      stroke(braid, cream, 3)
    }
  } else if (part === 'detail') {
    oval(50, 52, 32, 28, '#e4e1d6', '#bab7aa', 1.5)
    for (const s of [-1, 1]) {
      oval(50 + s * 13, 50, 2.6, 3.4, '#99968b')
      if (pick === 'Freckles')
        for (const [x, y] of [
          [12, 62],
          [19, 58],
          [24, 63],
        ])
          oval(50 + s * x, y, 2.1, 2.1, '#8d472a')
    }
    if (pick === 'Flower') {
      for (let i = 0; i < 6; i++)
        oval(
          29 + 10 * Math.cos((i * Math.PI) / 3),
          32 + 10 * Math.sin((i * Math.PI) / 3),
          6.9,
          6.9,
          '#fffdf2',
          '#dbd6bf',
          0.8,
        )
      oval(29, 32, 6, 6, '#ff821e')
    }
  } else if (part === 'body' || part === 'pose') {
    const [width, height] = { Tiny: [0.93, 0.8], Tall: [0.938, 1.17], Chunky: [1.18, 0.915] }[pick] || [
      1, 1,
    ]
    const [tilt, dx, dy] = {
      'Head tilt': [-0.29, -3, 0],
      'Looking up': [0.1, 6, -8],
      Shy: [0.18, -6, 6],
      Hop: [-0.16, 1, -3],
    }[pick] || [0, 0, 0]
    const hop = pick === 'Hop'
    oval(50, 87, 18, 2.5, '#d4d2c6')
    ctx.save()
    ctx.translate(50, hop ? 77 : 86)
    if (hop) ctx.rotate(0.11)
    ctx.save()
    ctx.scale(width, height)
    for (const s of [-1, 1]) {
      stroke(`M${s * 6} -15L${s * 7} -4`, line, 12)
      stroke(`M${s * 6} -15L${s * 7} -4`, bone, 9)
      const arm = `M${s * 10} -28L${s * 17} -14`
      stroke(arm, line, 10)
      stroke(arm, bone, 7)
    }
    ctx.fillStyle = bone
    ctx.lineWidth = 1.7
    ctx.strokeStyle = line
    ctx.beginPath()
    ctx.roundRect(-13, -35, 26, 25, 9)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
    ctx.translate(0, -32 * height)
    ctx.rotate(tilt)
    oval(0, -15, 21, 19, part === 'body' ? '#f4f3ed' : '#edeadf', line, 1.6)
    if (part === 'pose') {
      for (const s of [-1, 1]) {
        oval(dx + s * 8, dy - 15, 2.2, 3, ink)
        if (pick === 'Shy') oval(dx + s * 11, dy - 10, 3, 1.65, blush)
      }
      stroke(`M${dx - 3} ${dy - 9} q3 3 6 0`, ink, 1.7)
    }
    ctx.restore()
    if (hop) stroke('M29 76l-5 6 M34 78l-1 5', line, 1.8)
  }
}
