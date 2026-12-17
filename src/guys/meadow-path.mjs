import {groundAt,depthAt} from './ground.mjs'
import { ballRadius } from './positions.mjs'

const {abs,hypot,min,max,ceil} = Math
const mix=(a,b,t)=>a+(b-a)*t

// Walk in a straight line on the projected meadow. Convert each sample
// back to the local depth used for placements and obstacle checks.
export function meadowPath(a,d,people,blocked,u,depth,prop){
  const {w,h,scale}=d
  const ground=(u,z)=>groundAt(d,u,z)
  const dx=(u-a.u)*w,dy=ground(u,depth)-a.base.position.y
  const length=hypot(dx,dy)/a.size
  if(min(u,1-u)*w<max(.87*a.size,22/scale)||depth<.04||depth>.91||
     length>(prop?4.85:2.57)||length<.29)return
  const steps=max(3,ceil(length/.34))
  for(let i=1;i<=steps;i++){
    const t=i/steps,x=mix(a.u,u,t),y=a.base.position.y+t*dy,z=depthAt(d,x,y)
    if(y<.32*a.size||y+a.height>h||blocked(a,x,z,prop,i<steps))return
    for(const b of people.values()){
      if(b===a||b.play||b.obscured)continue
      // A narrow phone can fit a resident higher up the bank. Keep both
      // faces and the centers of the touch targets clear in that case.
      const clearance=(a.size+b.size)*(d.tall?.593:.678)
      const height=(a.height+b.height)*.49
      const near=(bx,by)=>abs(bx-x)*w<clearance && abs(by-y)<height
      if(near(b.u,b.base.position.y))return
      const other=b.response
      if(other?.to!=null&&near(other.to,ground(other.to,other.depth)))return
      if(other?.halfway&&near((other.from+other.to)/2,other.fromY+other.dy/2))return
    }
  }
  return {from:a.u,fromY:a.base.position.y,to:u,depth,dy,length,side:Math.sign(dx)||1}
}

// Stand beside a real flower, facing the blossom. Prefer fresh discoveries
// close to home. A stem hidden behind another resident is a poor destination.
export function flowerPath(a,d,people,blocked){
  const choices=[]
  const claimed=new Set()
  for(const b of people.values())if(b.response?.bloom)claimed.add(b.response.bloom)
  for(const bloom of d.blooms){
    if(claimed.has(bloom)||bloom===a.lastBloom||bloom.radius<.043*a.size)continue
    const foot=bloom.root.position
    const gap=hypot(bloom.x-a.base.position.x,foot.y-a.base.position.y)/a.size
    if(gap<1.32||gap>3.35)continue
    const side=Math.sign(bloom.x-a.base.position.x)||1
    const u=.5+(bloom.x-side*.717*a.size)/d.w
    const home=abs(u-a.seedU)*d.w/a.size
    if(home>3.4||(!d.tall&&a.seedU>.4&&u<.336))continue
    const depth=depthAt(d,u,foot.y)
    const path=meadowPath(a,d,people,blocked,u,depth)
    if(!path||path.length<.65)continue
    // A studying squirrel leans over the flower with the device raised.
    // Reserve room for that lean, including the tips of the glasses.
    const reach=a.rig.head==='Squirrel'?1.12:.87
    if([...people.values()].some(b=>b!==a&&abs(b.base.position.x-bloom.x)<b.size*reach&&
      bloom.y>b.base.position.y-.1*b.size&&bloom.y<b.base.position.y+b.height))continue
    const score=abs(path.length-1.71)+.4*home-6*bloom.radius/a.size
    choices.push({path,bloom,score})
  }
  return choices.sort((a,b)=>a.score-b.score)[0]
}

// Stop beside the object on its contour. For a ball, leave the free
// hand on the incoming side. Never choose the far side through the toy.
export function approach(a,d,people,blocked,prop,object,unit){
  const isBall=prop==='ball'
  const freeRight=isBall&&(a.rig.holdFlower||a.traits.prop==='Computer')
  const side=freeRight?1:Math.sign(object.x-a.base.position.x)||1
  for(const s of freeRight?[side]:[side,-side]){
    if((object.x-a.base.position.x)*s<-.62*a.size)continue
    const reach=isBall?a.strikeReach[s>0?1:0]:Math.max(.61*a.size+.44*unit,37/d.scale)
    if(reach<=0)continue
    const u=.5+(object.x-s*reach)/d.w
    const floor=object.y-(isBall?ballRadius*unit:0)
    for(const shift of (isBall?[0]:[0,-.084])){
      const depth=depthAt(d,u,floor+a.size*shift)
      const path=meadowPath(a,d,people,blocked,u,depth,object)
      if(path)return {...path,facing:s}
    }
  }
}
