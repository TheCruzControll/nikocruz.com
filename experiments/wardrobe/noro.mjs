// Coordinates are relative to a 900 x 1080 product reference, not centimeters.
// Surface positions, trims and closure paths use the same pattern coordinates.
import {clamp,ease,mix,mouth,rollAt} from './dynamics.mjs'
import {grid,add,tint,stud,shade,silver,cream} from './parts.mjs'
const {sin,cos,PI,exp,abs}=Math
const woolBlue=[28,37,53],twill=[28,26,29],lining=[72,82,102],piping=[14,18,27],stitch=[48,57,72]
const bell=x=>exp(-x*x)
function curve(p,t){
  const x=clamp(t)*(p.length-1),i=Math.min(x|0,p.length-2),k=x-i
  const a=p[i-1]??p[i],b=p[i],c=p[i+1],d=p[i+2]??c
  return b+.5*k*(c-a+k*(2*a-5*b+4*c-d+k*(3*b-a-3*c+d)))
}
function pos(x,y,z,u,v){return [(x-450)*.62,(y-510)*.62,z*.62,u,v]}
function pull(B,p){
  const q=(x,y,z)=>add(p,x,y,z)
  for(const sign of [-1,1]){
    grid(B,3,4,(u,v)=>q(sign*(2.5+1.1*cos(v*PI)+u*.54),v*7-4,u*2),silver,.86,2)
    grid(B,5,16,(u,v)=>{
      const t=PI*2*u,n=.64*cos(t)
      return q(sign*(1+2.45*sin(v*PI*.88)**2+n)*cos(1.47*v**7)+1.6*v,
        v*12+2+cos(t)*sin(PI*v/2)*.48,3.3+2.3*v+.65*sin(t))
    },silver,1.15,2)
  }
  grid(B,5,5,(u,v)=>q((u-.5)*(5+2*cos(v*PI)),v*7-4,2+.55*sin(u*PI)),silver,1.01,2)
  grid(B,4,4,(u,v)=>q(1.1*cos(u*PI),v*5-2,2+2.1*sin(u*PI)),silver,1.12,2)
}
export function noro(B,s,m){
  const hang=s.hang??0
  B.studio=hang*.78
  const hits={},r=s.roll,zip=clamp(s.zip/.81),neck=clamp((s.zip-.81)/.19)
  const lapel=ease((.81-s.zip)/.58)
  const ripple=(t,width)=>bell(t/width)-.62*bell((t-width*1.3)/(width*1.6))
  const lift=(x,y)=>m.height(s,(x-53)/795,(y-158)/709)/.62
  const mat=(t,c=woolBlue)=>tint(c,lining,rollAt(t,r))
  const underside=(u,v)=>pos(450+(u-.5)*(369-63*hang),211+v*504+93*(2*u-1)**2*(1-v),-20-30*sin(PI*u)+6*sin(22*u+v*4)+3*sin(u*36-v*3),u,v)
  grid(B,27,23,underside,(u,v)=>tint([28,36,51],woolBlue,rollAt(v,r)),(u,v)=>.38+.4*sin(PI*u)+.25*sin(PI*v),1)
  grid(B,8,3,(u,v)=>add(underside(.4+.2*u,.070+.031*v),0,0,2),[205,207,214],.96)
  // A neutral woven size tab. No assumed brand typography or SKU on the model.
  for(let j=0;j<33;j++)grid(B,1,1,(u,v)=>add(underside(.423+.0046*j+.0031*u,.083+.004*v),0,0,3),[105,109,123],.94)
  const facing=(u,v)=>pos(450+(2*u-1)*(curve([9,23,41,57,70],v)+hang*44*(1-v)*(1-.88*lapel)),158+85*v+hang*8*(2*u-1)**2,-52+14*(2*u-1)**2+4*sin(v*PI),u*.2,v*.25)
  grid(B,12,12,facing,mat(.07),.76)
  grid(B,12,2,(u,v)=>add(underside(.43+.14*u,.20+.012*v),0,0,2),[15,14,17])
  for(const side of [-1,1]){
    const top=x=>curve([207,211,222,235,246,258,274,298],x/201)
    const width=t=>curve([192,210,218,218,215,219,222,224,227,228],t)
    const shoulder=(x,back)=>back?top(x)-2:Math.max(top(x),curve([360,357,347,329,302,263,222],x/74))
    function body(u,t,back=false){
      const a=u*PI*.5, roll=sin(PI*rollAt(t,r))
      const gap=back?0:mouth(t,zip)*105
      const free=gap/105
      const x=sin(a)*(width(t)-16*roll)+gap*(1-sin(a))**2
        +hang*(2.2*sin(33*t+side)*bell(5*(t-.8))-24*ease(t*1.75)-10*sin(PI*t))*sin(a)
      const x0=450+side*x+5*t*t*sin(a)+hang*(4*sin(5*t)+3*sin(a*1.5)*sin(t*9))
      const edge=shoulder(199*sin(a),back)
      const hem=755+hang*(-13*sin(a)+9*sin(3*a+side*u)-4*sin(8*a+side*u)+side*8*u)-side*2*u+2*sin(6*a+.1)+1.4*sin(12*a+side*u)+1.4*cos(3*a)
      const y=mix(edge,hem,t)+2.1*sin(5*a+side*u)*sin(PI*t)-29*roll
      const dragLine=t+.31*u-.56+.075*side+.032*sin(11*u+side)
      const waist=t-.79-.14*u+.036*sin(8*u+side)+.035*side
      const wrinkles=hang*.68*(
          12*ripple(dragLine,.032)*bell(5*(u-.62))
        + 10*ripple(waist,.031)*bell(4*(u-.51))
        + 9*ripple(waist+.13,.03)*bell(5*(u-.58))
        + 7*sin(22*u+side+sin(8*t))*ease(t*2.3)*ease(8*u)
        + 6*sin(35*u-6*t+side)*bell(8*(t-.91))
        + 6*bell(18*(t-.96))*sin(52*u+side)
        + 5*ripple(t-.19+side*.04+.075*sin(5*u+side),.024)*bell(4*(u-.29))
        + (side>0?2:4)*ripple(t-.48-.14*u+.02*sin(9*u)+side*.12,.027)*bell(8*(u-.22))
        + .61*sin(71*t+side+16*u+sin(19*u))*bell(2.8*(u-.53))
        + 1.15*sin(77*t+sin(20*t)+18*u)*bell(14*(u-.07))
        + 8*bell(6*(u-.46))*sin(9*t+side)+24*sin(t*PI))
      const fold=(16-hang*5)*bell((t-.54)*2.4)*bell((u-.72)*5)*sin(22*u+3*t+side)
        +5*sin(22*u-3*t+side)*bell(6*(t-.95))+2.8*sin(18*u+3*t)+1.7*cos(26*u-5*t)
      const z=(back?-1:1)*cos(a)*(64+31*sin(t*2.93)+25*roll+wrinkles*ease(10*u)+
        fold*ease(6*u)+1.15*sin(28*t+side*u)*exp(-35*u)+lift(x0,y)+
        (back?0:free*(110*exp(-7*u)-13*sin(17*u)*exp(-3*u))+8*bell(8*(t+zip-1))*cos(16*u)*exp(-6*u)))
      const p=m.deform(pos(x0,y,z,.5+side*width(t)*sin(a)/478,(y-192)/588))
      if(hang)p[8]=1-.20*bell(16*(u-.61))-.14*bell(19*waist)-.19*bell(14*dragLine)-.13*bell(32*(t-.976))
      return p
    }
    for(const back of [false,true]){
      const patch=(u,v,d=0)=>add(body(u,v,back),0,0,d*(back?-1:1))
      const surface=(u,v)=>patch(u,v)
      const uv=(x,y,d=1.25)=>{
        let v=clamp((y-245)/510),u
        for(let i=0;i<2;i++){
          u=Math.asin(clamp(x/width(v)))*2/PI
          const h=shoulder(199*sin(u*PI*.5),back)
          v=clamp((y-h)/(755-h))
        }
        return patch(u,v,d)
      }
      grid(B,36,46,surface,(u,t)=>mat(t),(u,t)=>{
        const cavity=.34*bell(5*(u-.79))+(back?0:.55*bell(10*t)*bell(5*u)+.12*bell(18*(t-.061))*bell(7*u)+.08*bell(24*u)
          +.25*bell(15*(u-.46))*bell((t-.65)*5)+.24*bell(17*(u-.71))*bell(8*(t-.22)))
        return 1.03-cavity-.09*bell(8*(u-.55))*sin(t*PI)
      },(u,t)=>rollAt(t,r))
      // Slanted shoulder inserts run from the collar seam to the sleeve head.
      const yoke=(u,v,d=1.65)=>{
        const x=back?185*u:mix(62,186,u)
        const bottom=back?253+.0013*x*x:u<.43?286+u*168:359-(u-.43)*99
        return uv(x,mix(shoulder(x,back),Math.max(bottom,shoulder(x,back)+2),v),d)
      }
      grid(B,22,8,yoke,(u,v)=>mat(.12,twill),.91,3)
      grid(B,22,1,(u,v)=>yoke(u,.99+.01*v,2.2),piping,.92)
      const dart=(u,v)=>uv(u*167,386-52*u*u+v*1.13,1.1)
      if(!back)for(const j of [0,4])grid(B,24,1,(u,v)=>dart(u,v+j),[36,45,62],.96)
      if(back&&side===-1&&rollAt(.7,r)<.97){
        const pocket=(u,v,d=0)=>uv(33+139*u,508+v*(157+42*(1-abs(u*2-1))),2+d+sin(PI*u)*1.5)
        grid(B,16,15,pocket,woolBlue,1.03)
        grid(B,16,1,(u,v)=>pocket(u,.013*v,.95),piping)
        for(const j of [.01,.045,.968])grid(B,1,15,(u,v)=>pocket(j+u*.008,v,1.3),stitch)
        grid(B,16,1,(u,v)=>pocket(u,.973+v*.008,1.2),stitch)
        stud(B,pocket(.48,.105,1.85),3.73,false,-1)
      }
      if(!back){
        const welt=(u,v,d=0)=>uv(129+23*v+29*u,540+138*v-u*4,2+d)
        if(rollAt(.70,r)<.97){
          grid(B,5,17,welt,[25,25,30],.96)
          grid(B,5,17,(u,v)=>welt(.82*u,v,1.65*sin(.35+2.6*u)),woolBlue,1.04)
          for(const t of [.094,.93])stud(B,welt(.33,t,2.32),3.61,false)
          grid(B,1,18,(u,v)=>welt(.77+.03*u,v,1.5),stitch,.8)
        }
        if(side===1){
          const slit=(u,v,d=0)=>uv(45+98*u,480-23*u+13*v,2+d+1.5*sin(PI*v))
          if(rollAt(.46,r)<.95){
          grid(B,12,1,slit,piping,.67)
          for(const j of [0,.6])grid(B,12,2,(u,v)=>slit(u,j+.38*v,1),mat(.46),.9)
          grid(B,12,1,(u,v)=>slit(u,.96+v*.07,1.1),stitch,.87)
          }
        }
        if(rollAt(.34,r)>.5&&side===-1)grid(B,12,3,(u,v)=>uv(30+105*u,403+13*v,2),piping,.8)
        grid(B,25,2,(u,v)=>{const p=body(u,1),q=body(u,1,true)
          return [mix(p[0],q[0],v),mix(p[1],q[1],v)-7*sin(PI*v),mix(p[2],q[2],v)]},shade,.58)
        grid(B,18,6,(u,v)=>{const a=.228+.772*u,p=body(a,0),q=body(a,0,true)
          return [mix(p[0],q[0],v),mix(p[1],q[1],v)-5*sin(PI*v),mix(p[2],q[2],v)]},mat(.08,twill),.93,3)
      }
      grid(B,26,1,(u,v)=>patch(u,.995+.003*v,1.2),mat(1),.72)
    }
    // Stand collar. Back rise and facing meet the two tapes at the neck.
    const collar=(u,t,offset=0)=>{
      const p=body(0,0),a=PI*u
      const rise=ease(neck)
      const baseX=curve([0,25,43,59,69,74,69,55,39,19,0],u)
      const baseY=curve([360,352,326,303,271,239,225,219,215,211,207],u)
      const baseZ=curve([78,75,69,61,48,28,4,-23,-48,-60,-64],u)
      const lipX=curve([0,9,21,25,22,19,16,16,14,9,0],u)
      const lipY=curve([360,347,316,286,255,226,202,184,171,160,156],u)
      const lipZ=curve([78,87,87,81,73,58,38,16,-7,-35,-61],u)
      const spread=hang*(1-lapel)*42*ease((u-.35)*3)*ease((1-u)*6)
      const wing=lapel*curve([0,17,39,68,86,93,79,63,57,40,0],u)
      const shape=spread*(.27+.73*t)+wing*t+mix(baseX,lipX*ease((u-neck*.58)/.13),t)+sin(PI*t)*sin(a)*5+rise*(49-29*hang)*sin(PI*ease((u-.53)/.47))*t
      // The joined section ends exactly at the slider, even at full rise.
      const x=shape*(1-ease(t)*ease((neck*.58+.095-u)/.095))
      const y=hang*7*t*bell((u-.78)*7)+lapel*t*curve([0,-6,-5,13,40,64,57,33,10,0,0],u)+mix(baseY,lipY,t)-rise*22*t*sin(a)-rise*10*t*ease((u-.62)/.18)
      const z=lapel*69*t*sin(a)+mix(baseZ,lipZ,t)+sin(PI*t)*sin(a)*7+offset
      const w=1-ease(u/.63)
      const q=pos(450+side*x,y,z,.5+side*x/260,(y-150)/352)
      q[0]+=p[0]*w
      q[1]+=(p[1]+93)*w
      q[2]+=(p[2]-48.36)*w
      return q
    }
    // The collar's inner edge tapers into the facing, with a narrow bound seam.
    grid(B,34,10,collar,mat(.07),(u,t)=>1.06-.16*t-.23*bell(12*(u-.14)))
    grid(B,34,1,(u,v)=>collar(u,.935+.065*v,1.4),piping)
    grid(B,34,1,(u,v)=>collar(u,.87+.012*v,1.65),stitch,.8)
    const edge=t=>t<.19?collar((1-t/.19)*.58,1):body(0,(t-.19)/.81)
    const tape=(u,t,d)=>{
      const q=add(edge(t),side*u*(t<.19?.32:1),0,d)
      q[3]=.5+side*u/300
      return q
    }
    grid(B,3,88,(u,v)=>tape(8*u,v,1.05),mat(.45),.96)
    for(const x of [3.6,6.6]){
      grid(B,1,88,(u,v)=>tape(x+.52*u,v,1.6),[22,31,44],.95)
      for(let j=0;j<109;j++)grid(B,1,1,(u,v)=>tape(x+.38*u,.194+(j+.63*v)*.00735,1.95),[55,66,82],.94)
    }
    const start=1-s.zip
    const exposed=(u,v)=>tape(1.16*u,start*v,1.93)
    grid(B,1,65,exposed,[95,99,104],1,2)
    for(let j=0;j<144*start-1;j++){
      const t=(j+.5)/144
      grid(B,1,1,(u,v)=>tape(1.12*u,t+.0035*v,2.15),silver,.94,2)
    }
    const pt=edge(start)
    B.onJoin?.(pt)
    if(side===1){
      hits.zip=add(pt,0,0,3)
      pull(B,hits.zip)
    }
    const arm=(u,t,extra=0)=>{
      const a=2*PI*u,ext=sin(a),fold=sin(PI*rollAt(t,r))
      const xCenter=curve([173,182,201,221,242,259,275,291,306,321,340],t)
        -hang*curve([0,0,-1,7,15,23,30,35,38,45,47],t)
      const radius=curve([12,35,39,46,53,59,61,60,58,50,39],t)+hang*curve([0,7,11,12,10,7,8,7,6,2,1],t)
      const cuff=ease((t-.78)/.18)
      const pleat=(3.6*sin(a*6+side*2)+2.3*sin(a*9+12*t))*bell(11*(t-.85))
      const elbow=bell(7*(t-.62))*(1.6*cos(39*t+3*a)+1.4*sin(49*t-4*a))
      const bias=t+side*.048+.042*sin(2*a+t*2+side)+.012*cos(5*a)
      const folds=(.2+(.43+.29*ease((t-.64)/.2))*hang)*(
          9*ripple(bias-.33,.019)*bell(3*(ext+.55))
        + 8*ripple(bias-.39,.028)*bell(2*(ext+.33))
        +10*ripple(bias-.55,.026)*bell(2*ext)
        - 6*ripple(bias-.60,.017)
        + 7*ripple(t-.69+.075*cos(a+side)+side*.039,.026)
        + 8*ripple(bias-.81,.035)*bell(2*(ext-.26))
        + 6*sin(11*a+side+5*t)*bell(13*(t-.85))
        + 7*ripple(t-.42+.085*cos(a+side*2),.023)*bell(2*(ext+.48))
        + 3*sin(6*a+2*sin(t*7)+side)*sin(PI*t)
        + 1.45*sin(75*t+4*a+sin(3*a+t*17))*sin(t*PI))
      const rad=radius+pleat+elbow+folds+1.6*sin(a*5+4*t)+4*bell(6*(t-.27))*sin(a*4+5*t+side)-12*fold+extra
      const x=450+side*(xCenter+rad*ext)+hang*(9*t*t+6*sin(5*t))+side*1.7*sin(7*t)+curve([0,8,10,10,7,5,4,3,2,0,-6],t)
      const y=287+564*t-(13-9*hang)*ext*ease(t*8)+hang*(16*sin(PI*t)+side*9*t*t)+side*(2+5*t)-fold*18
      const z=(rad*1.25*cos(a)-5+hang*(-27*sin(t*PI)+28*t*t+side*14*t)+sin(PI*t)*8+24*cuff+28*fold+lift(x,y)*cos(a))
      const p=m.deform(pos(x,y,z,.5+side*(u-.5)*.81,t))
      if(hang)p[8]=1-.18*bell(17*(bias-.60))-.15*bell(39*(t-.909))-.22*bell(7*(t-.35))*bell(3*(ext+.62))
      return p
    }
    grid(B,36,55,arm,(u,t)=>mat(t),(u,t)=>1-.33*bell(6*(u-.75))-.26*bell(19*(t-.08))-.12*bell(16*(t-.9)),(u,t)=>rollAt(t,r))
    // A pair of narrow topstitched seams under the sleeve.
    for(const seam of [.271,.744]){
      grid(B,1,52,(u,v)=>arm(seam+.003*u,.04+.88*v,.85),piping,.89)
      for(let i=0;i<78;i++)grid(B,1,1,(u,v)=>arm(seam+.007+.002*u,.045+.0112*(i+.65*v),1.25),stitch,.98)
    }
    const cuff=(u,v)=>arm(u,.92+.08*v,1.3)
    grid(B,28,5,cuff,mat(.96),.96)
    for(const y of [.035,.95])grid(B,28,1,(u,v)=>arm(u,.92+.08*(y+.02*v),1.76),stitch,.8)
    grid(B,28,1,(u,v)=>{const p=cuff(u,1),q=cuff(u+.5,1)
      return [mix(p[0],q[0],v*.5),p[1]-v*8,mix(p[2],q[2],v*.5)]},shade,.47)
    const a=clamp(side===1?s.snap:s.other)
    const tab=(u,v)=>{
      const p=add(cuff(.318+u*.177*(1-a),.11+.78*v),side*20*a*u,a*u*(4+2*v),-1.4-26*a*u-2*a*sin(PI*u))
      p[3]=.3+.14*u;p[4]=.88+.1*v
      return p
    }
    const base=add(cuff(.447,.5),0,0,-2.35)
    stud(B,base,3.7,true,-1)
    grid(B,9,3,tab,mat(.96),.99)
    for(const row of [.093,.91])for(let i=0;i<9;i++)grid(B,1,1,(u,v)=>add(tab(.04+.105*(i+.65*u),row+.02*v),0,0,-.7),stitch)
    const snap=add(tab(.73,.5),0,0,-2.1)
    stud(B,snap,3.85,false,-1)
    hits[side===1?'snap':'other']=snap
  }
  return hits
}
