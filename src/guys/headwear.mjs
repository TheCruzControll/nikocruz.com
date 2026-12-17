import * as T from 'three'
import {Piece} from './village.mjs'

const {PI,sin,cos,sqrt}=Math
const ink=hex=>({rgb:new T.Color(hex)})
const cream=ink('#fff5d9')
const brass=ink('#f4b846')
const sides=[-1,1]

function trackCap(p,r,fine,ear) {
  const green=ink('#239480'), bill=ink('#166756'), binding=ink('#cbdf69')
  const hatless=r.style==='None'||r.head==='Squirrel'&&r.style==='Fringe'
  const root=(r.head==='Human'?2.008:r.head==='Cat'?1.938:1.98)+.011*r.fit
  const liftAt=z=>.022*r.fit*(z+.019)
  const high=hatless?.347:.416
  const width=hatless?(r.head==='Squirrel'?.565:.532):.594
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
  if(ear){
    const heightAt=(x,z)=>{
      const a=Math.atan2(x/width,(z+.019)/deep)
      const radius=Math.hypot(x/width,(z+.019)/deep)/(1-.01*Math.max(0,cos(6*a))**2)
      return root+liftAt(z)+high*sqrt(Math.max(0,1-radius**(2/.86)))
    }
    const points=earOpening(ear,heightAt)
    if(points.length>3)for(const side of sides){
      const edge=points.map(([x,y,z])=>[x*side,y-liftAt(z),z])
      p.line(edge.map(([x,y,z])=>[x,y+.006,z]),bill,.021,50)
    }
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
  for(let i=1;i<p.positions.length;i+=3)p.positions[i]+=liftAt(p.positions[i+1])
}

function earOpening({piece,base},heightAt){
  const rim=[]
  const vertices=piece.dye.map((_,i)=>new T.Vector3().fromArray(piece.positions,i*3).add(base))
  const offsets=vertices.map(v=>v.y-heightAt(v.x,v.z))
  for(let i=0;i<piece.indices.length;i+=3){
    for(let j=0;j<3;j++){
      const a=piece.indices[i+j],b=piece.indices[i+(j+1)%3]
      if(offsets[a]>0||offsets[b]<=0)continue
      rim.push(vertices[a].clone().lerp(vertices[b],offsets[a]/(offsets[a]-offsets[b])))
    }
  }
  if(rim.length<3)return []
  const center=new T.Box3().setFromPoints(rim).getCenter(new T.Vector3())
  const angle=v=>Math.atan2(v.z-center.z,v.x-center.x)
  rim.sort((a,b)=>angle(a)-angle(b))
  return [...rim,rim[0]].map(v=>{
    const a=angle(v)
    const x=v.x+.009*cos(a),z=v.z+.009*sin(a)
    return [x,heightAt(x,z)+.003,z]
  })
}

function headphones(p,r,fine,surface){
  const rubber=ink('#342c46'), pads=ink('#221e2d'), lilac=ink('#a996d1'), violet=ink('#705da3')
  const tall=r.style!=='None'&&!(r.head==='Squirrel'&&r.style==='Fringe')
  const width=tall?.626:.578
  const y=(r.head==='Cat'?1.654:1.69)+.022*r.fit
  const depth=r.head==='Human'?.018:.112
  // Seat the inside of the band on the hair or fur directly beneath it.
  // The Fit slider moves the cups without lifting the band off the head.
  const ray=new T.Raycaster(new T.Vector3(0,3,depth+.033),new T.Vector3(0,-1,0))
  const [hit]=ray.intersectObject(surface,false)
  const top=(hit?.point.y??surface.geometry.boundingBox.max.y)+.039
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

export function headwear(r,fine,ear,surface){
  const p=new Piece()
  if(r.hat==='Track cap')trackCap(p,r,fine,ear)
  if(r.hat==='Headphones')headphones(p,r,fine,surface)
  return p
}

// The pin sits on the outside of the selected style or hat. Cast in face
// coordinates so any head size and turn of the rig keep the petals attached.
export function flowerPin(r,surfaces){
  const center=new T.Vector3(0,1.753,0)
  const dir=new T.Vector3(-.682,(r.hat==='Track cap'?.59:.443)+.04*r.fit,.652).normalize()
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
