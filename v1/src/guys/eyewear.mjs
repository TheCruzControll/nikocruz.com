import {heartRatio, starRatio} from './eyewear-fit.mjs'

function frame(color, ratio, shape) {
  const xs=shape.map(([x])=>x), ys=shape.map(([,y])=>y)
  const nose=Math.min(...xs), temple=Math.max(...xs), bottom=Math.min(...ys)
  const width=temple-nose, height=Math.max(...ys)-bottom
  const rim=shape.map(([x,y])=>[.075+(x-nose)*.34/width, ((y-bottom)/height-.5)*.83*ratio])
  rim.push(rim[0])
  const bridge=rim[xs.indexOf(nose)], hinge=rim[xs.indexOf(temple)]
  return {color,rim,bridge,hinge}
}
const heart=Array.from({length:40},(_,i)=>{
  const a=i*Math.PI/20
  return [16*Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**(Math.cos(a)<0?1.52:2.35),
    13*Math.cos(a)-4.35*Math.cos(2*a)-1.35*Math.cos(3*a)-.78*Math.cos(4*a)]
})
const star=Array.from({length:10},(_,i)=>{
  const a=i*Math.PI/5, r=i%2?.62:1
  return [r*Math.sin(a), r*Math.cos(a)]
})
export const frames={
  'Heart frames':frame('#c63858',heartRatio,heart),
  'Star frames':frame('#dd871a',starRatio,star),
}

export function drawFrames(ctx,style,x,y,scale){
  const {color,rim,bridge}=frames[style]
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(scale,-scale)
  ctx.lineJoin=ctx.lineCap='round'
  ctx.lineWidth=.04
  ctx.strokeStyle=color
  ctx.beginPath()
  for(const side of [-1,1]){
    ctx.moveTo(side*rim[0][0],rim[0][1])
    for(const [a,b] of rim.slice(1))ctx.lineTo(side*a,b)
    ctx.closePath()
  }
  ctx.moveTo(-bridge[0],bridge[1])
  ctx.quadraticCurveTo(0,bridge[1]+.056,...bridge)
  ctx.stroke()
  ctx.restore()
}
