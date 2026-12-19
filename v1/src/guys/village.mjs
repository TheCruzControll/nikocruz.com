import * as T from 'three'

// All coordinates are in the Studio rig's standing frame, with +Z facing
// the camera. Each joint gets one indexed mesh, including its stitching.
const { sin, cos, abs, PI, pow } = Math
const tau = PI * 2
const signed = (n, p) => Math.sign(n) * pow(abs(n), p)
const sides = [-1, 1]
const smooth = (n) => n * n * (3 - 2 * n)
const v = (x, y, z) => new T.Vector3(x, y, z)
const color = (hex, dye, strength = 1) => ({ rgb: new T.Color(hex), dye, strength })
const skin = color('#ffb36c', 'skin')
const hair = color('#2a2426', 'hair')
const chestnut = color('#2c2629', 'hair', 1.1)
const ink = color('#28252b')
const denim = color('#283651', 'cloth')
const fold = color('#1b243f', 'cloth', .66)
const weave = color('#334569', 'cloth', 1.19)
const jeans = color('#446289', 'cloth', 1.35)
const thread = color('#c19054')
const brass = color('#e3c28e')
const leather = color('#905530')
const welt = color('#b27b42')
const sole = color('#e0a45e')
const cream = color('#91a5c3')
const red = color('#da6251')
const tee = color('#fff4e3')

export class Piece {
  positions = []
  indices = []
  colors = []
  dye = []
  add(p, ink, ao = 1) {
    const {r,g,b}=ink.rgb
    this.positions.push(p.x,p.y,p.z)
    this.colors.push(r*ao,g*ao,b*ao)
    this.dye.push(ink.dye ? (ink.dye === 'skin' ? -1 : 1)*ink.strength*ao : 0)
  }
  // Rings wind around the vertical axis from the front to camera right.
  rings(n,count,fn,flip=false) {
    const start=this.dye.length
    // A single swept surface has a rectangular domain even when its
    // centerline bends. Remember its columns for the editable UV map.
    this.columns = start === 0 ? n : undefined
    for(let j=0;j<=count;j++){
      for(let i=0;i<n;i++){
        fn(i*tau/n,j/count,j)
        if(j){
          const a=start+(j-1)*n+i,b=start+(j-1)*n+(i+1)%n
          if(flip)this.indices.push(a,a+n,b,b,a+n,b+n)
          else this.indices.push(a,b,a+n,b,b+n,a+n)
        }
      }
    }
  }
  // Sitting exposes both ends of a leg. Close the first or last ring with
  // a fan facing away from the shell, without leaving an open pinhole.
  cap(end,count,center,ink,shade=1) {
    const pivot=this.dye.length
    const bottom=end==='bottom'
    const start=bottom?0:pivot-count
    this.add(v(...center),ink,shade)
    for(let i=0;i<count;i++){
      const a=start+i,b=start+(i+1)%count
      if(bottom)this.indices.push(pivot,b,a)
      else this.indices.push(pivot,a,b)
    }
    this.columns=undefined
  }
  ball(center,radii,ink,n=14,rows=10,tilt=0) {
    const [x,y,z]=center,[rx,ry,rz]=radii
    this.rings(n,rows,(a,t)=>{
      const b=PI*(t-.5),l=Math.max(.001,cos(b)),dx=rx*sin(a)*l,dy=ry*sin(b)
      this.add(v(x+dx*cos(tilt)-dy*sin(tilt),y+dy*cos(tilt)+dx*sin(tilt),z+rz*cos(a)*l),ink,.91+.09*t)
    })
  }
  // Each ring specifies y, x/z radii, x/z center, and optional undercut shade.
  loft(rows,ink,power=1,n=20) {
    this.rings(n,rows.length-1,(a,t,j)=>{
      const [y,w,d,x=0,z=0,shade=1]=rows[j]
      this.add(v(x+w*signed(sin(a),power),y,z+d*signed(cos(a),power)),ink,shade)
    })
  }
  // Swept ellipses give the hair a broad face and tips that curl away
  // from the head. Project the reference normal to avoid twist at a bend.
  sweep(points,ink,n=10,steps=12,normal=[0,0,1]){
    const path = new T.CatmullRomCurve3(points.map(p=>v(...p)))
    const ref = v(...normal)
    let center,right,front,w,d
    this.rings(n,steps,(a,t)=>{
      if(a===0){
        const u=t*(points.length-1), i=Math.min(points.length-2,Math.floor(u))
        const p=points[i],q=points[i+1]
        w=T.MathUtils.lerp(p[3],q[3],u-i)
        d=T.MathUtils.lerp(p[4]??p[3],q[4]??q[3],u-i)
        const tangent=path.getTangent(t)
        center=path.getPoint(t)
        right=v().crossVectors(tangent,ref)
        if(right.lengthSq()<.00001)right.crossVectors(tangent,v(0,1,0))
        right.normalize()
        front=v().crossVectors(right,tangent).normalize()
      }
      this.add(center.clone().addScaledVector(right,w*sin(a)).addScaledVector(front,d*cos(a)),ink,.91+.09*cos(a))
    })
  }
  line(points,ink,size=.004,steps=10) {
    this.sweep(points.map(p=>[...p,size]),ink,5,steps)
  }
  finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.setIndex(this.indices)
    if (this.columns && this.dye.length % this.columns === 0) g.userData.columns = this.columns
    g.computeVertexNormals()
    g.computeBoundingBox()
    return {g, dye:new Float32Array(this.dye)}
  }
}

const cy=1.67, ry=.513
function widthAt(y){
  const h=(y-cy)/ry
  return Math.max(.001,1-pow(abs(h),2.48))**(1/2.48)
}
const faceWidth=y=>.564*(1-.073*(y-cy)/ry)
function cheek(x,y){
  const r=widthAt(y)
  return .515*r*pow(Math.max(.001,1-pow(abs(x)/(r*faceWidth(y)),2.18)),1/2.18)
}
function face(){
  const p=new Piece()
  p.rings(64,40,(a,t)=>{
    const y=cy+ry*sin(PI*(t-.5)),r=widthAt(y)
    const x=faceWidth(y)*r*signed(sin(a),2/2.18),z=.515*r*signed(cos(a),2/2.18)
    const blush=Math.exp(-(((abs(x)-.386)/.104)**2+((y-1.483)/.067)**2))*Math.max(0,cos(a))
    const shade=1-.15*Math.max(0,(y-1.81)/.38)-.06*Math.max(0,(1.4-y)/.25)
    p.add(v(x,y,z),skin,shade)
    const i=p.colors.length
    p.colors[i-3]*=1+.22*blush
    p.colors[i-2]*=1-.28*blush
    p.colors[i-1]*=1-.2*blush
  })
  for(const s of sides){
    p.ball([s*.545,1.525,-.015],[.136,.143,.092],skin,20,14,s*-.1)
    const brow=[[-.101,-.011,.015],[-.093,-.009,.021],[-.012,.002,.026],[.059,.009,.027],[.078,.004,.023],[.114,-.009,.002]]
    p.sweep(brow.map(([dx,dy,w])=>{const x=s*(.238+dx),y=1.831+dy;return [x,y,cheek(x,y)+.008,w,.012]}),hair,8,14)
  }
  // A small rounded wedge, with an upturned point and a warm lower plane.
  p.loft([[1.506,.003,.003,0,.536],[1.51,.042,.032,0,.535,.77],[1.522,.053,.04,0,.535],
    [1.543,.044,.043,0,.536],[1.607,.01,.013,0,.519],[1.61,.002,.002,0,.517]],color('#fa692b','skin',.8),.69,16)
  return p.finish()
}
function eye(s,smile=false,sleep=false){
  const p=new Piece(),x=s*.236,y=1.627
  if(smile){
    const arc=Array.from({length:11},(_,i)=>{
      const a=(i/10-.5)*2,u=x+.086*a,b=y+(sleep?-.024+.037*a*a:.034-.086*a*a)
      return [u,b,cheek(u,b)+.014,.017]
    })
    p.sweep(arc,ink,8,16)
    for(const end of [arc[0],arc[10]])p.ball(end,[.017,.017,.017],ink,8,5)
  }else{
    const oval=(cx,cy,rx,ry,d,fill)=>{
      p.rings(32,6,(a,t)=>{
        const r=1-t*.9999,X=cx+rx*r*sin(a),Y=cy+ry*r*cos(a)
        p.add(v(X,Y,cheek(X,Y)+d+.009*t),fill,1)
      },true)
    }
    oval(x,y,.077,.129,.008,tee)
    oval(x+.008,y,.07,.129,.013,ink)
    oval(x+.012,y+.036,.018,.035,.027,tee)
  }
  return p.finish()
}
function specks(){
  const p=new Piece()
  for(const d of sides)for(const [x,y] of [[.321,1.495],[.364,1.458],[.406,1.499]]){
    p.ball([x*d,y,cheek(x,y)+.006],[.014,.014,.013],color('#9c5635'),8,6)
  }
  return p.finish()
}
function smile(){
  const p=new Piece()
  const points=Array.from({length:15},(_,i)=>{
    const t=i/7-1,x=t*.106,y=1.384+.023*t*t+.004*t
    return [x,y,cheek(x,y)+.008,.012]
  })
  p.sweep(points,ink,8,20)
  for(const end of [points[0],points.at(-1)])p.ball(end,[.012,.012,.012],ink,8,6)
  return p.finish()
}
// Keep the cut as a single shell. Each section combs from its point to the
// next, with a crease along the short edge and a subtle raised center.
function haircut(crop=false){
  const p=new Piece()
  const sections=[
    [-PI,1.13],[-2.83,1.18],[-2.52,1.102],[-2.24,1.158],[-1.95,1.258],[-1.74,1.349],
    [-1.51,1.677],[-1.24,1.679],[-1.128,1.518],[-.941,1.814],
    [-.798,1.807],[-.446,1.895],[-.074,1.89],[.381,1.904],[.749,1.812],
    [.955,1.78],[1.119,1.501],[1.375,1.702],[1.547,1.69],[1.83,1.297],
    [2.102,1.19],[2.39,1.115],[2.639,1.166],[2.883,1.099],[PI,1.13],
  ]
  const curve=(n,t)=>n+(1-n)*t
  const segments=7
  p.rings((sections.length-1)*segments,19,(a,t,j)=>{
    const u=a/tau*(sections.length-1)
    const i=Math.floor(u+.00001),f=Math.max(0,u-i)
    const [from,y0]=sections[i],[to,y1]=sections[i+1]
    const front=Math.abs(from)<1.12
    const wave=front ? .17 : Math.abs(from)>1.8?.103:.057
    const ruffle=crop ? 0 : wave*Math.min(1,f*1.32,(1-f)*4.1)
    const y=crop ? 1.481+.472*smooth(Math.max(0,cos(from+(to-from)*f))) :
      y0*(1-f)+y1*f+ruffle
    const h=1.681,b=.639
    const k=Math.asin((y-h)/b)
    const q=k+(PI/2-k)*Math.max(0,(j-2)/17)
    const radius=Math.max(.001,cos(q))**.86
    const twist=(front?.24:-.079)*sin(t*PI)
    const theta=from+f*(to-from)+twist
    const point=Math.max(0,1-j*.122)
    const ridge=(crop?0:.031*sin(f*PI))*point
    const nape=smooth(Math.max(0,-cos(theta)))*((1-t)**4)*.267
    const width=radius*(.606+ridge)+nape
    const x=sin(theta)*width
    const z=cos(theta)*(radius*(.59+ridge)+nape)-.016
    const rim=j===0?.001:j===1?.79:1
    p.add(v(x*rim,h+b*sin(q)+(j===0?.16:j===1?.029:0),z*rim),hair,curve(.78,t))
  })
  if (!crop){
    // A handful of flattened tips break the silhouette at the crown and ears.
    const tips=[
      [[.163,2.245,-.016,.021],[.057,2.28,.016,.133,.064],[-.114,2.307,.033,.11,.053],[-.278,2.323,.04,.003]],
      [[.258,2.14,-.101,.032],[.197,2.258,-.067,.108,.074],[.121,2.335,-.037,.059,.038],[.017,2.383,-.019,.002]],
      [[-.018,2.273,.015,.016],[-.144,2.25,.118,.109,.077],[-.244,2.232,.203,.087,.062],[-.323,2.195,.336,.003]],
      [[.291,2.137,.199,.016],[.224,2.21,.244,.099,.066],[.155,2.212,.285,.084,.06],[.039,2.166,.393,.003]],
    ]
    for(const points of tips)p.sweep(points,chestnut,11,14,[0,1,.36])
    for(const s of sides){
      for(let j=0;j<3;j++){
        const h=2.181-j*.133,z=.089-j*.13
        p.sweep([[s*(.24+j*.075),h,z,.034],[s*(.365+j*.074),h-.038,z,.124,.064],
          [s*(.466+j*.066),h-.111,z-.02,.097,.063],
          [s*(.584+j*.043),h-.171-j*.038,z-.061,.003]],hair,11,14,[s,1,.21])
      }
    }
  }
  return p.finish()
}

export function jacket(){
  const p=new Piece()
  p.loft([[.537,.012,.012],[.54,.321,.211,0,0,.62],[.556,.339,.226],[.611,.34,.227],
    [.695,.329,.223],[.904,.307,.205],[.973,.286,.183],[1.019,.232,.162],
    [1.071,.15,.12,0,0,.63],[1.075,.007,.007]],denim,.74,36)
  p.loft([[.54,.319,.218],[.548,.343,.228],[.604,.345,.23],[.614,.337,.224]],fold,.74,36)
  p.loft([[.94,.057,.057],[1.045,.131,.121],[1.22,.124,.114,0,0,.68],[1.24,.012,.012]],skin)
  // Lay pocket flaps, collar and the opening over the curved front.
  function panel(points,shade){
    const center=points.reduce((m,a)=>m.add(v(...a)),v(0,0,0)).divideScalar(points.length)
    const b=p.dye.length
    p.add(center,shade)
    points.forEach(q=>p.add(v(...q),shade))
    for(let i=0;i<points.length;i++){
      const j=(i+1)%points.length
      const normal=v(...points[i]).sub(center).cross(v(...points[j]).sub(center))
      p.indices.push(b,b+1+(normal.z>0?i:j),b+1+(normal.z>0?j:i))
    }
  }
  panel([[-.13,1.057,.172],[0,.933,.23],[.13,1.057,.172],[0,1.076,.171]],tee)
  p.line([[-.093,1.058,.177],[0,1.039,.192],[.093,1.058,.177]],cream,.012)
  for(const s of sides){
    const reflect=pts=>pts.map(([x,y,z])=>[x*s,y,z])
    const edge=reflect([[.018,.982,.231],[.125,1.068,.178],[.207,1.029,.132],[.258,.966,.154],[.156,.923,.222],[.081,.971,.227]])
    panel(edge,weave)
    p.line(edge.slice(2),thread,.0033)
    p.line(reflect([[.025,.951,.206],[.026,.792,.22],[.03,.547,.232]]),s===1?fold:thread,.004)
    const pocket=reflect([[.086,.852,.224],[.245,.852,.176],[.244,.697,.196],[.16,.671,.224],[.089,.693,.236]])
    panel(pocket,weave)
    p.line(pocket,thread,.0033,15)
    panel(reflect([[.08,.882,.227],[.249,.885,.176],[.249,.815,.186],[.164,.794,.225],[.08,.817,.239]]),fold)
    p.line(reflect([[.083,.821,.24],[.16,.797,.23],[.25,.818,.19]]),thread,.0034)
    p.ball([s*.167,.836,.224],[.018,.018,.011],brass,10,7)
    p.line(reflect([[.167,.982,-.18],[.205,.821,-.193],[.23,.605,-.2]]),thread,.003)
  }
  for(const [y,z] of [[.614,.238],[.781,.227],[.925,.211]]){
    p.ball([-.005,y,z],[.026,.026,.014],brass,12,8)
  }
  for(const [y,x,z] of [[.556,.344,.232],[.606,.345,.232],[.957,.297,.196]]){
    const line=[]
    for(let i=0;i<=28;i++){
      const a=i*tau/28
      line.push([x*signed(sin(a),.74),y,z*signed(cos(a),.74)])
    }
    p.line(line,thread,.0033,40)
  }
  p.loft([[.516,.296,.203],[.522,.313,.209],[.547,.319,.213]],tee,.74,32)
  return p.finish()
}
function sleeve(s){
  const p=new Piece()
  p.loft([[.519,.058,.061,.491*s,.066,.6],[.55,.114,.116,.485*s,.059,.9],[.575,.116,.119,.48*s,.055],
   [.83,.122,.134,.373*s,.015],[.942,.116,.121,.311*s,.008],
   [.99,.099,.108,.275*s,0],[1.013,.062,.064,.251*s,0],[1.02,.001,.001,.233*s,0]],denim)
  p.loft([[.525,.103,.104,.495*s,.065,.66],[.533,.126,.129,.492*s,.065],[.6,.128,.13,.464*s,.052],[.607,.113,.115,.464*s,.052]],fold)
  for(const y of [.541,.593]){
    const line=[]
    for(let i=0;i<=20;i++){
      const a=i*tau/20
      line.push([(.49-(y-.54)*.41)*s+.129*sin(a),y,.063-(y-.54)*.18+.132*cos(a)])
    }
    p.line(line,thread,.003,25)
  }
  p.ball([s*.586,.563,.133],[.014,.017,.015],brass,9,6)
  for(let i=0;i<p.positions.length;i+=3) {
    const y=p.positions[i+1]
    const center=.494-(y-.523)*.454
    p.positions[i] += s*(.105 - (y-.52)*.30)
    p.positions[i+1] += (s*p.positions[i]-center-(.105 - (y-.52)*.30))*.38*Math.max(0,(.82-y)/.3)
  }
  return p.finish()
}
function hand(s){
  const p=new Piece()
  p.ball([s*.641,.438,.08],[.112,.116,.111],skin,18,12)
  return p.finish()
}
function pants(s,lower){
  const p=new Piece(),x=.178*s
  if(lower){
    p.loft([[.162,.107,.108,x],[.187,.134,.134,x],[.314,.148,.144,x],[.375,.137,.138,x],
      [.403,.09,.087,x],[.409,.001,.001,x]],jeans,.81)
    p.loft([[.166,.121,.121,x],[.173,.146,.15,x],[.237,.151,.152,x],[.247,.146,.147,x],[.249,.123,.121,x]],cream,.74)
    for(const d of [-.012,.012])p.line([[x+s*.137,.175,.07+d],[x+s*.142,.245,.07+d]],red,.0036,3)
  }else{
    p.loft([[.267,.001,.001,x],[.285,.11,.12,x],[.328,.146,.145,x],[.432,.157,.162,x],
      [.549,.163,.175,.162*s,0,.77],[.596,.149,.14,.148*s,0,.54],[.617,.004,.004,.135*s]],jeans,.83)
    p.line([[x,.54,-.177],[x,.467,-.173],[x,.392,-.156]],weave,.006)
    p.line([[s*.328,.515,0],[s*.334,.424,0],[s*.324,.334,0]],thread,.003)
  }
  return p.finish()
}
export function boot(s){
  const p=new Piece(),x=.178*s
  p.loft([[0,.116,.174,x,.055,.6],[.008,.143,.201,x,.055],[.047,.143,.201,x,.055],[.063,.135,.197,x,.055]],sole,.65,24)
  p.loft([[.044,.14,.203,x,.056],[.054,.144,.205,x,.056],[.064,.141,.199,x,.056]],welt,.65,24)
  p.loft([[.059,.135,.194,x,.055],[.109,.138,.194,x,.055],[.137,.127,.18,x,.05],
    [.146,.118,.159,x,.035],[.157,.113,.127,x,.012],[.218,.109,.111,x,0,.7],[.225,.001,.001,x]],leather,.72,24)
  const seam=[]
  for(let i=0;i<=18;i++){
    const a=PI*(i/18-.5)
    seam.push([x+.108*signed(sin(a),.64),.148-.006*cos(a),.108+.124*signed(cos(a),.7)])
  }
  p.line(seam,tee,.004,20)
  for(const j of [-1,1])p.line([[x+.065*j,.148,.176],[x,.164,.158],[x-.061*j,.185,.13]],thread,.006,6)
  return p.finish()
}

// Construct once on first selection. The same part tables can also be used
// without the original cast to export or preview this character in isolation.
let village
export function villageParts(){
  if(village)return village
  const Village={yaw:0,head:face(),crown:haircut(true),hair:haircut(),mouth:smile(),freckles:specks()}
  const Selvedge={yaw:0,outfit:jacket()}
  for(const s of sides){
    const k=s<0?'L':'R'
    Village['eye'+k]=eye(s)
    Village['happy'+k]=eye(s,true)
    Village['sleep'+k]=eye(s,true,true)
    Selvedge['arm'+k]=sleeve(s)
    Selvedge['hand'+k]=hand(s)
    Selvedge['leg'+k]=pants(s,false)
    Selvedge['calf'+k]=pants(s,true)
    Selvedge['shoe'+k]=boot(s)
  }
  village={Village,Selvedge}
  return village
}
export function tintVillage(src,tint,skinTone){
  const g=src.g.clone()
  const fabric=tint&&new T.Color(tint)
  const c=g.attributes.color
  for(let i=0;i<c.count;i++){
    const k=src.dye[i]
    const paint=k<0?skinTone:fabric
    if(k && paint)c.setXYZ(i,abs(k)*paint.r,abs(k)*paint.g,abs(k)*paint.b)
  }
  g.userData.custom=true
  return g
}
