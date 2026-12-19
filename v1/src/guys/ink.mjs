import {frames,drawFrames} from './eyewear.mjs'
import { irises, strands } from './kit.mjs'

export function ellipse(c,x,y,w,h,color,angle=0) {
  c.beginPath()
  c.ellipse(x,y,w,h,angle,0,2*Math.PI)
  c.fillStyle=color
  c.fill()
}
export function curve(c,path,color,width=2) {
  c.beginPath()
  c.moveTo(...path[0])
  for(const p of path.slice(1)) {
    if(p.length===2)c.lineTo(...p)
    else if(p.length===4)c.quadraticCurveTo(...p)
    else c.bezierCurveTo(...p)
  }
  c.lineJoin=c.lineCap='round'
  if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke()}
  else{c.fillStyle=color;c.fill()}
}

const ink='#58392f', dark='#392724', paper='#fff4e5'
// Radius, lid height, tilt and highlight style. Coordinates are in face
// units on a 100-wide head. Mirror only the contour, never the glint.
const contours={
  Round:[8,9,0,0], Almond:[9,7,1.5,-.2], 'Half moon':[10,8,6,0], Bright:[8,10,0,.1,1],
  Button:[6,7,0,0,0,true], Sleepy:[9,7,6.3,0], Wide:[10,10,0,0], Oval:[6.5,11,0,0],
  Curved:[8,8,1,.24], Dreamy:[9,9,4.2,0,1], Lash:[7,9,0,0,1],Leaf:[10,6,1,-.29],
  Dew:[7,9,0,.1,2,true], Pip:[5,6,0,0,1,true], Star:[9,10,0,0,3],Tall:[5,11,0,0,1,true],
  Soft:[8,9,2,0], Arch:[10,9,0,-.1], Open:[9,9,0,0], Taper:[8,10,2,-.28],
  Tilt:[8,8,2,.28],Dot:[4,4,0,0,0,true],Wink:[8,8,0,0,1], Spark:[9,10,0,0,1,true], Double:[7,10,0,0,2,true],
}
export function drawEye(c,r,s,state='rest',gaze=0){
  const k=r.eyeset, iris=irises[r.iris]
  const happy=state==='joy'||r.expression==='Happy'&&state==='rest'
  const shut=state==='shut'||state==='peek'&&s===1||k==='Wink'&&s===-1
  const sleepy=r.expression==='Sleepy'
  const surprised=state==='gasp'
  c.save()
  c.scale(s,1)
  if(shut||happy)curve(c,[[-7,1],[0,happy?-8:5,7,1]],dark,2.25)
  else if(k==='Arch'&&r.markings==='Blue point'){
    const blue='#172f60'
    c.scale(1,surprised?1.16:1.055)
    // Arched lids and a flat lower edge, adapted from the supplied cat01 prints.
    c.beginPath()
    c.moveTo(-9.2,8)
    c.bezierCurveTo(-10,-17,8.6,-18,9.2,7)
    c.quadraticCurveTo(9.3,10.6,6.5,10.4)
    c.lineTo(-6.6,10.1)
    c.quadraticCurveTo(-9,10,-9.2,8)
    c.fillStyle='#fffef5';c.fill()
    c.strokeStyle=blue;c.lineWidth=2.26;c.lineJoin='round';c.stroke()
    ellipse(c,s*gaze*.74,2.15,5.36,5.77,iris)
    ellipse(c,s*gaze*.74,2.15,4.6,5.08,dark)
  }else if(k==='Sleepy'&&!surprised&&(state==='peek'||gaze!==0)){
    // One aperture for sclera, iris and pupil. A moving pupil cannot
    // cross the upper lid or the outer corner of a half-open eye.
    c.save()
    c.beginPath()
    c.moveTo(-7.48,-1)
    c.quadraticCurveTo(.4,-2,7.48,-1)
    c.bezierCurveTo(7.54,r.small?9.81:6.94,-7.54,r.small?9.81:6.94,-7.48,-1)
    c.fillStyle=paper
    c.fill()
    c.clip()
    ellipse(c,s*gaze*.86,.51,r.small?4.86:4.17,r.small?5.93:5.12,iris)
    ellipse(c,s*gaze*.86,.86,r.small?2.59:1.99,r.small?3.69:3.17,dark)
    c.restore()
    curve(c,[[-7.48,-1],[.4,-2,7.48,-1]],dark,r.small?2.91:2.21)
  }else if(k==='Sleepy'&&!surprised){
    curve(c,[[-8,1],[-4,4,4,4,8,.1]],dark,r.small?3.23:2.49)
    curve(c,[[5,2],[8,2,9,1]],dark,1.27)
  }else if(!surprised && ['Arch','Round','Bright'].includes(k)){
    // A clipped lower edge and an open bottom let the gaze read at hill size.
    // Eye contours mirror across the face. The light always comes from left.
    const arch=k==='Arch',bright=k==='Bright'
    const w=bright?7.32:arch?9.23:8.94,h=bright?9.11:arch?10.21:8.95
    if(sleepy)c.scale(1,.69)
    c.save()
    c.beginPath()
    if(arch){
      c.moveTo(-w+.37,h*.78)
      c.bezierCurveTo(-w-2,-h*.45,-w*.56,-h,w*.04,-h)
      c.bezierCurveTo(w*.84,-h,w+.94,-h*.18,w-.48,h*.78)
      c.quadraticCurveTo(1,h*.97,-w+.37,h*.78)
    }else c.ellipse(0,0,w,h,0,0,Math.PI*2)
    c.fillStyle=paper;c.fill();c.clip()
    const x=(bright?-.35:arch?-1.64:-.54)+s*gaze*(k==='Round'?1.96:.66)
    const rw=bright?w+1.3:arch?w*.666:w*.713,rh=bright?h+1:arch?h*.698:h*.721
    ellipse(c,x,.26,rw,rh,iris)
    ellipse(c,x-.13,.13,rw*(bright?.81:r.small?.377:.323),rh*(bright?.78:r.small?.388:.316),'#392622')
    if(bright||arch||r.head==='Squirrel')ellipse(c,x-2.03*s,-3.32,bright?2.54:1.69,bright?2.74:1.83,'#fff8e9')
    c.restore()
    if(arch)curve(c,[[-w+.37,h*.78],[-w-2,-h*.45,-w*.56,-h,w*.04,-h],[w*.84,-h,w+.94,-h*.18,w-.48,h*.78]],ink,1.54)
    else if(!bright){
      c.beginPath();c.ellipse(0,0,w,h,0,0,2*Math.PI)
      c.lineWidth=r.small?1.95:.985;c.strokeStyle='#624137';c.stroke()
    }
  }else if(k==='Calm'&&!surprised){
    c.scale(1,sleepy?.74:1)
    ellipse(c,-1.55+s*gaze,0,5.15,5.69,iris)
    ellipse(c,-1.55+s*gaze,.3,1.54,1.66,ink)
    curve(c,[[-9,-3.1],[-1,-8.8,8,-4.7,10,1.6]],ink,1.9)
  }else{
    const [w,h,cut,angle,glint,solid] = contours[surprised?'Wide':k]
    const top=Math.max(cut,sleepy?h*.72:0)-h
    const bottom=k==='Open'||k==='Arch'?h*.74:h
    c.rotate(angle)
    c.save()
    c.beginPath()
    c.rect(-w-2,top,2*w+4,bottom-top)
    c.clip()
    if(!solid)ellipse(c,0,0,w,h,paper)
    c.beginPath()
    c.ellipse(0,0,w,h,0,0,Math.PI*2)
    c.clip()
    const wideCat=k==='Wide'&&r.head==='Cat'
    const x=(solid?0:wideCat?-.6:-1.7)+s*gaze
    ellipse(c,x,0,solid?w+2:wideCat?w*.86:w*.71,h*.94,iris)
    ellipse(c,x,-.1,solid?w*.61:w*.34,h*.59,dark)
    if(wideCat)ellipse(c,x-2.4*s,-3.75,2.14,2.26,paper)
    if(glint===3)curve(c,[[x,-6],[x+1,-2],[x+5,-1],[x+1,0],[x,4],[x-1,0],[x-5,-1],[x-1,-2]],paper,0)
    else if(glint){const size=r.head==='Squirrel'?(r.small?1.08:1.74):2.35;ellipse(c,x-2*s,-h*.39,size,size,paper)}
    if(glint===2)ellipse(c,x+s*2,3,1.25,1.25,paper)
    c.restore()
    if(top>-h)curve(c,[[-w,top+.2],[0,top-1,w,top+.2]],dark,2)
    if(!solid&&k!=='Soft'&&top===-h){
      c.beginPath()
      c.ellipse(0,0,w,h,0,Math.PI*.94,Math.PI*2.08)
      c.lineWidth=1.6;c.strokeStyle=ink;c.stroke()
    }
    if(k==='Lash'||k==='Double')curve(c,[[w*.6,-h*.66],[w+2,-h*.67,w+3,-h]],dark,1.4)
  }
  c.restore()
}
export function drawMouth(c,kind,weight=1.88){
  if(kind==='Kitten'){
    curve(c,[[-6,0],[-3,4,0,0],[3,4,6,0]],dark,1.6)
  }else if(kind==='Surprised') ellipse(c,0,0,3.3,4.4,ink)
  else{
    const d={Original:7.75,Smile:8.87,Pout:-4.9,Flat:0}[kind]
    curve(c,[[-8,-d*.39],[0,d*.94,8,-d*.39]],ink,weight)
  }
}
export function drawNose(c,kind,human){
  const color=human?'#ef7244':'#914e43'
  if(kind==='Triangle')curve(c,[[-3.53,-2.28],[3.53,-2.28],[4.74,-2.28,4.12,-1.36],[.74,3.27],[0,4.15,-.74,3.27],[-4.12,-1.36],[-4.74,-2.28,-3.53,-2.28]],color,0)
  else if(kind==='Flat D'){
    const fill=c.createLinearGradient(0,-1.75,0,2.75)
    fill.addColorStop(0,human?'#f77c50':'#974c3c')
    fill.addColorStop(1,human?'#db5435':'#723b36')
    curve(c,[[-4.38,-1.75],[4.38,-1.75],[4.94,-1.75,4.91,-1.18],
      [4.67,1.33,2.82,2.62,0,2.62],[-2.82,2.62,-4.67,1.33,-4.91,-1.18],
      [-4.94,-1.75,-4.38,-1.75]],fill,0)
  }else if(kind==='Button'){
    const wash=c.createRadialGradient(1,-1,.2,.3,-.5,4.48)
    wash.addColorStop(0,human?'#ff945a':'#ad6354');wash.addColorStop(1,human?'#df5532':'#793e37')
    c.fillStyle=wash;c.beginPath();c.roundRect(-3.76,-3.28,7.52,6.56,2.6);c.fill()
  }else ellipse(c,0,0,4.6,2.7,color)
}
export function drawBrow(c,kind,color){
  if(kind==='None')return
  curve(c,[[-5.6,0],[0,kind==='Arched'?-4:kind==='Soft'?-3.75:-.4,6,-.4]],color,kind==='Soft'?1.47:1.65)
}
export function facePrint(c,r,state,gaze){
  const human=r.head==='Human'
  for(const s of [-1,1]){
    c.save()
    c.translate(50+s*(human?21.7:r.head==='Squirrel'?21.35:23.5)*r.eyes/100,human?49.5:48.5)
    if(r.head==='Cat')c.scale(1.075,1.18)
    if(r.head==='Squirrel')c.scale(r.eyeset==='Pip'?1.634:.94,r.eyeset==='Pip'?1.54:.97)
    if(r.expression==='Curious')c.rotate(-.07*s)
    drawEye(c,r,s,state,gaze+r.glance*.76)
    c.translate(0,state==='gasp'?-13.8:r.eyeset==='Round'?-11.41:-12)
    drawBrow(c,r.brow,human&&r.brow==='Soft'&&r.hair==='Midnight'?'#633d31':strands[r.hair])
    c.restore()

    if(r.detail==='Freckles')for(const [x,y] of [[29,60],[33,63],[36,59]])ellipse(c,50+s*x,y,1.2,1.2,'#995331')
    if(['Blush','Peach'].includes(r.detail))ellipse(c,50+s*32,61,6,3,r.detail==='Blush'?'#f18378aa':'#ffb05faa')
  }
  c.save();c.translate(50,human?55.82:57)
  if(!human)c.scale(.74,.78)
  if(r.markings==='Blue point'&&r.head==='Cat'&&r.mouth==='Kitten'&&state!=='gasp'){
    const blue='#172f60'
    c.translate(0,6.4)
    if(r.nose)ellipse(c,0,0,4.83,3.72,blue)
    curve(c,[[-24,4],[-20,13,-5,13,0,2],[5,13,20,13,24,4]],blue,4.24)
    c.restore()
    return
  }
  if(r.nose)drawNose(c,r.nose,human)
  if(!human)c.scale(r.head==='Cat'?(r.mouth==='Kitten'?2.85:2.18):1.49,r.head==='Cat'?1.97:1.46)
  c.translate(0,human?10.16:r.head==='Cat'?4.31:6.25)
  drawMouth(c,state==='gasp'?'Surprised':state==='joy'?'Smile':r.mouth,human?r.small?2.37:1.84:1.84)
  c.restore()
  if(frames[r.hat])drawFrames(c,r.hat,50,48-r.fit,89)
  if(r.hat==='Glasses'){
    c.save();c.translate(50,48-r.fit)
    for(const s of [-1,1]){
      c.beginPath();c.arc(s*22,0,13.25,0,Math.PI*2);c.lineWidth=2;c.strokeStyle='#43312b';c.stroke()
      curve(c,[[35*s,-2],[44*s,-4]],dark,1.8)
    }
    curve(c,[[-9,-2],[0,-5,9,-2]],dark,1.9)
    c.restore()
  }
}
