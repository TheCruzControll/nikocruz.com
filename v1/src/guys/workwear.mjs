import * as T from 'three'
import { Piece } from './village.mjs'

const { sin, cos, abs, sqrt, PI, max, min } = Math
const tau = PI*2
const v=(...args)=>new T.Vector3(...args)
const tone=hex=>({rgb:new T.Color(hex)})
const tint=(ink,f)=>({rgb:ink.rgb.clone().multiplyScalar(f),dye:ink.dye,strength:f})
export const topstitchColor='#837763'
const thread=tone(topstitchColor), nickel=tone('#e4d9b8'), brass=tone('#ce8f40'), leather=tone('#b86032')
const signs=[-1,1]

// Follow the actual path between needle holes. Each strip comes up out
// of the cloth, flattens against it, then tapers back into the panel.
// Curved sections get a middle sample, keeping the thread on the sleeve.
function sew(p,curve,radius,spacing) {
  const intervals=max(1,Math.round(curve.getLength()/(spacing*1.074)))
  const along=v(),normal=v(),across=v()
  const ends=p.needleHoles??=[]
  for(let i=0;i<intervals;i++){
    const start=p.dye.length
    for(const [offset,depth,size,shade] of [
      [.034,-.0055,.21,.7],[.221,.0004,.871,.93],[.5,.00064,1,1],
      [.779,.0004,.871,.93],[.966,-.0055,.21,.7]
    ]){
      const u=(i+offset)/intervals
      const point=curve.getPointAt(u)
      curve.getTangentAt(u,along)
      normal.set(point.x,0,point.z*(point.y>0?1.64:1))
      normal.addScaledVector(along,-along.dot(normal)).normalize()
      across.crossVectors(along,normal).normalize()
      point.addScaledVector(normal,depth)
      const index=p.dye.length
      for(const sign of [-1,1]){
        p.add(point.clone().addScaledVector(across,sign*radius*size),thread,shade)
      }
      if(index!==start)p.indices.push(index-2,index-1,index,index,index-1,index+1)
    }
    ends.push([start,start+8])
  }
}

// Use distance down a seam for thread spacing. One interval rounds to a
// whole number of stitches so a closed row meets cleanly at the placket.
function stitch(p,path,ink=thread,width=.003,spacing=.031) {
  const points=Array.from({length:81},(_,i)=>path(i/80))
  const curve=new T.CatmullRomCurve3(points)
  if(ink===thread)return sew(p,curve,width*1.452,spacing)
  const n=max(1,Math.round(curve.getLength()/(spacing*1.62)))
  const along=v(),perp=v(),third=v(), inset=.15
  for(let i=0;i<n;i++){
    const a=curve.getPointAt((i+inset)/n),b=curve.getPointAt((i+1-inset)/n)
    along.subVectors(b,a).normalize()
    perp.set(0,1,0)
    if(abs(along.y)>.84)perp.set(0,0,1)
    perp.cross(along).normalize().multiplyScalar(width)
    third.crossVectors(along,perp)
    const k=p.dye.length
    for(const q of [a,b]){
      for(let j=0;j<4;j++)p.add(q.clone().addScaledVector(perp,cos(j*PI/2)).addScaledVector(third,sin(j*PI/2)),ink)
    }
    for(let j=0;j<4;j++){
      const u=k+j,z=k+(j+1)%4
      p.indices.push(u,z,u+4,z,z+4,u+4)
    }
  }
}

function panel(p,pt,ink,n=12,m=3,reverse=false) {
  const start=p.dye.length
  for(let j=0;j<=m;j++){
    for(let i=0;i<=n;i++){
      p.add(pt(i/n,j/m),ink)
      if(!i||!j)continue
      const d=start+j*(n+1)+i,a=d-n-2
      if(reverse)p.indices.push(a,d-1,a+1,a+1,d-1,d)
      else p.indices.push(a,a+1,d-1,a+1,d,d-1)
    }
  }
}

// Turn all four edges into the shell. A single-sided rectangle appears to
// float as it turns past the tangent of the body, exposing the backs of snaps.
function turnedPanel(p, surface, inside, ink, n, m, reverse=false) {
  panel(p,surface,ink,n,m,reverse)
  const rim=(u,t,k)=>surface(u,t).lerp(inside(u,t),k)
  for(const edge of [0,1]){
    panel(p,(u,k)=>rim(u,edge,k),ink,n,1,edge?reverse:!reverse)
    panel(p,(t,k)=>rim(edge,t,k),ink,m,1,edge?!reverse:reverse)
  }
}

const section=[
  [.576,.291,.204],[.588,.304,.217],[.661,.302,.219],[.668,.295,.214],
  [.686,.302,.22],[.765,.296,.218],[.89,.279,.209],[1.013,.267,.198],
  [1.061,.264,.195],[1.118,.259,.19],[1.172,.239,.168],[1.213,.185,.143],[1.244,.13,.112],
]
function radii(y,rows=section){
  for(let i=1;i<rows.length;i++){
    const [h,w,d]=rows[i], [h0,w0,d0]=rows[i-1]
    if(y<=h){
      const t=max(0,(y-h0)/(h-h0))
      return [w0+t*(w-w0),d0+t*(d-d0)]
    }
  }
  return rows.at(-1).slice(1,3)
}
function shell(a,y,lift=0) {
  const [w,d]=radii(y)
  return v((w+lift)*sin(a),y,(d+lift)*cos(a))
}
function chest(x,y,lift=0) {
  const [w,d]=radii(y)
  return v(x,y,d*sqrt(max(.001,1-(x/w)**2))+lift)
}
function snap(p,pt,r,fine) {
  const {x,y,z}=pt
  p.ball([x,y,z],[r,r,.008],tone('#55493b'),10,6)
  p.ball([x,y,z+.004],[r*.92,r*.92,.01],nickel,12,6)
  if(fine)p.ball([x,y,z+.014],[.38*r,.38*r,.002],brass,8,4)
}

export function denimJacket(fabric,fine,adjuster=true) {
  const p=new Piece(),dark=tint(fabric,.64), soft=tint(fabric,1.33)
  const n=fine?96:48
  // Follow the waist curvature between pattern pieces. Otherwise the
  // stitched back panel can sink below the chords of a coarser shell.
  const shades=[.45,.91,.92,.63,.86,.98,1,1,.89,1,.95,.85,.74]
  const panels=section.flatMap(([y],i)=>{
    if(i===0)return [[y,shades[i]]]
    const lower=section[i-1][0]
    const count=Math.max(1,Math.ceil((y-lower)/(fine?.038:.052)))
    return Array.from({length:count},(_,j)=>{
      const u=(j+1)/count
      return [T.MathUtils.lerp(lower,y,u),T.MathUtils.lerp(shades[i-1],shades[i],u)]
    })
  })
  p.rings(n,panels.length-1,(a,t,j)=>{
    const [y,ao]=panels[j]
    const point=shell(a,y)
    // Grade the front edge of the neck down toward the open throat.
    const throat=max(0,cos(a))**4
    point.y-=throat*T.MathUtils.smoothstep(y,1.173,1.244)*.066
    point.z+=throat*T.MathUtils.smoothstep(y,1.173,1.244)*.04
    p.add(point,y<=.661?dark:fabric,ao)
  })
  const neckline=p.dye.length-n
  // Turn a narrow band up from the neckline, round it onto the fold
  // and carry it down to the points. The two fronts meet at the throat
  // before opening over the placket. The whole back shares one strip.
  const lip=Math.round(n/48), count=n-2*lip
  const rows=Array.from({length:8},()=>[])
  for(let j=0;j<=count;j++){
    const i=lip+j, a=tau*i/n
    const angle=Math.min(a,tau-a)
    const open=tau*lip/n
    const inward=1-T.MathUtils.smoothstep(angle,open,1.21)
    const tip=shell(a,1.188-.038*inward,.007)
    if(angle<1.21){
      const t=(angle-open)/(1.21-open)
      const down=min(1,t/.325)
      const side=max(0,(t-.325)/.675)
      const x=.015+.106*down+.082*side
      const y=1.159-.074*down+.095*side
      tip.copy(chest((a<PI?1:-1)*x,y,.022-.014*side))
    }
    const az=(a-open)*tau/(tau-2*open)
    const dip=max(0,cos(az))**3
    const rise=1.262-.015*cos(az)-.061*dip
    const stand=v(.131*sin(az),rise-.006,.111*cos(az)+.05*dip)
    const roll=v(.141*sin(az),rise,.123*cos(az)+.052*dip)
    const fold=roll.clone().lerp(tip,.49)
    fold.x+=sin(az)*.004
    fold.z+=cos(az)*(.004+.007*inward)
    const inside=tip.clone().sub(v(.012*sin(a),.003,.013*cos(a)))
    const edge=tip.clone().add(v(.001*sin(a),-.004,.001*cos(a)))
    rows[0].push(neckline+i)
    for(const [k,pos] of [stand,roll,fold,tip,edge,inside].entries()){
      if(j===count&&k<2){
        rows[k+1].push(rows[k+1][0])
        continue
      }
      rows[k+1].push(p.dye.length)
      p.add(pos,k<4?soft:dark,[.48,.87,1.06,1.15,.52,.46][k])
    }
    rows[7].push(neckline+i)
  }
  for(let j=0;j<count;j++){
    for(let l=0;l<7;l++){
      const a=rows[l][j], b=rows[l][j+1], c=rows[l+1][j],d=rows[l+1][j+1]
      // The front face of the fold runs from the high neck down the chest.
      p.indices.push(a,c,b,b,c,d)
    }
  }
  for(const j of [0,count]){
    for(let k=1;k<6;k++){
      const tri=[rows[0][j],rows[k][j],rows[k+1][j]]
      p.indices.push(...(j===0?tri.reverse():tri))
    }
  }
  // Close the short arc above the top button at both resolutions.
  for(let j=-lip;j<lip;j++)
    p.indices.push(neckline+(j+n)%n,neckline+(j+n+1)%n,rows[1][0])
  const read=i=>v().fromArray(p.positions,i*3)
  if(fine)stitch(p,t=>{
    const off=t*count,k=min(count-1,Math.floor(off))
    const a=read(rows[4][k]).lerp(read(rows[3][k]),.27)
    const b=read(rows[4][k+1]).lerp(read(rows[3][k+1]),.27)
    return a.lerp(b,off-k)
  },thread,.0028,.03)
  // Face the inside of the opening with darker denim. The inner ring
  // returns to the shell instead of showing daylight through the nape.
  const facing=p.dye.length
  for(let i=0;i<n;i++){
    const a=tau*i/n
    p.add(v(.106*sin(a),1.184,.086*cos(a)),dark,.72)
  }
  for(let i=0;i<n;i++){
    const next=(i+1)%n
    p.indices.push(neckline+i,neckline+next,facing+i,neckline+next,facing+next,facing+i)
  }
  // Share the facing vertices all the way to the bottom of the opening.
  // An overlapping disk exposed a sliver of sky at shallow angles.
  const bottom=p.dye.length
  p.add(v(0,1.169,0),dark,.62)
  for(let i=0;i<n;i++)p.indices.push(bottom,facing+i,facing+(i+1)%n)
  p.neckline={first:neckline,count:n}
  // The yoke, double stitched hem and sleeve bands follow the circumference,
  // including the portion hidden by a resting arm.
  const yoke=a=>1.069-.039*max(0,cos(a))**2
  // Fold each long edge into the body. A raised ribbon with open
  // sides leaves a slot against the shoulder in an overhead view.
  const yokeEdge=(t,u,d)=>shell(t*tau,yoke(t*tau)-.009+u*.026,d)
  panel(p,(t,u)=>yokeEdge(t,u,.005),dark,n,1)
  for(const edge of [0,1])panel(p,(t,u)=>yokeEdge(t,edge,.005-.011*u),dark,n,1,edge===1)
  for(const h of [.595,.647])stitch(p,t=>shell(t*tau,h,.0004),thread,.0032,fine?.041:.058)
  for(const h of [.012])stitch(p,t=>shell(t*tau,yoke(t*tau)+h,.00562),thread,.0036,fine?.044:.055)
  turnedPanel(p,(u,t)=>chest((u-.5)*.09,.582+t*.579,.008-.002*cos(u*tau)),
    (u,t)=>chest((u-.5)*.09,.582+t*.579,-.006),dark,8,39)
  for(const sign of signs){
    const pleat=(u,t)=>chest(sign*(.059+u*.025),.673+t*.353,.001+.009*u)
    turnedPanel(p,pleat,(u,t)=>pleat(u,t).add(v(0,0,-.016)),soft,4,21,sign<0)
    if(fine){
      stitch(p,t=>chest(.035*sign,.591+.563*t,.008),thread,.0028,.034)
      for(const h of [.161,.539])stitch(p,t=>pleat(.78,h+.284*t),thread,.0023,.032)
      for(const h of [.736,.868,.988])p.line([[.054*sign,h,chest(.054,h).z+.003],[.083*sign,h,chest(.083,h).z+.01]],thread,.0035,2)
    }
    const rear=t=>PI+sign*(.736-.151*t)
    for(const off of fine?[-.029,.029]:[0])stitch(p,t=>shell(rear(t)+off,.673+.393*t,.00055),thread,.0028,.039)
    if(fine)stitch(p,t=>shell(sign*PI*.5,.673+.433*t,.00053),thread,.003,.032)
    // Curved pentagonal patch, turned flap and slightly shadowed lower lip.
    const pocket=(u,t)=>{
      const x=.098+.137*u
      const floor=.766+.026*abs(2*u-1)
      return chest(x*sign,floor+(.988-floor)*t,.004+.014*sin(u*PI)*sin(t*PI))
    }
    turnedPanel(p,pocket,(u,t)=>pocket(u,t).add(v(0,0,-.022)),soft,16,9,sign<0)
    const flap=(u,t)=>{
      const x=.091+.149*u
      const tip=.922+.021*max(0,(abs(u-.5)-.3)*5)
      return chest(x*sign,tip+(1.011-tip)*t,.006+.022*(1-t))
    }
    turnedPanel(p,flap,(u,t)=>flap(u,t).add(v(0,0,-.032)),dark,18,6,sign<0)
    panel(p,(u,t)=>flap(u,t*.95+.05).add(v(0,.001,.004)),fabric,18,4,sign<0)
    if(fine){
      for(const u of [.074,.926])stitch(p,t=>pocket(u,t*.83).add(v(0,0,.00045)),thread,.0028,.029)
      stitch(p,t=>pocket(.068+.864*t,.055).add(v(0,0,.00065)),thread,.0028,.028)
      stitch(p,t=>flap(t,.19).add(v(0,0,.006)),thread,.0028,.03)
    }
    snap(p,flap(.49,.48).add(v(0,0,.005)),.0177,fine)
  }
  for(const y of [.617,.746,.875,1.004,1.133])snap(p,chest(0,y,.011),.0223,fine)
  if(!adjuster)return p
  // Short adjuster across the lower back, held with brass rivets.
  const rear=(u,t,offset)=>shell(PI+(u-.5)*1.143,.716+.055*t,offset)
  turnedPanel(p,(u,t)=>rear(u,t,.005),(u,t)=>rear(u,t,-.006),dark,28,3)
  for(const sign of signs){
    const pin=shell(PI+.472*sign,.744,.005)
    p.ball(pin.toArray(),[.011,.011,.009],brass,9,6)
  }
  p.line([[-.032,.723,-.224],[.032,.723,-.224],[.032,.768,-.224],[-.032,.768,-.224],[-.032,.723,-.224]],nickel,.006,14)
  return p
}

export function denimSleeve(s, fabric, fine){
  const p=new Piece(),edge=tint(fabric,.73)
  const sleeve=[[-.513,.081,.081,0,0,.62],[-.501,.104,.106],[-.442,.109,.113],[-.421,.105,.106,0,0,.79],
    [-.405,.115,.115],[-.349,.115,.117],[-.308,.111,.115],[-.276,.111,.114],
    [-.25,.11,.114],[-.22,.11,.116],[-.19,.112,.117],[-.155,.115,.121],
    // Resolve the shoulder taper on the cloth as well as the seam. A
    // straight span from biceps to shoulder covered the penultimate stitch.
    ...(fine?[[-.128,.116,.122],[-.109,.117,.123],[-.088,.118,.1235]]:[]),
    [-.067,.119,.124],
    [-.012,.107,.109],[.027,.091,.094],[.057,.057,.069],[.077,.002,.002]]
  p.loft(sleeve,fabric,.982,20)
  p.loft([[-.518,.073,.072,0,0,.48],[-.515,.1,.106],[-.508,.111,.113],[-.5,.116,.118],[-.465,.118,.119],[-.448,.116,.117],[-.436,.109,.111],[-.432,.103,.105]],edge,.964,24)
  for(const y of fine?[-.5,-.45]:[-.453]){
    const r=y<-.46?.1177:.1179
    stitch(p,t=>v(sin(tau*t)*r,y,cos(tau*t)*(r+.002)),thread,.0032,fine?.032:.052)
  }
  if(fine)for(const a of [2.57,2.717]){
    stitch(p,t=>{
      const y=-.405+.35*t
      const [w,d]=radii(y,sleeve)
      return v(s*(w+.001)*Math.pow(sin(a),.982),y,-(d+.001)*Math.pow(-cos(a),.982))
    },thread,.0032,.029)
  }
  snap(p,v(.043*s,-.476,.108),.013,fine)
  // Let the denim settle on a slightly bent arm. Bend the cuff, button
  // and thread with the shell to keep their contact through the fold.
  for(let i=0;i<p.positions.length;i+=3) {
    const [x,y,z]=p.positions.slice(i,i+3)
    const angle=Math.atan2(s*x,z)
    const forearm=1-T.MathUtils.smoothstep(y,-.469,-.205)
    const front=T.MathUtils.smoothstep(z,-.04,.1)
    const crease=y+.27-.21*x*s
    const fold=front*(.041*Math.exp(-((crease/.054)**2))-.079*Math.exp(-((crease/.022)**2)))
    const cuff=forearm*(.049+.017*sin(3*angle+.31*s))
    p.positions[i]=x*(.978+cuff+fold)-.009*s*forearm
    p.positions[i+1]+=.031*z*forearm+.009*s*x
    p.positions[i+2]=z*(.97+cuff+fold)+.021*forearm
  }
  return p
}

export function foldedCuff(p,s,fine,wide=false,high=false) {
  const start=p.positions.length
  const denim=tone('#7e96b1'), fold=tone('#aec1cd')
  p.loft([[-.127,.099,.099,0,0,.61],[-.123,.114,.116],[-.117,.117,.118],
    [-.063,.12,.123],[-.055,.113,.116],[-.051,.109,.114,0,0,.68]],denim,.9,24)
  p.loft([[-.121,.115,.119],[-.113,.118,.122]],fold,.9,24)
  if(fine)stitch(p,t=>v(.122*sin(t*tau),-.071,.126*cos(t*tau)),fold,.0027,.028)
  for(const [x,r,c] of [[.111,.012,fold],[.116,.005,tone('#bb4039')]]){
    p.line([[x*s,-.122,.046],[x*s,-.092,.051],[x*s,-.061,.053]],c,r,4)
  }
  for(let i=start;i<p.positions.length;i+=3){
    const x=p.positions[i],z=p.positions[i+2]
    const a=Math.atan2(x,z)
    const puff=1+.024*sin(5*a+.442*s)+.009*sin(9*a)
    p.positions[i]*=puff*(wide?1.174:1)
    p.positions[i+2]*=puff*(wide?1.21:1)
    p.positions[i+1]+=.016-(high?.019:0)+.009*cos(2*a+.34*s)+.035*x*s
  }
}

// The last is wider through the ball of the foot and narrows at the heel.
// All heights start at the contact plane. The toe rises without lifting it.
export function workBoot(side, fine, high=false){
  const p=new Piece(),sole=tone('#ffe3ae'),welt=tone('#75412b'),clay=tone('#cd7541')
  const upper=high?tone('#693e30'):leather,lace=tone('#ecb55c'),cream=tone('#ffdda2')
  const count=fine?36:22
  const last=(a,w,d,z,y)=>{
    const s=sin(a),c=cos(a),x=w*s*(1+.109*c)
    return v(x+side*.005*c,y-.158,z+d*c)
  }
  const rise=a=>.013*max(0,cos(a))**4
  const layers=[
    [.004,.106,.161,0,sole],[0,.118,.176,0,sole],[.002,.128,.196,1,sole],[.014,.132,.198,.98,sole],
    [.048,.132,.2,.81,sole],[.052,.133,.201,.8,welt],[.059,.133,.202,.76,clay],
    [.065,.134,.202,.72,welt],[.069,.126,.196,.69,upper],[.086,.126,.195,.6,upper],
    [.106,.124,.19,.43,clay],[.13,.11,.164,0,clay],[.145,.084,.13,0,clay],[.155,.029,.056,0,clay],
  ]
  p.rings(count,layers.length-1,(a,t,j)=>{
    const [y,w,d,k,c]=layers[j]
    p.add(last(a,w,d,.065,y+rise(a)*k),c,.91+.09*t)
  })
  p.cap('bottom',count,[0,-.154,.065],sole,.91)
  // A raised leather apron rolls over the round toe.
  const rim=(a,height,scale)=>last(a,.101*scale,.139*scale,.089,height-.009*cos(a))
  p.rings(count,4,(a,t,j)=>{
    const pt=rim(a,[.109,.13,.142,.147,.149][j],[1.06,1.003,.924,.71,.001][j])
    p.add(pt,j<2?upper:clay)
  })
  const toe=(t,y=.14,w=.977)=>rim((t-.5)*3.62,y,w)
  p.line(Array.from({length:13},(_,i)=>toe(i/12,.135,1.017).toArray()),tint(upper,.67),.007,24)
  stitch(p,t=>toe(t,.141,1.016),tint(cream,.68),.0038,fine?.021:.035)
  const h=high?.303:.281
  p.loft([[-.086,.103,.121,0,.003],[-.054,.104,.129,0,.009],
    [-.025,.099,.118,0,.003],[.021,.094,.105,0,-.004],[h-.166,.097,.1,0,-.004],[h-.158,.09,.096,0,-.004]],upper,.878,24)
  p.loft([[h-.175,.099,.104,0,-.004],[h-.166,.101,.106,0,-.004],[h-.158,.092,.099,0,-.004]],welt,.92)
  // The padded rim folds down inside the shaft. Keep a dark insole visible
  // in the empty boot as well as under a rolled cuff.
  p.loft([[h-.159,.093,.099,0,-.004],[h-.155,.084,.089,0,-.004],[h-.168,.079,.085,0,-.004],
    [h-.212,.078,.083,0,-.004],[h-.217,.001,.001,0,-.004]],tint(welt,.59),.92,24)
  // Tongue, quarters and punched eyelets taper towards the ankle.
  const riseAt=t=>.144+.118*t
  const throat=t=>.18-.095*t+.014*t*t
  panel(p,(u,t)=>v((u-.5)*.119,riseAt(t)-.161,throat(t)+.009-.012*(u-.5)**2),welt,7,6)
  const eye=(s,t)=>v(s*(.061-.012*t),riseAt(t)-.158,throat(t)+.006)
  for(const s of signs){
    const quarter=(u,t)=>{
      const angle=1.27*u
      return v(s*(.04-.01*t+(.077-.004*t)*sin(angle)),riseAt(t)-.159-.072*u*(1-t),throat(t)*cos(angle)+.003-.039*u)
    }
    panel(p,quarter,upper,10,6,s<0)
    if(fine){
      stitch(p,u=>quarter(u,.041).add(v(.004*s,0,.004)),cream,.0027,.023)
      stitch(p,u=>v(.101*s*sin(1.44+u*1.66),-.085+.091*(1-u),-.013+.11*cos(1.44+u*1.66)),tint(cream,.65),.003,.025)
      for(const t of [.09,.36,.63,.90])p.ball(eye(s,t).toArray(),[.011,.01,.01],brass,8,6)
    }
  }
  for(const [j,t] of [.09,.36,.63].entries()){
    for(const s of signs){
      const a=eye(s,t),b=eye(-s,t+.27)
      const mid=a.clone().lerp(b,.5)
      mid.z+=.017+(s<0?.004:0)
      mid.y+=.003
      p.line([a.toArray(),mid.toArray(),b.toArray()],lace,.0061,fine?8:4)
    }
  }
  if(fine){
    stitch(p,t=>last(tau*t,.133,.202,.065,.054+rise(tau*t)*.8),cream,.0026,.019)
    // The cream wedge turns up outside the tread. Keep each chevron
    // inside the inset, with its crown just above the landing plane.
    for(let i=0;i<7;i++){
      const z=-.066+i*.04
      const w=.085*sqrt(1-((z-.065)/.151)**2)
      p.line([[-w,-.154,z],[0,-.154,z+.025],[w,-.154,z]],tint(sole,.77),.0036,6)
    }
  }
  // Short last with a rounded toe and a higher vamp.
  for(let i=0;i<p.positions.length;i+=3){
    const h=p.positions[i+1]+.158
    const front=T.MathUtils.smoothstep(p.positions[i+2],.107,.197)
    p.positions[i+1]+=front*.029*T.MathUtils.smoothstep(h,.061,.141)
    p.positions[i]*=.907
    p.positions[i+2]*=.906
  }
  return p
}
