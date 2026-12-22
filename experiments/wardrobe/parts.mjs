import {clamp,mix,mouth,rollAt} from './dynamics.mjs'
export const wool=[47,64,98],shade=[22,28,42],rim=[76,94,127],thread=[104,117,141],satin=[107,123,155],silver=[191,189,171],black=[24,23,27],cream=[225,222,204]
export const tint=(a,b,t)=>a.map((q,i)=>mix(q,b[i],t))
export const add=([x,y,z,u,v],a,b,c)=>[x+a,y+b,z+c,u,v]
export function grid(B,n,m,fn,col,bias=1,k=0){
  const rows=[]
  for(let j=0;j<=m;j++){
    const r=[]
    for(let i=0;i<=n;i++){
      const u=i/n,v=j/m,p=fn(u,v)
      p[3]??=u;p[4]??=v;r.push(p)
    }
    rows.push(r)
  }
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const p=rows[j][i],a=rows[j][Math.max(i-1,0)],b=rows[j][Math.min(n,i+1)]
    const c=rows[Math.max(j-1,0)][i],d=rows[Math.min(j+1,m)][i]
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=d[0]-c[0],v=d[1]-c[1],w=d[2]-c[2]
    const dx=y*w-z*v,dy=z*u-x*w,dz=x*v-y*u
    const q=1/(Math.sqrt(dx*dx+dy*dy+dz*dz)||1)
    p[5]=dx*q;p[6]=dy*q;p[7]=dz*q
  }
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const p=rows[j][i],u=i/n,v=j/m
    B.vertex(p,0,p,typeof col==='function'?col(u,v):col,
      typeof bias==='function'?bias(u,v):bias,typeof k==='function'?k(u,v):k,p[5],p[6],p[7])
  }
  for(let j=1;j<=m;j++)for(let i=1;i<=n;i++){
    const a=rows[j-1][i-1],b=rows[j-1][i],c=rows[j][i],d=rows[j][i-1]
    B.emit(a);B.emit(b);B.emit(c);B.emit(a);B.emit(c);B.emit(d)
  }
}
export function disc(B,p,r,c=silver,h=1.5){
  const at=(i,f,z)=>add(p,r*f*Math.cos(i*Math.PI/6),r*f*Math.sin(i*Math.PI/6),z)
  for(let i=0;i<12;i++){
    B.quad(at(i,1,0),at(i+1,1,0),at(i+1,.8,h),at(i,.8,h),c,.82,2)
    B.tri(at(i,.8,h),at(i+1,.8,h),add(p,0,0,h+.5),c,1,2)
  }
}
export function stud(B,p,r,opened,side=1){
  if(side<0){
    const flip=a=>[a[0],a[1],p[2]*2-a[2]]
    const batch=B
    B={quad:(a,b,c,d,...args)=>batch.quad(flip(a),flip(b),flip(c),flip(d),...args),
      tri:(a,b,c,...args)=>batch.tri(flip(a),flip(b),flip(c),...args)}
  }
  disc(B,p,r*1.24,shade,1)
  disc(B,add(p,0,0,1),r,opened?silver:[69,65,58],2)
  disc(B,add(p,0,0,3.15),r*.71,opened?black:[46,43,41],1)
  if(!opened)disc(B,add(p,-r*.27,-r*.32,4.4),r*.12,[180,163,131],.25)
}
export function slider(B,p,r){
  const q=(x,y,z)=>add(p,x*r,y*r,z*r)
  // Side walls and hinge on the pull, including its narrow visible profile.
  for(const side of [-1,1]){
    B.quad(q(side*.84,-.7,-1.24),q(side*.84,-.7,0),q(side*.66,.94,0),q(side*.66,.94,-1.24),silver,.6,2)
    B.quad(q(side*.6,.07,.5),q(side*.73,2.46,1),q(side*.73,2.46,.72),q(side*.6,.07,.15),silver,.9,2)
  }
  B.quad(q(-.84,-.7,-1.2),q(.84,-.7,-1.2),q(.84,-.7,0),q(-.84,-.7,0),silver,1.26,2)
  B.quad(q(-.84,-.7,0),q(.84,-.7,0),q(.66,.94,0),q(-.66,.94,0),black)
  B.quad(q(-.72,-.81,.2),q(.72,-.81,.2),q(.48,.74,.2),q(-.48,.74,.2),silver,1,2)
  for(const s of [-1,1]){
    B.quad(q(s*.35,.06,.5),q(s*.6,.06,.5),q(s*.73,2.46,1),q(s*.39,2.46,1),silver,s===1?.8:1.17,2)
  }
  for(const y of [.12,2.23])B.quad(q(-.72,y,.7),q(.72,y,.7),q(.72,y+.44,1.18),q(-.72,y+.44,1.18),silver,1.18,2)
  disc(B,q(0,-.14,1),r*.31,cream)
}
export function chain(B,edge,s,r){
  grid(B,1,65,(u,v)=>add(edge(v),s*.15*r,0,(u*1.82-.9)*r),shade,.78,2)
  for(const [a,b,z,c] of [[0,1.9,.45,shade],[1.7,2,.65,rim],[.05,.53,.9,[105,107,109]]]){
    grid(B,1,72,(u,v)=>add(edge(v),s*mix(a,b,u)*r,0,z*r),c)
  }
  const count=r<3?142:60
  for(let i=0;i<count-1;i++){
    const t=(i+(s===1?.5:0))/count
    const a=edge(t),b=edge(t+.46/count)
    B.quad(add(a,-s*.15*r,0,r),add(a,s*.47*r,0,r),add(b,s*.47*r,0,r),add(b,-s*.15*r,0,r),silver,(i%4===1?.62:.97)*(r<3&&t>.15?.49:1),2)
  }
}
export function swatch(B,s,m){
  const {zip,study,snap,roll}=s,hits={},isZip=study==='Zip',flip=study==='Turn'
  const base=(x,y)=>{
    const u=x/324+.5,v=y/338+.5,a=flip?rollAt(v,roll):0
    const fold=Math.sin(a*Math.PI)
    const z=m.height(s,u,v)+4*Math.sin(x/46+y/85)+fold*30
    return [x*(1-fold*.065),y-fold*11,z,u,v]
  }
  if(isZip){
    for(const side of [-1,1]){
      const panel=(u,v)=>{
        const d=v+zip-1,bend=Math.exp(-36*d*d-4*u)
        const gap=mouth(v,zip)*108
        const p=base(side*(1.6+159*u+gap*(1-u)),338*v-169)
        if(s.method!=='Springs')p[2]+=bend*13*Math.cos(u*14+5*d)+gap*.17*(1-u)
        return p
      }
      grid(B,12,36,panel,wool,(u,v)=>.93+.09*Math.sin(u*6+2*v))
      chain(B,v=>panel(0,v),side,6)
    }
    hits.zip=[0,169-338*zip,Math.max(0,m.height(s,.5,1-zip))+(s.method==='Springs'?12:25)]
    slider(B,hits.zip,13)
  }else{
    const col=(u,v)=>flip?tint(wool,satin,rollAt(v,roll)):s.fabric==='Satin'?satin:s.fabric==='Canvas'?[158,130,96]:wool
    grid(B,20,36,(u,v)=>base(324*u-162,338*v-169),col,(u,v)=>.95+.08*Math.sin(v*4+u*5),s.fabric==='Satin'?1:0)
    for(const x of [-154,154])grid(B,1,36,(u,v)=>add(base(x+2*u,338*v-169),0,0,1),rim)
    for(let i=0;i<24;i++)grid(B,1,1,(u,v)=>add(base(-151+13*i+6*u,158+v),0,0,1.4),thread)
    if(study==='Snap'){
      stud(B,add(base(18,0),0,0,3),16,true)
      const tab=(u,v)=>{
        const angle=clamp(snap)*1.95*u
        return add(base(-160+219*u*Math.cos(angle*.58),v*124-62),0,0,12+u*96*Math.sin(angle)+8*Math.sin(3*u))
      }
      grid(B,15,6,tab,wool,1.2)
      for(const y of [.06,.94])grid(B,14,1,(u,v)=>add(tab(u,y+.012*v),0,0,1.5),rim)
      hits.snap=add(tab(.813,.5),0,0,2)
      stud(B,hits.snap,17,false)
    }else if(flip){
      const y=15
      if(rollAt(.56,roll)>.5)grid(B,10,2,(u,v)=>add(base(-95+190*u,y+v*14),0,0,3),shade)
      if(rollAt(.24,roll)>.5)grid(B,6,3,(u,v)=>add(base(-42+84*u,-105+v*44),0,0,3),cream)
    }
  }
  return hits
}
