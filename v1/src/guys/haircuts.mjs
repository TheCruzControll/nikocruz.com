import { MathUtils, Vector3 } from 'three'

const {abs,cos,sin,PI,pow,exp,max}=Math
const {clamp,lerp,smoothstep}=MathUtils
const tau=2*PI
const bump=x=>exp(-x*x)
const peaks=x=>abs(x-Math.floor(x)-.5)*2

// Bangs and temples share one outline with the shadow on the forehead.
export function hairline(cut,a){
  const u=abs(a)
  let front,back=1.51,temple=1.678
  switch(cut) {
    case 'Crop':
      front=2.113-.131*u*u+.008*cos(17*a)
      temple=1.788
      back=1.63
      break
    case 'Bowl':
      return 1.937-.027*cos(a)-.388*smoothstep(u,.757,2.29)
    case 'Buns':
      front=1.955+.124*bump((a+.02)*4.8)+.043*u
      back=1.663
      break
    case 'Part':
      front=1.957+.178*bump((a-.271)*5.7)+.08*(a+.4)**2-.075*a
      break
    case 'Side sweep':
      front=1.923+.085*sin(2.86*a+.01)+.109*bump((a-.654)*5.3)
      temple=1.57
      back=1.411
      break
    case 'Spikes':
      front=1.95+.126*peaks((a+.126)*2.524)+.042*sin(6*a)
      break
    case 'Pixie':
      front=2.026+.068*peaks((a-.21)*1.79)+.081*sin(3.85*a-.467)
      temple=1.616+.063*sin(a)
      break
    case 'Curtains':
      front=1.873+.276*bump(a*4.14)+.131*u*u
      temple=1.519
      back=1.345
      break
    case 'Bob':
    case 'Waves': {
      const waves=cut==='Waves'
      const base=waves?1.901+.158*bump((a-.172)*5)+.044*cos(9*a):1.924+.009*cos(8*a)
      const hem=waves?1.259+.05*cos(10*a)+.035*cos(5*a):1.349-.029*cos(a)
      return lerp(base,hem,smoothstep(u,.738,.976))
    }
    default: throw new Error('Unknown haircut')
  }
  const side=lerp(front,temple,smoothstep(u,.871,1.224))
  const arch=lerp(temple,1.793,smoothstep(u,1.224,1.548))
  if(u<1.224)return side
  if(u<1.548)return arch
  return lerp(1.793,back,smoothstep(u,1.548,2.012))+.019*sin(9*a)*smoothstep(u,1.628,2.115)
}

// The bob and waves extend straight past the ears. The shorter cuts
// turn inward under the skull. Keep the sweep tangent at the part.
export function haircut(p,r,dye,fine){
  const cut=r.style, waves=cut==='Waves', long=waves||cut==='Bob'
  const columns=fine?144:80, rows=fine?24:15
  const part={Part:.271,Curtains:0,Waves:.172,'Side sweep':.654,Pixie:.422}[cut]
  const sweep={'Side sweep':.52,Pixie:.47,Part:.169,Waves:.093}[cut]||0
  const tucked=r.hat==='Track cap'
  const short=cut==='Crop'
  const radius=short?.529:tucked?.54:.562
  p.rings(columns,rows,(a,t,j)=>{
    const angle=a>PI?a-tau:a
    const edge=hairline(cut,angle)
    const low=Math.asin(clamp((edge-1.78)/radius,-.994,.994))
    const u=max(0,(j-2)/(rows-2)), q=lerp(low,PI/2,u)
    const drift=sweep*sin(PI*u)
    const az=a+drift
    const inset=j===0?.734:j===1?.962:1
    const distance=abs(angle)
    const side=smoothstep(distance,.68,1.21)
    const skirt=long?side:0
    const groove=part===undefined?0:bump((angle-part)*13)*smoothstep(cos(angle),.12,.54)
    const lobes=.5+.5*cos(angle*(waves?12:10)-1.65*u)
    const wave=waves?(.046*lobes+.042*sin(u*15.+angle*3.6-.5))*side:0
    const length=lerp(pow(max(.0001,cos(q)),.773),
      pow(max(.0001,cos(max(0,q))),.801),skirt)
    const fullness=(long?.035:cut==='Bowl'?.024:short?.001:.014)
    const roll=long&&j>0?.061*side*(1-smoothstep(u,0,.227)):0
    const volume=(fullness+wave-.024*groove+.006*lobes)*(1-u)**1.33-roll
    const d=j===rows?0:inset*length*(radius+volume)
    const y=1.78+radius*sin(q)+(j===0?.059:j===1?.001:0)
    const shade=j===0?.54:j===1?.727:.931+.099*u-.23*groove*(1-u)
    p.add(new Vector3(d*sin(az),y,d*cos(az)-.016),dye,shade)
  })
  // Collapse the final ring to a single pole and close the underside.
  const pole=p.dye.length-columns
  p.indices.length-=6*columns
  p.positions.length=p.colors.length=(pole+1)*3
  p.dye.length=pole+1
  const hub=p.dye.length
  p.add(new Vector3(0,1.793,-.033),dye,.57)
  for(let i=0;i<columns;i++){
    const next=(i+1)%columns
    p.indices.push(pole-columns+i,pole-columns+next,pole,i,hub,next)
  }
  if(cut==='Buns'){
    for(const sign of [-1,1]){
      const size=tucked?.155:.209
      p.ball([sign*(tucked?.39:.432),tucked?1.875:2.215,-.238],[size,size*1.05,size],dye,20,12)
    }
  }
  if(!tucked&&(cut==='Spikes'||cut==='Pixie')){
    const spiky=cut==='Spikes'
    const n=spiky?7:5
    for(let i=0;i<n;i++){
      const a=(i-(n-1)*.5)*(spiky?.412:.49)
      const x=sin(a),y=cos(a)
      const depth=(spiky?.151:.058)*(1+.174*cos(i*2.183))
      const tilt=spiky?.051*sin(i*2.25+.5):.169
      // Sweep the tips behind the headband where a band is worn.
      const behind=r.hat==='Headphones'
      const shift=behind?-.169:0
      const tuck=behind?.955:1
      // Broad roots buried below the swept crown lead to curved points.
      p.sweep([[x*.366,1.78+y*.376,-.096,.079,.059],
        [x*.493*tuck,1.78+y*.476*tuck,-.028+shift,.135,.124],
        [x*(.568+.41*depth)*tuck-tilt*.41*y,1.78+y*(.568+.32*depth)*tuck+tilt*.41*x,.019+shift,.069,.063],
        [(radius+depth)*x*tuck-tilt*y,1.78+(radius+depth)*y*tuck+tilt*x,.026+shift,.002]],dye,fine?14:8,fine?12:7)
    }
  }
  return p
}
