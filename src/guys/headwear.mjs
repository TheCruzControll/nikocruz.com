import * as T from 'three'
import {Piece} from './village.mjs'

const {PI,sin,cos,sqrt}=Math
const ink=hex=>({rgb:new T.Color(hex)})
const cream=ink('#fff5d9')
const brass=ink('#f4b846')
const sides=[-1,1]

function trackCap(p,r,fine) {
  const green=ink('#239480'), bill=ink('#166756'), binding=ink('#cbdf69')
  const hatless=r.style==='None'||r.head==='Squirrel'&&r.style==='Fringe'
  const root=(r.head==='Human'?2.008:r.head==='Cat'?1.943:1.98)+.008*r.fit
  const high=hatless?.347:.416
  const width=hatless?.532:.594
  const deep=hatless?.482:.552
  const rows=fine?17:10
  const sections=fine?48:28
  function seam(a,t){
    const radius=cos(t*PI*.5)**.86
    return [width*radius*sin(a),root+high*sin(t*PI*.5),deep*radius*cos(a)-.019]
  }
  p.rings(sections,rows,(a,t)=>{
    const h=t*.998
    const panels=Math.cos(6*a)
    const [x,y,z]=seam(a,h)
    const size=1-.01*Math.pow(Math.max(0,panels),2)
    p.add(new T.Vector3(x*size,y,(z+.019)*size-.019),green,.86+.125*t-.05*panels)
  })
  // The sweatband turns in under the crown. Ears remain visible above it.
  p.loft([[root-.015,width*.67,deep*.67,0,-.019,.6],
    [root-.017,width*.989,deep*.99,0,-.019],[root-.01,width,deep,0,-.019],
    [root+.019,width*1.001,deep*1.001,0,-.019],[root+.026,width*.984,deep*.984,0,-.019]],binding,1,sections)
  p.ball([0,root+high,-.019],[.049,.029,.049],bill,12,6)
  if(fine)for(let i=0;i<6;i++){
    p.line(Array.from({length:12},(_,j)=>seam(i*PI/3,j/11)),bill,.0035,15)
  }
  // A curved visor. The underside meets the forehead along the full arc.
  const at=(u,d)=>{
    const x=.448*u
    const edge=deep*sqrt(1-(x/width)**2)-.019
    const run=Math.max(.001,1-u*u)
    return new T.Vector3(x,root+.003-.007*u*u-.044*d*run,
      edge-.036+.249*d*sqrt(run))
  }
  p.rings(fine?20:12,fine?36:24,(a,t)=>{
    const u=sin((t-.5)*PI)
    const pos=at(u,.478+.528*sin(a))
    pos.y+=cos(a)*.019*sqrt(Math.max(.001,1-u*u))
    p.add(pos,bill,.89+.17*cos(a))
  })
  const stitch=Array.from({length:25},(_,i)=>at((i-12)/13,.963).add(new T.Vector3(0,.008,0)).toArray())
  p.line(stitch,binding,.0046,28)
  // A small embroidered four-point sparkle.
  const origin=seam(-.277,.276)
  const patch=new Piece()
  for(let spoke=0;spoke<2;spoke++)patch.loft([[-.065,.001,.001],[0,.017,.006],[.065,.001,.001]],cream)
  for(let j=0;j<patch.positions.length;j+=3){
    const v=new T.Vector3().fromArray(patch.positions,j)
    if(j>=patch.positions.length/2)v.set(-v.y*.746,v.x,v.z)
    v.applyAxisAngle(new T.Vector3(1,0,0),-.51).applyAxisAngle(new T.Vector3(0,1,0),-.277)
    v.add(new T.Vector3(...origin)).add(new T.Vector3(0,.002,.003))
    v.toArray(patch.positions,j)
  }
  const start=p.dye.length
  p.positions.push(...patch.positions)
  p.colors.push(...patch.colors)
  p.dye.push(...patch.dye)
  for(const idx of patch.indices)p.indices.push(start+idx)
}

function headphones(p,r,fine){
  const rubber=ink('#342c46'), pads=ink('#221e2d'), lilac=ink('#a996d1'), violet=ink('#705da3')
  const tall=r.style!=='None'&&!(r.head==='Squirrel'&&r.style==='Fringe')
  const width=tall?.626:.578
  const y=(r.head==='Cat'?1.654:1.69)+.01*r.fit
  const top=tall?2.397:r.head==='Cat'?2.246:2.321
  const depth=r.head==='Human'?.018:.112
  function arc(gap){
    return Array.from({length:21},(_,j)=>{
      const a=(j/20-.5)*PI
      return [(width+gap)*sin(a),y+(top+gap-y)*cos(a),depth+.033*cos(a)]
    })
  }
  p.sweep(arc(0).map(v=>[...v,.042,.058]),rubber,10,32)
  p.sweep(arc(.038).map(v=>[...v,.012,.052]),lilac,10,32)
  for(const s of sides){
    const pad=(dx,x,length,d,colour)=>p.ball([s*(width+dx),y,depth],[x,length,d],colour,fine?24:14,16)
    pad(-.051,.097,.18,.15,pads)
    pad(.011,.092,.184,.156,violet)
    pad(.065,.052,.148,.124,lilac)
    pad(.08,.046,.124,.105,violet)
    for(const tilt of [0,PI/2]){
      const start=p.positions.length
      p.ball([(width+.125)*s,y,depth],[.008,.062,.012],brass,10,6)
      if(tilt)for(let k=start;k<p.positions.length;k+=3){
        const z=p.positions[k+2]-depth
        p.positions[k+2]=depth+(p.positions[k+1]-y)*.81
        p.positions[k+1]=y-z
      }
    }
  }
}

export function headwear(r,fine){
  const p=new Piece()
  if(r.hat==='Track cap')trackCap(p,r,fine)
  if(r.hat==='Headphones')headphones(p,r,fine)
  return p
}

// The pin sits on the outside of the selected style or hat. Cast in face
// coordinates so any head size and turn of the rig keep the petals attached.
export function flowerPin(r,surfaces){
  const center=new T.Vector3(0,1.753,0)
  const dir=new T.Vector3(-.682,(r.hat==='Track cap'?.59:.443)+.019*r.fit,.652).normalize()
  const ray=new T.Raycaster(center.clone().addScaledVector(dir,1.22),dir.clone().negate())
  const forms=surfaces.map(({geometry,material})=>new T.Mesh(geometry,material))
  const [hit]=ray.intersectObjects(forms,false)
  const anchor=hit?.point??center.clone().addScaledVector(dir,.48)
  const p=new Piece()
  p.ball([0,0,-.012],[.039,.039,.039],brass)
  for(let i=0;i<6;i++){
    const a=i*PI/3
    p.ball([-.067*sin(a),.067*cos(a),.016],[.038,.058,.031],cream,12,8,a)
  }
  p.ball([0,0,.042],[.045,.045,.027],brass)
  const rotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),dir)
  const v=new T.Vector3()
  for(let i=0;i<p.positions.length;i+=3){
    v.fromArray(p.positions,i).applyQuaternion(rotation).add(anchor).toArray(p.positions,i)
  }
  return {piece:p,anchor}
}
