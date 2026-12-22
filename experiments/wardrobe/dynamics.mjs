// World units are design coordinates, never garment measurements.
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b))
export function ease(x){ x=clamp(x); return x*x*(3-2*x) }
export const mix=(a,b,t)=>a+(b-a)*t
export const fabrics={
  Wool:  {mass:1.2,bend:360,damping:12,drag:0.17,stretch:185},
  Satin: {mass:.62,bend:96,damping:7,drag:.06,stretch:74},
  Canvas:{mass:1.6,bend:820,damping:21,drag:.31,stretch:420}
}
const nx=21,ny=23, count=nx*ny, dt=1/120
export function initial(){
  return {study:'Zip',method:'Hybrid',fabric:'Wool',zip:.57,open:false,second:false,inside:false,
    grab:null,yaw:0,pitch:-.08,zoom:1,snap:0,other:0,roll:0}
}
// A height field over a supported panel. x/y stay material coordinates.
// Each node has local inertia, a restoring force and four bending springs.
// Unilateral contact at z=-6 approximates the support, not self-collision.
export class Motion{
  constructor(){
    this.z=new Float32Array(count)
    this.v=new Float32Array(count)
    this.tmp=new Float32Array(count)
    this.reset(initial())
  }
  reset(s){
    this.z.fill(0); this.v.fill(0)
    this.last=s.zip; this.remainder=0; this.vSnap=this.vRoll=this.vOther=0
    s.snap=Number(s.open);s.other=Number(s.second); s.roll=Number(s.inside)
    this.age=0;this.anchor=null;this.delta=[0,0,0];this.velocity=[0,0,0]
  }
  step(s,seconds,reduced=false){
    this.reduced=reduced
    const f=fabrics[s.fabric], authored=s.method==='Authored'
    this.remainder+=Math.min(.065,seconds)
    while(this.remainder>=dt){
      this.remainder-=dt
      for(const [k,key,rate] of [['snap','open',5.4],['other','second',5.4],['roll','inside',1.55]]){
        const target=Number(s[key]), diff=target-s[k], v=k==='snap'?'vSnap':k==='other'?'vOther':'vRoll'
        const before=s[k]
        if(reduced) s[k]=target
        else if(s.method!=='Springs')
          s[k]+=clamp(diff,-dt*rate,dt*rate)
        else {
          const w=rate*6
          this[v]+=(diff*w*w-this[v]*w*1.55)*dt
          s[k]+=this[v]*dt
          if(Math.abs(diff)<.0004&&Math.abs(this[v])<.006){s[k]=target;this[v]=0}
        }
        if(s.method==='Hybrid') this[v]=(s[k]-before)/dt
      }
      if(s.grab?.point)this.anchor=s.grab.point
      let gripEnergy=0
      if(this.anchor)for(let j=0;j<3;j++){
        const end=s.grab?.vector?.[j]??0
        const stiffness=s.grab?47:16
        this.velocity[j]+=dt*((end-this.delta[j])*stiffness**2/f.mass-this.velocity[j]*stiffness*(s.grab?1.84:1.21))
        this.delta[j]=reduced||authored?end:this.delta[j]+this.velocity[j]*dt
        if(reduced||authored)this.velocity[j]=0
        gripEnergy=Math.max(gripEnergy,Math.abs(this.delta[j]),Math.abs(this.velocity[j]))
      }
      if(!s.grab&&gripEnergy<.03)this.anchor=null
      if(authored||reduced){this.last=s.zip;continue}
      const dz=clamp((s.zip-this.last)*50,-3,3)
      this.last=s.zip
      let energy=0
      for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){
        const p=j*nx+i,x=i/(nx-1),y=j/(ny-1),h=this.z[p]
        const lap=this.z[p-1]+this.z[p+1]+this.z[p-nx]+this.z[p+nx]-4*h
        let force=f.bend*lap-f.stretch*h
        if(s.grab&&!s.grab.point){
          const dx=x-s.grab.u,dy=y-s.grab.v
          const stiff=s.method==='Hybrid'?3750:1550
          force+=Math.exp(-(s.method==='Hybrid'?78:130)*(dx*dx+dy*dy))*((s.grab.lift-h)*stiff-1.36*Math.sqrt(stiff*f.mass)*this.v[p])
        }
        if(dz) force+=dz*6200*Math.exp(-120*((x-.5)**2+(y+s.zip-1)**2))
        if(s.study==='Jacket'){
          if(this.vSnap)force+=this.vSnap*460*Math.exp(-170*((x-.86)**2+(y-.88)**2))
          if(this.vOther)force+=this.vOther*460*Math.exp(-170*((x-.14)**2+(y-.88)**2))
        }else if(this.vSnap)force+=this.vSnap*590*Math.exp(-70*((x-.55)**2+(y-.52)**2))
        if(this.vRoll) force+=this.vRoll*420*Math.exp(-150*(y+s.roll-1)**2)
        let vel=this.v[p]+dt*(force/f.mass-f.damping*this.v[p])
        let next=h+vel*dt
        if(next< -6){next=-6;vel=Math.abs(vel)*.16*(1-f.drag)}
        this.tmp[p]=next; this.v[p]=vel
        energy=Math.max(energy,Math.abs(vel),Math.abs(next))
      }
      ;[this.z,this.tmp]=[this.tmp,this.z]
      this.age=Math.max(gripEnergy,energy)
    }
    return s.snap!==Number(s.open)||s.other!==Number(s.second)||s.roll!==Number(s.inside)||(!authored&&!reduced&&this.age>.04)
  }
  // Compact deformation in 3D, limited to one surface thickness.
  deform(p){
    if(!this.anchor)return p
    const x=p[0]-this.anchor[0],y=p[1]-this.anchor[1],z=p[2]-this.anchor[2]
    const d=(x*x+y*y+z*z)/4225
    if(d>=1)return p
    const weight=(1-d)**3
    for(let j=0;j<3;j++)p[j]+=weight*this.delta[j]
    return p
  }
  height(s,u,v){
    let h=0
    if(!this.reduced&&s.method!=='Authored'){
      const x=clamp(u)*(nx-1),y=clamp(v)*(ny-1),i=Math.min(nx-2,x|0),j=Math.min(ny-2,y|0)
      const p=j*nx+i,z=this.z
      h=mix(mix(z[p],z[p+1],x-i),mix(z[p+nx],z[p+nx+1],x-i),y-j)
    }
    if((this.reduced||s.method==='Authored')&&s.grab&&!s.grab.point){
      const d=(u-s.grab.u)**2+(v-s.grab.v)**2
      h+=s.grab.lift*Math.exp(-d*36)
    }
    return Math.max(-6,h)
  }
}
export function mouth(t,zip){return Math.pow(clamp(1-zip-t),1.32)}
// A moving fold across the panel. The surface and its decoration share one edge.
export function rollAt(t,r){return ease((r*1.32+t-1)/.32)}
