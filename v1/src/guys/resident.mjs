import * as T from 'three'
import { Piece } from './village.mjs'
import { denimJacket, denimSleeve, foldedCuff, workBoot } from './workwear.mjs'
import { highcutBoot, bootSole, painterPants, bibJeans, thaiShorts, longSleeves, shoulderFit, handFlower, drapeGarment, garmentFinish, jacketTwill, lineWithTwill } from './garments.mjs'
import {complexions, coats, strands, fabrics} from './kit.mjs'
import {surfaceFinish} from './textiles.mjs'
import {headwear,flowerPin} from './headwear.mjs'
import {hairline,haircut} from './haircuts.mjs'
import {frames} from './eyewear.mjs'
import {facePrint} from './ink.mjs'

const {PI,sin,cos,abs,max,min,pow}=Math
const tau=PI*2, sides=[-1,1]
const signed=(n,p)=>Math.sign(n)*pow(abs(n),p)
const paint=hex=>({rgb:new T.Color(hex)})
const milk=paint('#fff1d8'), coffee=paint('#57372f'), coral=paint('#ed5a47'), charcoal=paint('#312c35'), brass=paint('#f9b74e')
const sky={value:new T.Vector3(1,1,1)}
export function tuneDaylight(env={}) {
  const l=(env.sun??100)/100
  sky.value.set(.54+.46*l,.66+.34*l,.82+.18*l)
  if(env.sky==='#fc9776')sky.value.multiply(new T.Vector3(1.09,.85,.73))
  if(l<.65)sky.value.multiply(new T.Vector3(.76,.84,1.12))
}
// The hill flattens Z for depth sorting. Undo that scale in the normal only.
// A broad key and a shaded underside keep the ears legible without a cast
// shadow across the eyes. Facial ink uses a separate unlit curved surface.
export function porcelain(indoors,mono=false){
  const mat=new T.ShaderMaterial({
    vertexColors:true,
    uniforms:{knee:{value:new T.Matrix4()},toFace:{value:new T.Matrix4()},toBody:{value:new T.Matrix4()},occlusion:{value:false},coat:{value:0},fur:{value:new T.Color()},day:indoors?{value:new T.Vector3(1,1,1)}:sky, depth:{value:indoors?1:.26},part:{value:0},clay:{value:mono}},
    vertexShader:`
      #ifdef EAR_ROOT
        attribute float rootBlend;
        varying float marking;
      #endif
      #ifdef DENIM_TWILL
        varying vec2 twillUV;
        varying vec3 dye;
      #endif
      #ifdef WORKWEAR
        attribute vec4 tangent;
        // For partial coverage, sample inside the triangle. The pixel
        // center can lie outside a narrow strip at a garment edge.
        centroid varying vec2 clothUV;
        varying vec4 clothTangent;
      #endif
      #ifdef CLOTHING_SKIN
        #ifdef SLEEVES
          attribute vec4 armWeight;
          #define limbWeight armWeight
        #else
          attribute vec4 legWeight;
          #define limbWeight legWeight
        #endif
        #ifdef BOOT_CUFFS
          attribute vec2 ankleWeight;
          uniform mat4 joints[6];
        #else
          uniform mat4 joints[4];
        #endif
      #endif
      #ifdef LOOSE_HEM
        uniform vec2 kneeLift;
      #endif
      uniform float depth;
      uniform bool occlusion;
      uniform mat4 knee;
      #ifdef CARRIED_PLUME
        attribute vec3 furPoint;
      #endif
      #ifdef ARTICULATED
        uniform mat4 elbow;
      #endif
      uniform mat4 toFace;
      uniform mat4 toBody;
      varying float visibility;
      uniform vec3 day;
      uniform bool clay;
      varying vec3 tint;
      varying vec3 surfacePoint;
      varying vec3 surfaceNormal;
      varying vec3 irradiance;
      uniform float part;
      void main(){
        #ifdef EAR_ROOT
          marking=rootBlend;
        #endif
        #ifdef DENIM_TWILL
          twillUV=uv;
          dye=color;
        #endif
        vec3 point=position, outward=normal;
        #ifdef CLOTHING_SKIN
          mat4 skin=mat4(1.-dot(limbWeight,vec4(1.)));
          for(int i=0;i<4;i++)skin+=limbWeight[i]*joints[i];
          #ifdef BOOT_CUFFS
            skin+=ankleWeight.x*(joints[4]-mat4(1.))+ankleWeight.y*(joints[5]-mat4(1.));
          #endif
          point=(skin*vec4(position,1.)).xyz;
          outward=mat3(skin)*normal;
          #ifdef TRAINING_SHORTS
            // Interpolate a seated front over the lap. Keep the back and the
            // band on the regular bind and the centre of the print continuous.
            float lift=1.-mix(joints[0][1].y,joints[1][1].y,smoothstep(-.064,.064,position.x));
            float bend=smoothstep(.12,.79,lift);
            float front=smoothstep(-.014,.105,position.z);
            float hem=clamp((.764-position.y)/.29,0.,1.);
            float curve=.72*min(0.,position.z-.152);
            float crease=1.-smoothstep(.0,.06,abs(position.x));
            vec2 lap=vec2(.739-.051*hem+curve-.021*crease,.187+.075*hem*hem+curve);
            float cloth=bend*front*smoothstep(.105,.308,hem);
            point.yz=mix(point.yz,lap,cloth);
            outward.yz=mix(outward.yz,vec2(.74*normal.z,.62*normal.z),cloth);
          #endif
        #endif
        #ifdef LOOSE_HEM
          // Lift the cloth over both knees. Give each side enough
          // freedom for a stride but leave the back against the seat.
          float fold=clamp((.845-point.y)/.438,0.,1.);
          float turn=mix(kneeLift.x,kneeLift.y,smoothstep(-.115,.115,point.x));
          float front=smoothstep(-.24,.185,point.z);
          float lap=turn*front*fold;
          // Gather the back under the hips instead of stretching the
          // lowest ring straight out behind the tail.
          float gather=(1.-front)*turn*fold*fold;
          point.x*=1.-.085*gather-.114*turn*fold;
          point.y+=.259*lap-.039*gather;
          point.z+=.081*lap*fold+.082*gather;
          outward.y+=.8*lap-1.32*gather;
        #endif
        #ifdef ARTICULATED
          float weight=1.-smoothstep(-.387,-.117,point.y);
          vec3 offset=vec3(0.,.254,0.);
          point=mix(point,mat3(elbow)*(point+offset)-offset,weight);
          outward=mix(normal,mat3(elbow)*normal,weight);
        #endif
        if(part==14.||part==15.){
          // Keep a single smooth surface over the bend. Normals rotate by
          // the same weights as the rings, including the tabby's stripes.
          float flex=1.-smoothstep(-.323,-.097,position.y);
          point=mix(point,(knee*vec4(point+vec3(0.,.21,0.),1.)).xyz,flex);
          outward=mix(normal,mat3(knee)*normal,flex);
        }
        #ifdef FLOSS
          // Comb the outer pile slightly down the cheek. Height falls at
          // the crown so the light breaks into short, fine fibres.
          point+=outward*.0051-vec3(0.,.0016,0.);
        #endif
        if(part==2.){
          // Blend the roots into the scalp. Only the turn under a lifted
          // tip should leave a dark crescent from the side.
          vec3 scalp=normalize((position-vec3(0.,1.78,-.018))*vec3(1.,1.07,.97));
          float slope=dot(normal,scalp);
          float blend=.244*smoothstep(-.02,.91,slope)*smoothstep(1.79,1.97,position.y);
          outward=normalize(mix(outward,scalp,blend));
        }
        vec3 n=normalMatrix*outward; n.z*=depth; n=normalize(n);
        #ifdef WORKWEAR
          clothUV=uv;
          vec3 dir=tangent.xyz;
          #ifdef CLOTHING_SKIN
            dir=mat3(skin)*dir;
          #endif
          dir=normalMatrix*dir;
          dir.z*=depth;
          clothTangent=vec4(normalize(dir),tangent.w);
        #endif
        vec3 light=normalize(vec3(.61,.74,.42));
        float key=dot(n,light);
        float wide=smoothstep(-.58,.98,key);
        vec3 fill=mix(vec3(.42,.337,.315),vec3(1.34,1.32,1.28),wide);
        visibility=1.;
        if(occlusion) {
          // Analytic occluders in the animated head and pelvis frames. The
          // penumbra gets wider as it travels down the body.
          vec4 world=modelMatrix*vec4(point,1.);
          vec3 h=(toFace*world).xyz-vec3(0.,1.773,0.);
          vec3 q=(toBody*world).xyz;
          float below=max(0.,-h.y-.42);
          float neck=1.-smoothstep(.43,.76,length(h*vec3(.94,1.,1.)));
          float offset=length(h.xz+below*vec2(.43,.24));
          float shade=(1.-smoothstep(.14,.54+below*.44,offset))*smoothstep(.316,.52,-h.y);
          float under=1.-smoothstep(.54,.91,q.y);
          float hem=(1.-smoothstep(.29,.43,length(q.xz)))*exp(-pow(abs(q.y-.604)*7.,2.));
          float side=(1.-smoothstep(.3,.447,length(q.xz)))*smoothstep(.58,.97,q.y);
          visibility*=1.-.31*neck-.31*shade*exp(-below*1.81);
          visibility*=1.-.33*hem*under-.12*side;
          visibility*=.65+.35*smoothstep(.0,.127,q.y);
          #ifdef BOOT_CUFFS
            // The other shin blocks some of the soft window light as the
            // legs pass. Work in view space and undo the hill's depth scale.
            float other=position.x<0.?1.:-1.;
            vec4 shin=vec4(other*.145,clamp(position.y,.158,.371),0.,1.);
            vec3 calf=((position.x<0.?joints[3]:joints[2])*shin).xyz;
            vec3 across=mat3(modelViewMatrix)*(calf-point);
            across.z/=depth;
            float shadow=smoothstep(.0,.18,across.z)*(1.-smoothstep(.09,.36,abs(across.x)));
            visibility*=1.-.54*shadow*(1.-smoothstep(.31,.54,position.y));
          #endif
        }
        vec3 base=clay ? vec3(.66,.61,.5) : color;
        float gleam=pow(max(0.,dot(n,normalize(vec3(.28,.49,.82)))),12.);
        float edge=pow(1.-max(0.,n.z),3.);
        vec3 glow=vec3(.062,.056,.038)*smoothstep(.07,.89,n.x+.41*n.y);
        vec3 lit=base*fill + vec3(.012,.009,.008)*gleam + edge*glow;
        if(part==1.){
          float fringe=smoothstep(1.81,2.095,position.y);
          float jaw=1.-smoothstep(1.31,1.62,position.y);
          float temple=smoothstep(.27,.54,abs(position.x))*smoothstep(1.65,2.04,position.y);
          float ear=smoothstep(.49,.56,abs(position.x))*(1.-smoothstep(.06,.17,position.z));
          lit=base*(mix(fill,vec3(1.),.19)-.094*fringe-.129*temple-.115*ear)+.39*glow+vec3(.152,.071,.046)*jaw;
          lit=mix(lit,lit*vec3(1.04,.73,.62),ear*.46);
          lit+=vec3(.079,.041,.031)*(1.-wide)*smoothstep(-.05,.63,n.z);
          // A wide highlight on the temples, plus light reflected up from
          // the ground. Preserve the warm bloom on the edge of each cheek.
          float shine=pow(max(0.,dot(n,normalize(vec3(.62,.23,.78)))),7.);
          float skinRim=pow(1.-clamp(n.z,0.,1.),2.);
          lit+=vec3(.114,.086,.072)*shine+vec3(.082,.05,.037)*skinRim;
          // Warm transmitted light crosses the shadow cheek and rim. Preserve
          // the value range of darker skin tones by scaling it by albedo.
          float wrap=1.-smoothstep(-.93,.02,n.x);
          lit+=vec3(.046,.018,.013)*jaw;
          lit+=vec3(.159,.023,.011)*wrap*sqrt(max(base,vec3(.001)));
          lit+=vec3(.089,.061,.052)*max(0.,n.z)*(.61+.39*wide)*sqrt(base);
          // Preserve the warm shadow on the side away from the window.
          // Uniform bounce across the face erased the cheek and the jaw.
          float windowLight=smoothstep(-.38,.61,n.x+.38*n.y+.078);
          vec3 windowTint=mix(vec3(.663,.614,.531),vec3(.909,1.041,.923),windowLight);
          // Soft skylight on the far cheek keeps daylight legible as the
          // face turns. The blush and the chosen skin swatch stay fixed.
          lit*=mix(vec3(1.),windowTint,depth>.5?.36:.33);
          lit+=vec3(.039,.021,.012)*jaw*max(0.,n.z);
          lit+=vec3(.045,.031,.017)*skinRim*(1.-wide);
          float illuminate=smoothstep(.05,.83,n.x+.18*n.y);
          lit+=sqrt(base)*vec3(.083,.096,.078)*illuminate+vec3(.021,.019,.014)*sqrt(base);
          lit+=vec3(.058,.009,.007)*pow(1.-clamp(n.z,0.,1.),1.57);
          // The pale side of the window rolls over the ear and cheek.
          // The chin turns away from this light, with a warm bounce below.
          lit*=1.-.029*jaw-.032*(1.-windowLight);
          lit+=sqrt(base)*vec3(.058,.068,.059)*smoothstep(.31,.74,n.z)*windowLight;
          float rimFalloff=skinRim*windowLight;
          lit*=1.-.139*fringe-.087*rimFalloff;
          // Compress the bright edge of the window before conversion to
          // sRGB. Retain the wearer's complexion and the tint in the ear.
          float bright=smoothstep(.43,.98,lit.r);
          lit*=1.-bright*(.074+.067*fringe)*(1.-ear*.68);
          lit+=sqrt(base)*(.024*jaw*max(n.z,0.)+.043*(1.-windowLight)*(1.-fringe));
        }
        if(part==2.){
          float ripple=sin(position.x*21.+position.y*5.)*.011+sin(position.z*17.)*.015;
          float band=exp(-pow(abs((position.y-2.13+ripple)*12.),2.));
          float streak=.81+.19*sin(31.*position.x+position.z*15.);
          float satin=pow(max(0.,dot(n,normalize(vec3(.32,.83,.46)))),16.);
          lit=base*(.651+1.014*wide)+vec3(.013,.012,.011)*band*streak*(.17+.78*wide)+.37*edge*glow+.017*gleam;
          // Contrast ridges with the scalp in object space so the
          // highlight follows the tufts as the head turns.
          vec3 radial=normalize(position-vec3(0.,1.78,-.018));
          float lift=1.-smoothstep(.28,.98,dot(normal,radial));
          float catching=smoothstep(.21,.92,n.y+.24*n.x);
          lit+=vec3(.019,.019,.018)*satin+vec3(.058,.054,.047)*lift*catching;
        }
        #ifdef CARRIED_PLUME
          surfacePoint=furPoint;
        #else
          surfacePoint=position;
        #endif
        surfaceNormal=n;irradiance=fill*day;
        tint=lit*day;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
      }`,
    fragmentShader:`
      ${surfaceFinish}
      #ifdef FACE_ATLAS
        uniform sampler2D features;
        uniform vec3 tile;
      #endif
      void main(){
        gl_FragColor=vec4(finishSurface(),1.);
        #ifdef TROUSER_LINING
          if(!gl_FrontFacing) gl_FragColor.rgb*=.27;
        #endif
        #ifdef FACE_ATLAS
          // Print directly on the head. A decal offset at grazing angles can
          // reveal ink beyond the cheek or leave a gap in the silhouette.
          vec2 uv=(surfacePoint.xy-vec2(0.,tile.z))/1.14+.5;
          vec4 line=texture2D(features,(clamp(uv,.015,.985)+tile.xy)*vec2(.25,.5));
          // Small warm bounce on the cheek side of the white of the eye.
          // Preserve matte face ink while bringing it under the scene light.
          if(surfacePoint.z>.052){
            vec3 warm=vec3(1.,.926,.875);
            vec3 ambient=mix(warm,vec3(1.),smoothstep(-.7,.68,surfaceNormal.x));
            gl_FragColor.rgb=mix(gl_FragColor.rgb,line.rgb*ambient*mix(vec3(1.),irradiance,.095),line.a);
          }
        #endif
        #ifdef FLOSS
          // Outer pile only at grazes. The noise lives in local space so
          // individual tufts follow the fur when a head or ear turns.
          float edge=1.-smoothstep(.028,.398,abs(surfaceNormal.z));
          float nap=grain(floor(surfacePoint*vec3(284.,158.,294.)));
          float tuft=grain(floor(surfacePoint*vec3(95.,55.,107.)));
          // Tint fibres with the underlying pigment all the way out to the edge.
          vec3 strand=part==4.?animal(surfacePoint,normalize(surfaceNormal)):tint;
          gl_FragColor.rgb=mix(gl_FragColor.rgb,strand,.65);
          gl_FragColor.a=edge*clamp(.54+.26*nap+.122*tuft,.0,.87);
        #endif
        #include <colorspace_fragment>
      }`
  })
  mat.userData.resident=true
  return mat
}

const cy=1.773,ry=.477
const radius=y=>pow(max(.0001,1-pow(abs(y-cy)/ry,2.24)),1/2.24)
function surface(a,y){
  const k=radius(y)
  return new T.Vector3(.533*(1-.098*(y-cy)/ry)*k*signed(sin(a),.93),y,.503*k*signed(cos(a),.93))
}
// One cut line drives the fringe and its feathered shadow on the brow.
function fringeEdge(a) {
  const f=(a+.005+.012*sin(5*a-.4))*(1.904+.405*T.MathUtils.smoothstep(abs(a),.51,1.16))+.5
  const tooth=abs(f-Math.floor(f)-.5)*2
  return 1.95+.115*tooth+.008*sin(9*a)+.006*cos(4*a)+.013*sin(a*4.4)+.004*cos(2*a)
}
// Project the eye/mouth atlas on the same cheek and chin curves as the fur.
function cheek(species,a,y){
  const pt=surface(a,y)
  if(species==='Human'){
    const jaw=1-T.MathUtils.smoothstep(y,1.415,1.935)
    pt.x*=.987-.004*jaw
    pt.y+=jaw*(.016-.052*pt.x*pt.x)
    return pt
  }
  const cat=species==='Cat',t=(y-cy)/ry
  // Keep the chin round but fuller below the eye line. Taper gently
  // above it so the ears grow out of the narrower part of the skull.
  const jaw=T.MathUtils.smoothstep(-t,.28,.92)
  pt.x*=cat ? .987*(1+.016*t+.024*jaw+.044*max(0,t)) :
    1.+.031*t+.05*jaw-.011*max(0,t)
  pt.z*=1+.023*jaw
  // The cat skull is shallow in profile. The squirrel carries more
  // volume behind the ears, leaving the front plane free for the glasses.
  const depth=cat?.931:1.039+.115*T.MathUtils.smoothstep(-pt.z,.054,.44)
  pt.z*=depth*(1-.065*t)
  const squash=cat?.917:.984
  pt.y=cy-ry+squash*(y-cy+ry)-.028*(1-t*t)+(cat?.016:.012)*jaw*jaw
  pt.z+=(cat?.011:.026)*Math.exp(-((pt.x*4)**2+((pt.y-1.576)*9)**2))*max(0,cos(a))
  return pt
}
// Invert the animated face's rest surface for wearables. The cheeks and
// jaw differ between species, so a single tilted plane leaves visible gaps.
function latitude(head,y) {
  let lo=cy-ry,hi=cy+ry
  for(let i=0;i<14;i++){
    const mid=(lo+hi)/2
    if(cheek(head,0,mid).y<y)lo=mid
    else hi=mid
  }
  return (lo+hi)*.5
}
function facePoint(head,x,y) {
  const z=latitude(head,y)
  const edge=cheek(head,PI/2,z)
  const a=Math.asin(signed(T.MathUtils.clamp(x/edge.x,-1,1),1/.93))
  return cheek(head,a,z)
}
// Physical rims, nose and surface ink use a common origin. The Y axis
// in the canvas points down, so the raised pupil sits above this line.
const faceCenter=head=>head==='Cat'?1.682:head==='Squirrel'?1.768:1.711
function readingGlasses(r,fine) {
  const shape=frames[r.hat]
  const p=new Piece(), frame=paint(shape?.color ?? '#45302c')
  const y=faceCenter(r.head)+(r.head==='Human'?(shape?.003:.049):.022)+r.fit*.022
  const lift=(x,h,space=.016)=>{
    const point=facePoint(r.head,x,h)
    point.z+=space*(1+1.86*x*x)
    return point.toArray()
  }
  const lensX=x=>r.head==='Squirrel'?.246+.91*(x-.246):x
  for(const s of sides){
    const ring=t=>lift(s*.246+.148*sin(t),y+.149*cos(t))
    const map=([x,h])=>lift(s*lensX(x),y+h,.023)
    if(shape){
      const radius=fine?.016:.019, rim=shape.rim.map(map)
      p.line(rim,frame,radius,60)
      if(r.hat==='Star frames')for(let i=0;i<rim.length-1;i+=2)p.ball(rim[i],[radius,radius,radius],frame,8,6)
    }else p.line(Array.from({length:33},(_,j)=>ring(j*tau/32)),frame,fine?.009:.0123,48)
    const hinge=shape?map(shape.hinge):ring(s*(PI/2-.13))
    const arc=[hinge]
    if(r.head!=='Human'){
      const cat=r.head==='Cat'
      // Follow the skull from hinge to ear in one arc. Interpolating
      // world-space positions here cuts into the cheek as fit changes.
      const edge=cheek(r.head,PI/2,latitude(r.head,hinge[1]))
      const start=Math.asin(pow(abs(hinge[0])/edge.x,1/.93))
      for(let i=1;i<=18;i++){
        const t=i/18
        const a=T.MathUtils.lerp(start,cat?1.697:1.767,t)
        // Hook around a cat's ear, or tuck into the squirrel's cheek fur.
        const h=cat?T.MathUtils.lerp(hinge[1],1.966,t*(.074+.926*t*t)):hinge[1]+.052*t
        const pt=cheek(r.head,a,latitude(r.head,h))
        const reach=cat?.006-.029*T.MathUtils.smoothstep(t,.82,1):.008-.012*t*t
        arc.push([s*(pt.x+reach*sin(a)),pt.y,pt.z+reach*cos(a)])
      }
      if(cat)arc.push([s*.32,2.011,-.044])
    }else{
      for(let i=1;i<=5;i++){
        const t=i/5
        arc.push(lift(s*T.MathUtils.lerp(abs(hinge[0]),.489,t),hinge[1]+.02*t,.016-.014*t))
      }
      const end=arc.at(-1)
      arc.push([s*.5,y+.032,end[2]-.076],[s*.468,y+.005,.036])
    }
    p.line(arc,r.head==='Squirrel'&&!shape?paint('#925834'):frame,r.head==='Squirrel'?.0078:.009,21)
    p.ball(hinge,[.015,.016,.017],brass)
  }
  p.line(Array.from({length:9},(_,j)=>{
    const t=j/4-1
    if(shape)return lift(lensX(shape.bridge[0])*t,y+shape.bridge[1]+.029*(1-t*t),.023)
    return lift(.096*t,y+.044-.018*t*t,.02)
  }),frame,shape?.014:.009,12)
  return p
}

function headShape(r,skin,fine){
  const p=new Piece(), human=r.head==='Human'
  const columns=fine?96:48,rows=fine?56:28
  p.rings(columns,rows,(a,t)=>{
    const y=cy+ry*sin(PI*(t-.5)),pt=cheek(r.head,a,y)
    if(human && r.style==='Fringe') {
      // Tuck the covered scalp into the nape behind the ear. A full-size
      // cheek here broke through the underside of the short side locks.
      const tuck=T.MathUtils.smoothstep(-pt.z,.024,.135)*T.MathUtils.smoothstep(pt.y,1.329,1.428)
      pt.x*=1-.132*tuck
      pt.z*=1-.073*tuck
    }
    const {x}=pt
    const coat=skin
    const blush=Math.exp(-(((abs(x)-.347)/.079)**2+((y-1.559)/.046)**2))*max(0,cos(a))
    const angle=a>PI?a-tau:a
    const overhang=!human || r.style==='None' ? 0 :
      r.style==='Fringe' ? T.MathUtils.smoothstep(y,fringeEdge(angle+.034)-.104,fringeEdge(angle+.034)+.026) :
      T.MathUtils.smoothstep(y,hairline(r.style,angle)-.093,hairline(r.style,angle)+.026)
    const shadow=overhang*(1-T.MathUtils.smoothstep(abs(angle),.9,1.38))
    p.add(pt,coat,1-.065*max(0,(y-1.86)/.38)-.035*max(0,(1.43-y)/.15)-.32*shadow)
    const i=p.colors.length
    p.colors[i-3]*=1-.133*blush
    p.colors[i-2]*=1-.423*blush
    p.colors[i-1]*=1-.492*blush
  })
  // The truncated polar rings keep the cheek normals stable. Close each
  // with a fan so a turned head never shows the background through the fur.
  for(const upper of [false,true]){
    const hub=p.dye.length,start=upper?rows*columns:0
    const tip=cheek(r.head,0,cy+(upper?ry:-ry))
    p.add(new T.Vector3(0,tip.y,0),skin,upper?.93:.965)
    for(let i=0;i<columns;i++){
      const left=start+i,right=start+(i+1)%columns
      if(upper)p.indices.push(left,right,hub)
      else p.indices.push(right,left,hub)
    }
  }
  if(human)for(const s of sides){
    // The long cuts fall over the ear. Keep it under the side panel
    // so a small patch of skin never punctures the outside of the hair.
    const covered=r.style==='Bob'||r.style==='Waves'
    p.ball([(covered?.44:.503)*s,1.629,.012],covered?[.071,.114,.078]:[.126,.131,.111],skin,24,16,.18*s)
  }
  return p
}

// Eight expressions share one texture. Switching frames never redraws the
// canvas or allocates GPU resources during a performance.
function features(r,rig,fine,material,own){
  const inkLook={...r,small:!fine,hat:'None',nose:r.head==='Human'&&r.nose==='Flat D'||r.head==='Squirrel'&&r.nose==='Oval'?null:r.nose}
  const tiles=[['rest',r.head==='Human'&&r.eyeset==='Round'?1.27:0],['shut',0],['joy',0],['gasp',0],['peek',0],['rest',-2.4],['rest',2.4],['peek',-2]]
  const unit=fine?512:192, canvas=document.createElement('canvas')
  canvas.width=unit*4;canvas.height=unit*2
  const c=canvas.getContext('2d')
  tiles.forEach(([state,gaze],i)=>{
    c.setTransform(unit/100,0,0,unit/100,unit*(i%4),unit*(i>>2))
    facePrint(c,inkLook,state,gaze)
  })
  const map=own(new T.CanvasTexture(canvas))
  map.colorSpace=T.SRGBColorSpace
  material.defines={...material.defines,FACE_ATLAS:1}
  const tile=new T.Vector3(0,1,faceCenter(r.head))
  material.uniforms.features={value:map}
  material.uniforms.tile={value:tile}
  rig.print=(i=0)=>tile.set(i%4,i<4?1:0,tile.z)
}

// Center a fan of quads on the whorl behind the crown. Each lock rolls over
// an inset fold before the next course starts. One surface from the scalp
// to the tips keeps the part editable when the mesh is exported.
function brushedFringe(p,dye,fine) {
  const {lerp,smoothstep}=T.MathUtils
  const count=fine?224:112, pivot=.483
  const spread=[.746,.699,.674,.633,.643,.718]
  const lift=[.049,.038,.032,.018,.031,.035]
  const taper=[.022,.04,.035,.032,.028,.025,.014,.013,.018,.022,.03,.031,.039,.041]
  const reach=[1.379,1.064,1.246,1.358,1.268,1.132,1.101,1.163,1.126,1.127,1.281,1.361,1.245,1.017]
  const paths=[]
  // Roll the fringe under at the hairline and follow the arch of the
  // exposed ear. The center part is intentionally a little off center.
  function edge(a) {
    const u=abs(a)
    if(u<1.175)return lerp(fringeEdge(a),1.81,smoothstep(u,1.036,1.178))
    if(u<1.293)return lerp(1.812,1.681,pow((u-1.175)/.118,1.28))
    if(u<1.538)return 1.681+.09*sin((u-1.293)*6.411)
    // Behind the top of the ear the hair drops quickly, then follows the
    // curve of the neck. Let the lower edge finish in fine uneven points.
    return 1.771-.399*smoothstep(u,1.628,1.893)-.036*smoothstep(u,1.905,2.218)+.002*sin(a*5+.3)+.005*abs(sin(a*8.5))
  }
  // Angle about the comb, distance from the whorl.
  function ray(a,q) {
    const x=sin(a)*sin(q),y=cos(a)*sin(q),z=cos(q)
    return new T.Vector3(x,cos(pivot)*y+sin(pivot)*z,sin(pivot)*y-cos(pivot)*z)
  }
  function tooth(a,list,height) {
    const k=(a+.021)*list.length/tau,step=Math.round(k)
    const i=(step+list.length)%list.length
    const u=abs(k-step)*2
    // Keep the upper plane continuous between locks. The curve drops
    // sharply underneath the tip and fades into the scalp on both sides.
    const curl=1-smoothstep(u,0,.99)
    // Broad shoulders turn into a much narrower tip under their own
    // weight. The crown and the lower tufts have different falloff.
    const point=1-pow(u,list===spread ? (i===0?1.49:i===3?1.21:1.016) : 1.035)
    const tip=list[i]
    const root=(list[(i+1)%list.length]+list[(i+list.length-1)%list.length]+2*tip)*.25-(list===spread?.267:.209)
    // Narrow the undercut down each side of a lock. A constant step
    // across every tip makes two raised ridges above the temples.
    const tipWidth=list===spread ? (i%3===0 ? 1.27 : .97) : 1.185
    const thickness=.083*point + .917*pow(curl,tipWidth)
    return [lerp(root,tip,point),height[i]*thickness,thickness]
  }
  function position(direction,lift) {
    const {x,y,z}=direction
    const power=pow(max(.0001,1-y*y),-.065-.025*smoothstep(y,.42,.82))
    const temple=.016*smoothstep(abs(x),.68,.887)*(1-smoothstep(y,-.12,.32))*smoothstep(z,.015,.313)
    const nape=smoothstep(-z,.078,.5)*smoothstep(-y,.15,.704)
    const jaw=smoothstep(-y,.67,.806)*smoothstep(-z,.047,.216)
    return new T.Vector3(
      (.52+lift+temple-.05*nape-.051*jaw+.009*(1-smoothstep(y,-.06,.49))+.023*smoothstep(y,.001,.36))*x*power,
      1.78+(.523+lift)*y+.005*smoothstep(-y,.32,.75)*nape+.008*jaw,
      (.531+lift+temple+.013*Math.max(z,0))*z*power-.02+.046*nape+.011*smoothstep(-z,.58,.85)
    )
  }
  for(let i=0;i<count;i++){
    const a=tau*i/count,b=a>PI?a-tau:a
    const track=[]
    const [q,h,v]=tooth(a-.023*sin(2*a)-.066*sin(3*a)+.112*sin(a)+.021*cos(3*a+.4),spread,lift)
    const back=smoothstep(abs(b),2.27,3.12)
    const [outer,d,toe]=tooth(a+.009+back*.21+.026*sin(4*a-.27)*back-.172*sin(2*a)*(1-smoothstep(abs(b),.604,1.275)),reach,taper)
    const w=pow(toe,2.13)*smoothstep(d,.002,.018)
    const bend=.022*sin(4*b+.51)+.028*cos(3*b)-.019+.039*sin(2*b-.13)
    // The locks leave the whorl radially, then comb down towards the
    // nape. Let the lower row continue past the end of the first.
    const fall=.012*sin(b)+(.057*sin(b)+.043*sin(2*b-.312))*(1-smoothstep(abs(b),.37,1.02))
    const section=(s,angle,rise,shade=1)=>{
      // Give the crown a continuous ridge through the part. The shorter
      // flanking locks flatten as they meet that raised center.
      const mid=sin(angle)*sin(s)
      const ridge=.013*Math.exp(-((mid/.16)**2))*Math.exp(-((s/.477)**2))
      track.push([position(ray(angle,s),rise+ridge),shade])
    }
    for(let j=1;j<=(fine?9:6);j++){
      const u=j/(fine?9:6)
      const length=lerp(.364,q,u)
      const t=smoothstep(u,0,1)
      section(u*length,b+bend-(.119+.039*sin(3*b))*(1-t),h*pow(smoothstep(u,.29,1),1.53)*.93,1.+.13*t*v)
    }
    const az=b+bend
    const fringe=v*v*v*smoothstep(h,.001,.018)
    section(q+.006+.027*fringe,az,h,1.)
    section(q+.064-.049*fringe,az,h*.37,1.-.15*fringe)
    section(q+.109-.071*fringe,az,.00004,1.-.14*fringe)
    const n=fine?6:4
    for(let j=1;j<=n;j++){
      const u=j/n
      section(lerp(q+.109-.071*fringe,outer,u),az+fall*u,d*.891*pow(u,1.49),1.+.165*u*toe)
    }
    section(outer+.004+.056*w,az+fall,d*1.013,1.-.02*w)
    section(outer+.037-.035*w,az+fall,d*.27,1.-.263*w)
    const base=ray(az+fall,outer-.049*w+.068)
    track.push([position(base,0),.98-.34*w])
    // Remap equal angles on the back of the dome onto the temples.
    const u=abs(b)
    const phi=Math.sign(b)*(u<.82?u*1.13:u<1.54?lerp(.9266,1.549,(u-.82)/.72):
      u<2.36?lerp(1.549,2.022,(u-1.54)/.82):lerp(2.022,PI,(u-2.36)/(PI-2.36)))
    const low=Math.asin(T.MathUtils.clamp((edge(phi)-1.78)/.517,-.994,.994))
    const sideburn=.028*Math.exp(-(((abs(phi)-1.304)*8.)**2))
    const edgeAngle=phi+Math.sign(phi)*(.015*Math.exp(-(((abs(phi)-1.148)*9.)**2))-sideburn-.062*Math.exp(-(((abs(phi)-1.895)*8.)**2)))
    const end=new T.Vector3(sin(edgeAngle)*cos(low),sin(low),cos(edgeAngle)*cos(low))
    // Roll two side locks forward over the temple, along the hairline.
    // The longer top one and the shorter lower one overlap the brow
    // without reaching the cut itself. Between them the lip disappears.
    // The temple locks turn on a smooth arc above the fringe. Following
    // every notch here folds the preceding strip back through the crown.
    const arch=lerp(.662,.105,smoothstep(abs(phi),1.022,1.25))
    const plane=lerp(arch,low+.05+sideburn*.24,smoothstep(abs(phi),1.196,1.318))
    const guide=new T.Vector3(sin(edgeAngle)*cos(plane),sin(plane),cos(edgeAngle)*cos(plane))
    const lock=(axis,width)=>max(0,1-abs(b-axis)/width)
    const tuft=lock(.493,.247)+lock(-.512,.263)
    const side=lock(.864,.215)+lock(-.878,.208)
    const tip=.282+.22*tuft+.319*side
    const volume=(.046*tuft+.034*side)*(.97+.068*sin(6*b))
    const light=tuft+side
    const flow=(t,h,c)=>{
      const dir=base.clone().lerp(guide,t).normalize()
      track.push([position(dir,h+t*(.003+.002*cos(11*phi-.12*t))),c])
    }
    const steps=fine?5:3
    for(let j=1;j<steps;j++){
      const t=j/steps
      flow(t*tip,volume*t*t,.984+.033*t)
    }
    flow(tip+.073*light,volume,1.)
    flow(tip+.021,.07*volume,.96-.36*light)
    for(let j=1;j<=steps;j++){
      const t=j/steps
      flow(lerp(tip+.021,1,t),0,.957-.059*t-.194*light*(1-t)**3)
    }
    track.push([position(end,.003+.002*cos(11*phi-.12)),.898])
    const rolled=position(end,-.003).lerp(new T.Vector3(0,1.79,0),.013)
    track.push([rolled,.77])
    const lip=rolled.clone().lerp(new T.Vector3(0,1.79,0),.175)
    track.push([lip,.68])
    paths.push(track)
  }
  const rows=paths[0].length
  p.add(position(ray(0,0),.013),dye)
  for(let j=0;j<rows;j++){
    for(let i=0;i<count;i++){
      const [point,shade]=paths[i][j]
      p.add(point,dye,shade)
      const x=1+j*count+i,y=1+j*count+(i+1)%count
      if(!j)p.indices.push(0,x,y)
      else p.indices.push(x-count,x,y,y,y-count,x-count)
    }
  }
  const hub=p.dye.length
  p.add(new T.Vector3(0,1.79,0),dye,.58)
  for(let i=0;i<count;i++)p.indices.push(hub,hub-count+(i+1)%count,hub-count+i)
  return p
}

function crown(r,fine){
  const p=new Piece(),dye=paint(strands[r.hair])
  const cut=r.style
  if(cut==='Fringe')return brushedFringe(p,dye,fine)
  return haircut(p,r,dye,fine)
}

// Continue the head's tangent and markings onto the base of a movable ear.
// The skull is a superellipse in plan. Solve its section at each row to
// bury the lower rim and let the back grow out of the cheek without a ledge.
function joinEar(shell,joint) {
  const geometry=shell.geometry
  const {position,normal}=geometry.attributes
  const v=new T.Vector3(), n=new T.Vector3()
  const blend=new Float32Array(position.count)
  const power=2/.93
  for(let k=0;k<position.count;k++){
    v.fromBufferAttribute(position,k).add(joint.position)
    if(v.y>2.165)continue
    let lo=cy-ry,hi=cy+ry
    for(let j=0;j<12;j++){
      const mid=(lo+hi)*.5
      if(cheek('Cat',0,mid).y<v.y)lo=mid
      else hi=mid
    }
    const w=cheek('Cat',PI/2,lo).x, d=-cheek('Cat',PI,lo).z
    const distance=pow(pow(abs(v.x)/w,power)+pow(abs(v.z)/d,power),1/power)
    const inset=1-T.MathUtils.smoothstep(v.y,1.846,2.042)
    const bearing=1-T.MathUtils.smoothstep(v.y,1.965,2.165)
    const r=distance*(1-.176*inset)
    const factor=1-.176*inset-.045*bearing*Math.tanh((r-1)*6)
    v.x*=factor; v.z*=factor
    const fade=bearing*(1-T.MathUtils.smoothstep(r,.979,1.186))
    const groove=1-T.MathUtils.smoothstep(v.z,-.038,.033)
    blend[k]=fade*groove
    n.set(signed(v.x/w,power-1),1.29*(v.y-1.692)/.436,signed(v.z/d,power-1)).normalize()
    const out=new T.Vector3().fromBufferAttribute(normal,k)
    out.lerp(n,blend[k]).normalize()
    normal.setXYZ(k,out.x,out.y,out.z)
    v.sub(joint.position)
    position.setXYZ(k,v.x,v.y,v.z)
  }
  geometry.setAttribute('rootBlend',new T.BufferAttribute(blend,1))
  geometry.computeBoundingBox()
  shell.material.defines={EAR_ROOT:1}
  shell.material.uniforms.offset={value:joint.position}
}

function ear(r,skin,s){
  const p=new Piece()
  const tint=r.markings==='Blue point'?paint('#5492d0'):r.markings==='Calico'?(s===-1?paint('#3d3234'):paint('#d86e36')):skin
  const inside=paint(r.markings==='Blue point'?'#ff995c':'#fa8c87')
  if(r.ears==='Round'){
    // An inset cup on a broad, flattened outer rim.
    const rows=[[.001,-.099],[.103,-.086],[.159,-.053],[.182,-.014],[.185,.025],[.179,.051],[.154,.067],[.138,.071],[.124,.067],[.105,.048],[.092,.035],[.038,.026],[.001,.022]]
    p.rings(32,rows.length-1,(a,t,j)=>{
      const [rad,z]=rows[j]
      p.add(new T.Vector3(sin(a)*rad,.073+cos(a)*rad,z),j>=9?inside:tint,.72+.3*sin(t*PI))
    },true)
  }else{
    const h=r.ears==='Fold'?.493:r.ears==='Tuft'?.761:.645
    // A full back tapers to a shallow triangle. The forward rim rolls
    // behind the skull at the foot of the ear, even during an ear flick.
    const points=[
      [-1,0],[-.93,.19],[-.82,.28],[-.74,.264],[-.65,.13],[-.52,.087],
      [-.26,.046],[0,.036],[.26,.046],[.52,.087],[.65,.13],[.74,.264],
      [.82,.28],[.93,.19],[1,0],[.954,-.289],[.834,-.534],[.642,-.737],
      [.386,-.871],[0,-.914],[-.386,-.871],[-.642,-.737],[-.834,-.534],[-.954,-.289],
    ]
    p.rings(points.length,32,(a,t,j)=>{
      const i=Math.round(a*points.length/tau)
      const [x,z]=points[i]
      const u=T.MathUtils.clamp((t-.167)/.833,0,1)
      const y=-.237+(h+.237)*t-.009*max(0,(t-.965)/.035)**2
      const tip=(r.ears==='Fold'?.162:.015)*(t*t)
      const tipRound=1.-T.MathUtils.smoothstep(t,.951,1)
      const w=(.233*pow(1-u,1.014)+.008*tipRound+.002+.007*T.MathUtils.smoothstep(t,.82,.972))*(.3+.7*T.MathUtils.smoothstep(t,.022,.179))
      // The rim keeps a fixed thickness, even near the tip. Move the
      // two lip vertices onto the cut line instead of quantising the cup
      // in rings, which made a jagged spot at the inner apex.
      const opening=max(.002, .201*(1-t)-.034)
      const rim=min(opening,.632*w)
      const bowl=i>=5&&i<=9&&j>=6&&opening>.003
      const dx=abs(i-7)
      const xPos=dx<=2?Math.sign(x)*dx*.5*rim:
        dx===3?Math.sign(x)*min(.708*w,rim+.006):x*w
      const bend=.047*(1-u)**2+.048*u
      const depth=(1.235+.192*(1-u))*w
      const ao=(.86+.14*T.MathUtils.smoothstep(t,.14,.56))*
        (bowl?1.13-.48*(dx*.5)**2-.23*T.MathUtils.smoothstep(t,.57,.84):1)
      p.add(new T.Vector3(xPos+s*(tip-.039*(1-T.MathUtils.smoothstep(t,0,.19))),y,z*depth+bend-.04),bowl?inside:tint,ao)
    })
  }
  return p
}
// A cat's tail bends along its length, independent of the hip joint.
// Moving the tip in a straight line would shorten the stripes in a curl.
// Integrate a unit tangent instead, sweeping circular sections through it.
function catTail(r,skin,rig,fine){
  const p=new Piece(),steps=fine?40:24,columns=fine?16:10,cap=5
  const count=steps+cap
  const umber=paint('#df863e')
  const calico=r.markings==='Calico'
  const point=r.markings==='Blue point', blue=paint('#518bd0'), stripe=paint('#829ee6')
  const distance=.839, radius=.0465
  p.rings(columns,count,(a,t,j)=>{
    const u=min(1,j/steps)
    const ring=r.tail==='Ringed'
      ? point ? (u<.84&&u*3.2%1<.35?stripe:blue) : (u*4%1<.44||u>.81?coffee:skin)
      : (u>.774?coffee:u>.457?umber:calico?milk:skin)
    p.add(new T.Vector3(),ring)
  })
  function bend(curl,out){
    let x=0,y=0,z=0
    for(let j=0;j<=count;j++){
      const u=min(j/steps,1)
      const arc=max(0,(j-steps)/cap)*PI/2
      const swing=T.MathUtils.smoothstep(u,.015,.796)
      const tip=T.MathUtils.smoothstep(u,.641,1)
      const horizontal=curl*(.265+(calico?1.471:1.395)*swing+.135*sin(PI*u)-.58*tip)
      const tilt=.39+curl*(-.287+1.07*swing-.614*tip)
      const start=j===0?0:j<=steps?distance/steps:radius*(sin(arc)-sin(arc-PI/(2*cap)))
      const hx=sin(horizontal),hz=cos(horizontal),ty=sin(tilt),th=cos(tilt)
      x+=hx*th*start
      y+=ty*start
      z-=hz*th*start
      const width=radius*max(.005,cos(arc))
      for(let i=0;i<columns;i++){
        const q=i*tau/columns,side=sin(q)*width,up=cos(q)*width
        const k=(j*columns+i)*3
        out[k]=x+hz*side-hx*ty*up
        out[k+1]=y+th*up
        out[k+2]=z+hx*side+hz*ty*up
      }
    }
  }
  bend(1,p.positions)
  let last=1
  rig.curlTail=(amount=1)=>{
    const curl=T.MathUtils.clamp(amount,0,1.25)
    if(last===curl)return
    last=curl
    const g=rig.tail.children[0].geometry
    const attr=g.attributes.position
    bend(curl,attr.array)
    attr.needsUpdate=true
    g.computeVertexNormals()
    g.computeBoundingSphere()
    g.computeBoundingBox()
  }
  rig.bindTail=()=>rig.curlTail(0)
  return p
}

function tail(r,skin,rig,fine){
  if(r.head==='Cat'&&r.tail!=='Short')return catTail(r,skin,rig,fine)
  const p=new Piece()
  if(r.tail==='Curl'){
    // Sweep a single, uninterrupted surface from the sacrum into the curl.
    // Ring depth and height are independent because Tiny has a short torso.
    const stations=[
      [-.14,0,.002,.002], [.021,0,.068,.10], [.16,.005,.086,.129],
      [.286,.023,.109,.164], [.396,.045,.158,.258], [.496,.07,.242,.432],
      [.649,.087,.337,.593], [.832,.099,.377,.643], [1.019,.108,.356,.61],
      [1.166,.115,.288,.504], [1.265,.119,.219,.361], [1.325,.124,.124,.216],
      [1.347,.125,.059,.097], [1.353,.125,.001,.001],
    ]
    const path=new T.CatmullRomCurve3(stations.map(([d,h,w])=>new T.Vector3(d,h,w)))
    const profile=new T.CatmullRomCurve3(stations.map(([d,h,,r])=>new T.Vector3(d,h,r)))
    p.rings(32,46,(a,t)=>{
      const {x:d,y:h,z:w}=path.getPoint(t)
      const off=w*sin(a),y=h+cos(a)*profile.getPoint(t).z
      p.add(new T.Vector3(off,y,-d),skin,.78+.22*T.MathUtils.smoothstep(t,0,.51))
    })
    return p
  }
  const path=r.tail==='Short'?[[0,0,0,.094],[.283,-.091,-.126,.122],[.49,.088,-.17,.149],[.59,.207,-.19,.036]]:
   [[0,0,0,.081],[.308,-.196,-.19,.083],[.576,-.18,-.22,.091],[.723,.094,-.205,.091],[.864,.23,-.188,.073],[.918,.229,-.176,.003]]
  if(r.tail==='Plume')for(const q of path)q[3]*=.93
  const steps=r.tail==='Short'?28:80
  p.sweep(path,skin,18,steps)
  for(let row=0;row<=steps;row++){
    const j=42*row/steps
    const band=r.tail==='Ringed'?(j%10.7<4.8||j>=30.5?coffee:skin):r.tail==='Short'||r.markings==='Calico'?(j>33?coffee:j>18?paint('#df863e'):milk):j>=34?milk:j>=30?paint('#df7940'):skin
    for(let i=0;i<18;i++){
      band.rgb.toArray(p.colors,3*(18*row+i))
    }
  }
  return p
}

function shirt(r,skin,fabric){
  const p=new Piece(),hood=r.outfit==='Hoodie',vest=r.outfit==='Vest',sport=r.outfit==='Singlet'
  const tuck=sport&&r.head==='Human'
  const lower=tuck
    ? [[.445,.214,.104],[.544,.25,.136],[.608,.286,.171],[.659,.301,.196],
       [.693,.311,.211],[.723,.321,.223],[.755,.324,.229],[.787,.322,.232],
       [.828,.318,.232],[.929,.304,.222]]
    : [[.602,.222,.145],[.614,.319,.22],[.653,.336,.229],[.772,.323,.23],[.929,.296,.216]]
  const chest=[...lower,[1.105,.258,.183],[1.146,.25,.178],[1.178,.235,.164],
    [1.209,.194,.147],[1.244,.149,.109],[1.25,.001,.001]]
  const power=.86
  if(sport){
    // Lower the front of the armhole yoke into the binding. A flat
    // last row showed as a second red collar inside the black trim.
    p.rings(32,chest.length-1,(a,t,j)=>{
      const [y,w,d]=chest[j]
      const scoop=.057*max(0,cos(a))**3*T.MathUtils.smoothstep(y,1.114,1.245)
      p.add(new T.Vector3(w*signed(sin(a),power),y-scoop,d*signed(cos(a),power)),fabric)
    })
  }else p.loft(chest,fabric,power,vest||r.outfit==='Shirt'?40:20)

  // Fit the trim to the same cross sections as the shell before draping
  // them together. The shoulder roll is much steeper than the chest.
  function section(y) {
    const i=chest.findIndex(row=>row[0]>=y)
    const [base,x,z]=chest[i-1], [next,w,d]=chest[i]
    const t=(y-base)/(next-base)
    return [x+(w-x)*t,z+(d-z)*t]
  }
  function front(x,y,lift=0){
    const [w,d]=section(y)
    return [x,y,lift+d*pow(max(0,1-pow(abs(x)/w,2/power)),power/2)]
  }
  const neck=[[1.178,.164,.129],[1.242,.135,.12],[1.278,.111,.107],[1.345,.147,.13],[1.427,.156,.14]]
  if(vest&&r.head!=='Human'){
    // Continue the cream bib up under the chin. Let the coat show at
    // the back where the facing turns over each shoulder.
    p.rings(32,neck.length-1,(a,t,j)=>{
      const [y,w,d]=neck[j]
      const bib=skin.rgb.clone().lerp(milk.rgb,T.MathUtils.smoothstep(cos(a),-.22,.23))
      p.add(new T.Vector3(w*sin(a),y,d*cos(a)),{rgb:bib},.87+t*.1)
    })
  }else p.loft(neck,skin)
  if(hood)p.loft([[1.166,.215,.177],[1.201,.214,.162],[1.245,.147,.119]],milk)
  if(!tuck)p.loft([[.613,.303,.217,0,0,.57],[.619,.335,.229],[.642,.337,.232],[.669,.336,.232],[.678,.332,.229]],sport?charcoal:fabric,.92,32)
  if(hood)p.ball([0,1.155,-.103],[.337,.172,.197],fabric)
  if(sport){
    const edging=paint(r.color==='Ring red'?'#151416':'#534d53')
    // Ribbed binding turns down in the front and rises behind the neck.
    const binding=[[1.206,.188,.142],[1.212,.194,.151],[1.229,.175,.144],
      [1.238,.153,.13],[1.242,.125,.112],[1.207,.117,.105]]
    p.rings(32,binding.length-1,(a,t,j)=>{
      const [y,w,d]=binding[j]
      const low=max(0,cos(a))**3
      p.add(new T.Vector3(w*sin(a),y-.056*low,(d+.02*low)*cos(a)),edging,.72+.29*sin(PI*t))
    })
    // Tuck the singlet inside the waistband.
    for(let i=0;i<p.positions.length;i+=3){
      const y=p.positions[i+1]
      const k=T.MathUtils.smoothstep(y,.64,1.16)
      const collar=T.MathUtils.smoothstep(y,1.224,1.285)
      const gather=tuck?Math.exp(-(((y-.721)*13)**2)):0
      const angle=Math.atan2(p.positions[i],p.positions[i+2])
      const wrinkles=.027*gather*(sin(angle*7+.27)+.32*sin(angle*11))
      const ease=r.bottoms==='Muay Thai'?.08*(1-T.MathUtils.smoothstep(y,.72,1.02)):0
      p.positions[i]*=.744+.079*k-.134*collar+wrinkles+ease
      p.positions[i+2]*=.81+.139*k-.118*collar+wrinkles+ease
      p.positions[i+1]+=.012*gather*cos(4*angle+.6)
    }
  }else if(vest){
    const trim={rgb:fabric.rgb.clone().multiplyScalar(.57)}
    const limit=.158
    const vee=x=>.93+1.05*x+2.47*x*x
    const start=vee(limit)
    const azimuth=Math.asin(pow(limit/section(start)[0],1/power))
    // Turn the ribbing up over the shoulder and ease it down the back
    // without a jump where the front V meets the shoulder.
    function binding(side,drop,lift){
      const path=[]
      for(let i=0;i<=16;i++){
        const x=limit*i/16
        path.push(front(side*x,vee(x)-drop,lift))
      }
      for(let i=1;i<=32;i++){
        const a=azimuth+(PI-azimuth)*i/32
        const y=start+.056*(1-Math.exp(-4.6*(a-azimuth)))-drop
        const [w,d]=section(y)
        path.push([side*(w+lift)*signed(sin(a),power),y,(d+lift)*signed(cos(a),power)])
      }
      return path
    }
    for(const s of sides){
      p.line(binding(s,0,.002),trim,.012,52)
      p.line(binding(s,.014,.005),paint('#e2ba7d'),.0047,52)
    }
    for(const y of [.89,.801,.712])p.ball(front(0,y,.003),[.023,.023,.011],brass,16,10)
  }else if(r.outfit==='Shirt'){
    const fold={rgb:fabric.rgb.clone().multiplyScalar(.68)}
    // Narrow rolled edges on both sides. The back of each piece tucks
    // into the shirt, with a little extra lift along the open edge.
    function facing(rows,side,ink,lift){
      p.rings(24,rows.length-1,(a,t,j)=>{
        const [y,inside,outside]=rows[j]
        const u=.5+.5*signed(sin(a),.62)
        const x=side*(inside+(outside-inside)*u)
        const rise=lift*(.96-.43*t)
        const z=rise*signed(cos(a),.38)+.001
        p.add(new T.Vector3(...front(x,y,z)),ink,.86+.14*cos(a))
      },side<0)
    }
    const lapel=[[1.069,.099,.105],[1.081,.084,.118],[1.147,.023,.182],
      [1.164,.012,.174],[1.207,.034,.145],[1.231,.061,.119],[1.235,.071,.107]]
    for(const side of sides)facing(lapel,side,fold,.016)
    for(const y of [.828,.929,1.03,1.128])p.ball(front(0,y,.003),[.019,.019,.01],milk)
    facing([[.883,.134,.151],[.916,.078,.207],[1.016,.076,.206],[1.029,.076,.206]],1,fold,.011)
    const edge=Array.from({length:10},(_,i)=>front(.078+.014*i,1.018,.009))
    p.line(edge,milk,.006,12)
    p.line([front(.155,1.024,.003),front(.17,1.097,.009)],brass,.011,6)
    p.line([front(.17,1.095,.009),front(.174,1.114,.009)],coral,.012,3)
  }else if(r.outfit==='Sweater'){
    p.loft([[1.19,.212,.149],[1.203,.226,.17],[1.223,.208,.164],[1.241,.169,.131],[1.248,.146,.123]],{rgb:fabric.rgb.clone().multiplyScalar(.87)},.965,30)
  }else if(hood){
    p.loft([[.813,.321,.217],[.894,.312,.211]],milk,.83)
  }else{
    p.loft([[1.112,.263,.195,0,0,.75],[1.123,.275,.199],[1.16,.268,.195],[1.215,.231,.163],[1.229,.166,.144]],fabric,.87,24)
    p.loft([[1.161,.265,.197],[1.174,.263,.193]],milk,.89,28)
  }
  return p
}

// Taper the waist and let the hem stand off the hips. Warp every stitch
// and the facings with the shell, so the folds survive a full turn.
function drape(piece,tailored=false) {
  const pos=piece.positions
  for(let i=0;i<pos.length;i+=3) {
    const x=pos[i],y=pos[i+1],z=pos[i+2]
    const hem=1-T.MathUtils.smoothstep(y,.62,1.12)
    const waist=Math.exp(-(((y-.955)*6.8)**2))
    const fold=sin(7*Math.atan2(z*1.4,x)+y*2.12)
    const free=1-.64*T.MathUtils.smoothstep(z,.076,.192)
    const ripple=(tailored?.01:.004)*fold*free*hem
    pos[i]*=.999+(tailored?-.036:-.029)*hem-(tailored?.032:.014)*waist+ripple
    pos[i+1]+=hem*(tailored?.004:.002)*fold*free-.011*hem*z
    pos[i+2]*=1.01+(tailored?.012:.061)*hem-(tailored?.015:.037)*waist+ripple
  }
  return piece
}

export function resident(r,indoors=false,mono=false){
  const owned=[]
  const own=o=>{owned.push(o);return o}
  const toFace={value:new T.Matrix4()},toBody={value:new T.Matrix4()}
  let lastFrame=-1
  function updateOcclusion(renderer) {
    if(lastFrame===renderer.info.render.frame)return
    lastFrame=renderer.info.render.frame
    toFace.value.copy(face.matrixWorld).invert()
    toBody.value.copy(body.matrixWorld).invert()
  }
  const mat=finish(0)
  function group(parent,x=0,y=0,z=0){
    const g=new T.Group()
    g.position.set(x,y,z);parent?.add(g)
    return g
  }
  function attach(parent,src,material=mat){
    const g=own(src instanceof Piece?src.finish().g:src)
    g.userData.custom=true
    const mesh=new T.Mesh(g,material)
    if(material.uniforms?.occlusion?.value)mesh.onBeforeRender=updateOcclusion
    parent.add(mesh)
    return mesh
  }
  const human=r.head==='Human',cat=r.head==='Cat',glove=r.prop==='Gloves'
  const pawDye=r.markings==='Blue point'?paint('#548fce'):milk
  const skin=paint(human?complexions[r.skin]:coats[r.fur])
  // Exposed limbs use the scene's diffuse lighting. Match the window
  // bounce on the face without tinting the ink or the outfit.
  const exposed=human?{rgb:skin.rgb.clone().multiply(new T.Color(.876,.889,.806))}:skin
  const jacketOn=r.outfit==='Selvedge'
  const importedTop={'Denim jacket':'jacket','Farmer overalls':'overalls','Overall dress':'dress','Gumdrop dress':'gumdrop','Aran knit':'aran'}[r.outfit]
  const shoulderOrigin=shoulderFit(importedTop)
  const thai=r.bottoms==='Muay Thai', bib=r.bottoms==='Bib jeans'
  const painters=r.bottoms==="Painter's pants"
  const twill=jacketOn&&r.color==='Navy denim'&&!mono?jacketTwill(own):null
  const fabric=paint(fabrics[r.color]||{Selvedge:'#2e4273','Denim jacket':'#192545','Farmer overalls':'#374984','Overall dress':'#142c6d','Aran knit':'#1344a2',Singlet:'#2d2b35',Sweater:'#f7ddaa',Shirt:'#88bfc0',Hoodie:'#a75d42',Vest:'#638367'}[r.outfit])
  if(twill)fabric.dye='cloth'
  const base=group(),body=group(base),torso=group(body),hinge=group(base),face=group(hinge,0,-1.294)
  const [width,h]={Tiny:[.904,.825],Chunky:[1.1,.91],Tall:[.965,1.128]}[r.body]||[1,1]
  const height=r.stature*h/100*(cat?.765:human?1:.679),neck=(cat?1.242:human?1.278:1.255)*height
  body.scale.set(width*(cat?.847:human?1:.934),height,width*(cat?.84:human?1:.957)); hinge.position.y=neck
  const size=r.headSize/100
  hinge.scale.set(size*r.cheeks/100*(cat?1.021:human?.961:1.122),size*(cat?.987:human?1:1.057),size)
  const rig={base,body,torso,hinge,face,neck,height,recipe:r,personal:true,cat,village:true,modern:true,pose:r.pose,head:r.head,outfit:r.outfit,yaw:0,
    legs:[],calves:[],feet:[],arms:[],elbows:[],forearms:[],wrists:[],hands:[],palms:[],eyes:[],lids:[],rest:[],standing:[],ears:[]}
  // Clothes use standing model coordinates. Rotate them about the line
  // between the two hip joints, then take the head's origin from the moving
  // collar. The head keeps its own scale even on a short or wide body.
  rig.alignSpine=()=>{
    const hip=rig.legs[0].position.y
    torso.position.set(0,-hip,0).applyQuaternion(torso.quaternion)
    torso.position.y+=hip
    hinge.position.set(0,neck/height,0).applyQuaternion(torso.quaternion)
      .add(torso.position).multiply(body.scale).applyQuaternion(body.quaternion).add(body.position)
  }
  function finish(part){
    const m=own(porcelain(indoors,mono))
    m.uniforms.part.value=part
    if(![1,2,4,12,13].includes(part)){
      m.uniforms.toFace=toFace
      m.uniforms.toBody=toBody
      m.uniforms.occlusion.value=true
    }
    return m
  }
  const coatMat=finish(human||mono?1:4)
  coatMat.uniforms.fur.value.copy(skin.rgb)
  coatMat.uniforms.coat.value=['Plain','Tabby','Calico','Mask','Blaze','Blue point'].indexOf(r.markings)
  function plush(mesh) {
    // A single extra layer at portrait resolution. Distant models shade the
    // silhouette on the underlying surface alone.
    if(!indoors||human||mono)return
    const pile=own(mesh.material.clone())
    pile.defines={...mesh.material.defines,FLOSS:1}
    pile.transparent=true
    pile.depthWrite=false
    pile.uniforms.toFace=toFace
    pile.uniforms.toBody=toBody
    const rim=new T.Mesh(mesh.geometry,pile)
    rim.onBeforeRender=updateOcclusion
    mesh.add(rim)
  }
  const headMesh=attach(face,headShape(r,skin,indoors),coatMat)
  let crownSurface=headMesh
  const fiber=finish(8),seam=finish(10)
  const clothes=finish(jacketOn?3:r.outfit==='Sweater'?5:r.outfit==='Singlet'?6:r.outfit==='Vest'?9:7)
  if(r.style==='Fringe'&&r.head==='Squirrel'){
    // A patch of darker fur follows the head instead of sitting above it.
    // Keep the existing hair swatch available to the character maker.
    coatMat.defines={...coatMat.defines,FORELOCK:1}
    coatMat.uniforms.fringeDye={value:new T.Color(strands[r.hair])}
    coatMat.needsUpdate=true
  }else if(r.style!=='None')crownSurface=attach(face,crown(r,indoors),finish(2))
  plush(headMesh)
  // A shallow half disc retains the flat top of Niko's chosen nose. Round
  // only its leading edge so it still catches the key light in profile.
  if(human&&r.nose==='Flat D'){
    const nose=new Piece()
    const tint=paint('#ef7145')
    nose.rings(32,9,(a,t)=>{
      const angle=a<PI ? a : PI
      const w=a<=PI ? -cos(angle) : cos(a-PI)
      const h=a<=PI ? -sin(a) : 0
      const edge=1-.999*pow(t,7)
      const x=.056*w*edge, y=1.643+(.025+.05*h)*edge
      nose.add(new T.Vector3(x,y,.471+.063*t-.008*w*w),tint,.88+.12*t)
    })
    attach(face,nose,finish(13))
  }
  if(r.head==='Squirrel'&&r.nose==='Oval'){
    const button=new Piece()
    const h=faceCenter(r.head)-.08
    const surface=facePoint(r.head,0,h)
    button.ball([0,h,surface.z-.001],[.077,.034,.018],coffee,28,16)
    attach(face,button,finish(12))
  }
  if(!mono && typeof document!=='undefined')features(r,rig,indoors,coatMat,own)
  if(r.hat==='Glasses'||frames[r.hat])rig.glasses=attach(face,readingGlasses(r,indoors),finish(12))
  const throughCap = r.hat==='Track cap' && r.ears==='Round'
  const earBase=s=>new T.Vector3(
    s*(cat?.246:throughCap?.394:r.hat==='Track cap'?.237:.342),
    cat?2.005:throughCap?2.196+.008*r.fit:2.112,
    cat?-.033:-.074,
  )
  const ears=human?[]:sides.map(s=>({piece:ear(r,skin,s),base:earBase(s)}))
  const cap=headwear(r,indoors,ears.at(-1),crownSurface)
  if(cap.indices.length)rig.headwear=attach(face,cap,finish(12))
  if(r.detail==='Flower'){
    const {piece,anchor}=flowerPin(r,face.children.filter(m=>m.isMesh&&m!==rig.glasses))
    rig.pin=attach(face,piece,finish(12))
    rig.pin.userData.anchor=anchor
  }
  if(importedTop||jacketOn){
    const neckband=new Piece()
    neckband.loft([[1.177,.111,.099],[1.244,.107,.104],[1.294,.095,.096],[1.377,.136,.136]],skin)
    attach(torso,neckband)
  }
  function drapeHem(mesh){
    const previous=mesh.onBeforeRender
    const knees=new T.Vector2()
    mesh.material.defines.LOOSE_HEM=1
    mesh.material.uniforms.kneeLift={value:knees}
    mesh.onBeforeRender=function(...args){
      previous.apply(this,args)
      for(let i=0;i<2;i++){
        const bend=-rig.legs[i].rotation.x
        knees.setComponent(i,T.MathUtils.smoothstep(bend,.22,1.31))
      }
    }
  }
  if(importedTop){
    const material=mono?finish(0):garmentFinish(finish(20),own,importedTop,fabrics[r.color])
    rig.jacket=attach(torso,longSleeves(importedTop,!human),material)
    drapeGarment(rig.jacket,rig,importedTop)
    if(importedTop!=='jacket')drapeHem(rig.jacket)
    // The shirt is open from neck to waist. A fitted backing inside the
    // shoulders keeps the background out of the neckline from above.
    const inside=new Piece()
    const lining={rgb:fabric.rgb.clone().multiplyScalar(.47)}
    inside.loft([[1.068,.119,.119,0,-.004],[1.158,.164,.132,0,-.012],
      [1.201,.137,.111,0,-.02]],lining,1,24)
    inside.cap('top',24,[0,1.216,-.03],lining)
    rig.facing=attach(torso,inside)
  }else if(jacketOn){
    const shell=drape(denimJacket(fabric,indoors,human),true)
    if(human&&painters){
      // Cut a straighter side seam over the wide trousers. Spread the
      // attached panels and hardware with the shell, leaving the neck alone.
      for(let i=0;i<shell.positions.length;i+=3){
        const height=shell.positions[i+1]
        const ease=.124+.075*T.MathUtils.smoothstep(height,.655,.998)
        shell.positions[i]*=1+ease*(1-T.MathUtils.smoothstep(height,1.01,1.234))
      }
    }
    const coat=attach(torso,shell,clothes)
    if(twill)lineWithTwill(coat,shell,twill)
    if(!human){coat.scale.y=1.121;coat.position.y=-.153}
    else{coat.scale.set(.893,.89,.955);coat.position.y=.146}
  }else {
    if(r.outfit==='Singlet'&&r.color==='Ring red')clothes.defines.MATCHING_KIT=1
    const mesh=attach(torso,drape(shirt(r,skin,fabric)),clothes)
    if(!human){
      mesh.scale.set(1.01,cat?1.116:1.211,cat?1.142:1.134)
      mesh.position.y=cat?-.147:-.24
      drapeHem(mesh)
    }else if(r.outfit==='Singlet'){
      mesh.scale.y=.789
      mesh.position.y=.275
    }
  }
  const collar=new Piece()
  collar.loft([[1.137,.232,.154],[1.206,.213,.153],[1.255,.145,.12]],fabric)
  if(r.outfit==='Hoodie')attach(torso,collar)
  const bottom=new Piece(),skirt=r.bottoms==='Skirt',short=thai||['Shorts','Trunks'].includes(r.bottoms)
  const denim=paint('#405d8b')
  const wide=r.bottoms==='Wide jeans', rolled=wide||r.bottoms==='Cuffed'
  const jeans=rolled||r.bottoms==='Jeans'
  const combat=r.shoes==='Combat boots'
  const leather=combat?(mono?mat:garmentFinish(finish(18),own,'boots')):null
  const cloth=r.bottoms==='Fur'?skin:r.bottoms==='Trunks'?charcoal:short?paint('#784939'):denim
  if(r.bottoms==='Fur'){
    bottom.rings(indoors?40:24,indoors?14:9,(a,t)=>{
      const latitude=-1.48+2.03*t
      const tucked=(!human&&(jacketOn||r.outfit==='Denim jacket'))?1-.14*T.MathUtils.smoothstep(t,.67,1):1
      bottom.add(new T.Vector3(.274*sin(a)*cos(latitude)*tucked,.571+.166*sin(latitude),.186*cos(a)*cos(latitude)*tucked),cloth)
    })
  }
  else if(jeans){
    // A shallow arch between the legs continues the two inseams. Bring
    // the fly smoothly out across the lap above it.
    const rise=[[.533,.072,.037],[.571,.133,.078],[.608,.222,.109],[.661,.269,.142],[.748,.242,.154]]
    bottom.rings(36,rise.length-1,(a,t,j)=>{
      const [y,w,d]=rise[j]
      const x=w*signed(sin(a),.95)
      const arch=(.027-.028*(x/w)**2)*(1-t)**4
      bottom.add(new T.Vector3(x,y+arch,d*signed(cos(a),.87)),cloth,.57+.43*T.MathUtils.smoothstep(t,0,.64))
    })
  }else bottom.loft([[.545,.02,.012],[.559,.054,.043],[.594,.099,.084],[.629,.207,.092],[.673,.275,.14],[.748,.241,.153]],cloth,.95,28)
  if(skirt)bottom.loft([[.42,.351,.269],[.46,.356,.267],[.682,.286,.181]],coral)
  if(r.bottoms==='Trunks'){
    const belt=paint('#ad2b2a'), edge=paint('#211f28')
    // Shape the knitted waistband as one fitted surface. Its lower
    // piping turns under the rolled edge and follows the hips in profile.
    const waistRows=[
      [.491,.033,.018,edge],[.543,.164,.094,edge],[.6,.291,.169,edge],
      [.643,.315,.187,edge],[.656,.313,.193,belt],[.664,.314,.195,milk],
      [.673,.313,.196,milk],[.678,.313,.196,belt],[.704,.307,.196,belt],
      [.708,.305,.195,charcoal],[.717,.301,.194,charcoal],[.723,.298,.192,belt],
      [.751,.282,.187,belt],[.767,.273,.183,belt],[.772,.271,.181,milk],
      [.781,.266,.179,milk],[.788,.259,.175,belt],[.797,.251,.17,belt],
      [.799,.224,.151,edge],[.789,.217,.144,edge],
    ]
    bottom.rings(indoors?64:32,waistRows.length-1,(a,t,j)=>{
      const [y,w,d,color]=waistRows[j]
      const fall=.016*max(0,cos(a))**2*(1-t)+.012*T.MathUtils.smoothstep(y,.662,.799)
      const rise=.73+(y-.73)*.844
      const ease=.973+.007*cos(5*a+.39)*sin(t*PI)
      bottom.add(new T.Vector3(w*ease*signed(sin(a),.88),rise-fall,d*ease*signed(cos(a),.88)),color,.84+.16*sin(t*PI))
    })
    bottom.loft([[.675,.065,.011,0,.18],[.687,.081,.015,0,.179],[.755,.081,.015,0,.173],[.764,.065,.011,0,.169]],charcoal,.4)
    for(const s of sides)bottom.line([[s*.041,.704,.194],[s*.021,.737,.193],[0,.707,.196]],milk,.007,6)
  }
  if(jeans){
    const fly=paint('#978367')
    bottom.line([[-.004,.712,.153],[-.004,.655,.141],[-.008,.613,.116],[-.028,.583,.089]],fly,.004,12)
    bottom.line([[.016,.706,.152],[.016,.648,.133],[.017,.59,.096]],paint('#23375a'),.009,10)
  }
  if(painters||thai||bib){
    // Both halves of the overalls share their atlas. Keep the torso
    // and leg joint matrices independent.
    const material=finish(mono?0:19)
    if(!mono&&bib&&importedTop==='overalls'){
      const upper=rig.jacket.material
      material.defines={WORKWEAR:1,CUTOUT:1}
      material.side=upper.side
      material.uniforms.clothMap=upper.uniforms.clothMap
      material.uniforms.clothNormal=upper.uniforms.clothNormal
    }else if(!mono)garmentFinish(material,own,bib?'overalls':thai?'thai':'pants')
    rig.pants=attach(body,bib?bibJeans():thai?thaiShorts():painterPants(combat),material)
    if(thai)material.defines.TRAINING_SHORTS=1
    rig.pantJoints=drapeGarment(rig.pants,rig)
  }else{
    const waist=rig.waist=attach(body,bottom,r.bottoms==='Fur'?fiber:mat)
    if(skirt)rig.skirt=waist
  }
  for(const [i,s] of sides.entries()){
    if(!human){
      const joint=group(face,...ears[i].base.toArray())
      const shell=attach(joint,ears[i].piece,cat?finish(8):fiber)
      if(cat){
        shell.material.uniforms.coat.value=coatMat.uniforms.coat.value
        shell.material.uniforms.fur.value.copy(skin.rgb)
        shell.material.uniforms.occlusion.value=false
        joinEar(shell,joint)
      }
      plush(shell)
      rig.ears.push(joint)
    }
    const eye=group(face,s*.243,1.76,.468)
    eye.userData={s:1,x:eye.position.x}
    rig.eyes.push(eye)
    const shoulderY=human?(r.outfit==='Singlet'?1.144:1.179):cat?1.103:1.104
    const shoulder=importedTop?group(torso,shoulderOrigin.x*s,shoulderOrigin.y,shoulderOrigin.z):
      group(torso,(human?(r.outfit==='Singlet'?.182:.163):cat?.196:.211)*s,shoulderY,human?.019:cat?0:-.006)
    // Keep a round shoulder socket even on short, broad bodies. Rotation
    // inside the torso's nonuniform scale would lengthen a raised arm.
    const reach=height*(human?1:cat?.948:.988)
    shoulder.scale.set(reach/body.scale.x,reach/body.scale.y,reach/body.scale.z)
    const arm=group(shoulder)
    rig.arms.push(arm)
    const shaft=group(arm)
    shaft.rotation.z=(importedTop?shoulderOrigin.angle:cat?.563:glove?.54:human?.711:.621)*s
    const elbow=group(shaft,0,-.254,0)
    rig.forearms.push(elbow)
    const pawWidth=cat?1.283:1.408
    if(!importedTop||(importedTop==='dress'||importedTop==='gumdrop')){
      const sleeve=jacketOn?denimSleeve(s,fabric,indoors):new Piece(),long=['Sweater','Hoodie'].includes(r.outfit)
      const bare=(importedTop==='dress'||importedTop==='gumdrop')||['Singlet','Vest'].includes(r.outfit)
      const upperArm=[[-.527,.056,.058],[-.42,.064,.067],[-.273,.073,.076]]
      if(r.outfit==='Singlet'){
        // Build the braid into the continuous sleeve surface. An independent
        // ring can cut through the arm on the inside of an elbow bend.
        upperArm.push([-.218,.079,.081],[-.213,.081,.083,coral],[-.208,.084,.086,coral],
          [-.201,.085,.087,coral],[-.198,.086,.088,milk],[-.19,.086,.088,milk],
          [-.188,.086,.088,coral],[-.173,.087,.089,coral],[-.169,.083,.085])
      }
      if((importedTop==='dress'||importedTop==='gumdrop'))upperArm.push([-.207,.069,.07],[-.173,.062,.066],[-.115,.035,.035])
      else upperArm.push([-.134,.086,.088],[-.07,.097,.096],[-.019,.096,.093],[.009,.09,.084],
        [.032,.076,.071],[.052,.049,.048],[.062,.001,.001])
      sleeve.rings(indoors?24:16,upperArm.length-1,(a,t,j)=>{
        const [y,w,d,c=exposed]=upperArm[j]
        sleeve.add(new T.Vector3(w*sin(a),y,d*cos(a)),c)
      })
      if(!bare&&!jacketOn){
        const edge=long?-.512:-.238
        sleeve.loft([[edge,.081,.083],[edge+.055,.092,.094],[-.188,.101,.106],[-.035,.109,.109],[.025,.09,.087],[.054,.06,.064],[.071,.001,.001]],fabric,.96,14)
        sleeve.loft([[edge-.005,.089,.089],[edge+.012,.094,.094],[edge+.062,.097,.097]],fabric)
      }


      if(r.outfit==='Shirt'){
        sleeve.loft([[-.254,.091,.094],[-.244,.103,.105],[-.205,.104,.106]],{rgb:fabric.rgb.clone().multiplyScalar(.67)})
        sleeve.loft([[-.244,.106,.106],[-.234,.106,.107]],milk)
      }else if(r.outfit==='Sweater'){
        sleeve.loft([[-.529,.068,.066],[-.521,.091,.089],[-.506,.095,.093],[-.464,.098,.096],[-.456,.095,.094]],{rgb:fabric.rgb.clone().multiplyScalar(.76)})
        sleeve.loft([[-.458,.098,.098],[-.433,.098,.098]],milk)
      }
      // The cuff and the hand share the same elbow transform, and the
      // whole upper arm remains one smooth surface through the bend.
      const armMat=finish(bare?(human?0:16):clothes.uniforms.part.value)
      if(bare&&!human)armMat.uniforms.coat.value=coatMat.uniforms.coat.value
      armMat.defines={ARTICULATED:1}
      if(!human&&!bare&&!jacketOn&&!long){
        armMat.defines.FUR_SLEEVE=1
        armMat.uniforms.coat.value=coatMat.uniforms.coat.value
      }
      armMat.uniforms.elbow={value:elbow.matrix}
      if(human && jacketOn){
        for(let i=0;i<sleeve.positions.length;i+=3){
          const taper=.899-.111*T.MathUtils.smoothstep(sleeve.positions[i+1],-.418,-.189)
            +.132*T.MathUtils.smoothstep(sleeve.positions[i+1],-.121,.009)
          sleeve.positions[i]*=taper
          sleeve.positions[i+2]*=taper
        }
      }
      if(!human){
        // The sleeves keep their volume when fitted to the short arms.
        const width=cat?1.182:1.278
        for(let v=0;v<sleeve.positions.length;v+=3){
          const k=T.MathUtils.lerp(bare||!long?pawWidth:1.125,width,T.MathUtils.smoothstep(sleeve.positions[v+1],-.48,-.212))
          sleeve.positions[v]*=k
          sleeve.positions[v+2]*=k
        }
      }
      const armShell=attach(shaft,sleeve,armMat)
      if(twill)lineWithTwill(armShell,sleeve,twill)
    }
    const wrist=group(elbow,0,-.255,0)
    rig.wrists.push(wrist)
    const hand=group(wrist,0,-.077,.015)
    rig.hands.push(hand)
    const palm=new Piece()
    if(glove){
      const hide=paint('#28232b'),seam=paint('#15151a')
      palm.loft([[-.076,.086,.081],[-.057,.096,.093],[-.044,.096,.091],[.034,.09,.083],[.053,.084,.079],[.064,.062,.06]],milk,.92,24)
      palm.loft([[.022,.093,.089],[.032,.093,.088],[.04,.089,.088]],seam,.92)
      palm.loft([[-.069,.104,.097],[-.052,.098,.098],[-.043,.096,.093]],seam,.91)
      // Follow the knuckle padding from the rounded fingertip to the wrist.
      // Use the same contour at both densities, including a horizontal tangent
      // across the end so the knuckles stay round from the side.
      const outline=new T.CatmullRomCurve3([
        [0,-.31,0],[.054,-.304,.054],[.101,-.28,.1],[.127,-.245,.127],
        [.138,-.196,.138],[.128,-.129,.124],[.112,-.084,.106],[.091,-.046,.089],
      ].map(row=>new T.Vector3(...row)))
      let section
      palm.rings(indoors?36:18,indoors?24:12,(a,t)=>{
        if(!a) section=outline.getPoint(t)
        const {x:w,y,z:d}=section
        palm.add(new T.Vector3(w*signed(sin(a),.94),y,
          (.044-.043*t)+d*signed(cos(a),.94)),hide,.96+.04*sin(t*PI))
      })
      palm.loft([[-.092,.111,.107,0,.009],[-.084,.115,.109,0,.007],[-.069,.11,.103,0,.006],[-.062,.098,.094]],coral,.93,24)
      // A single closed thumb bends into the pocket of the glove.
      // Its root and tip are buried in the shell to keep the inside smooth.
      palm.sweep([[-.042*s,-.087,.017,.026],[-.082*s,-.117,.064,.047],
        [-.092*s,-.146,.092,.052],[-.082*s,-.177,.114,.051],
        [-.057*s,-.194,.134,.044],[-.032*s,-.202,.139,.033],[-.009*s,-.208,.121,.002]],
        paint('#3b3038'),indoors?24:14,indoors?24:14,[1,0,-.96*s])
    }else if(human)palm.ball([0,-.077,.015],[.102,.102,.102],exposed,18,14)
    else palm.loft([[-.17,.002,.002,0,.006],[-.162,.026,.026,0,.006],[-.146,.041,.041,0,.005],
      [-.113,.051,.051,0,.004],[-.063,.055,.056,0,.002],[-.023,.056,.058],[.02,.056,.058],[.049,.049,.05]],pawDye,1,16)
    const mitt=attach(wrist,palm,glove?finish(17):human?mat:fiber)
    rig.palms.push(mitt)
    if(glove){
      // The padded knuckle sits on the hand. The closure wraps back
      // up the forearm and rotates with the same wrist as a bare hand.
      mitt.scale.set(.918,.917,.913)
      mitt.position.y=hand.position.y+.196*mitt.scale.y
      mitt.position.z=hand.position.z-.019*mitt.scale.z
    }
    else if(!human)mitt.scale.set(pawWidth,1,pawWidth)
    const stance=painters?.145:wide?.149:combat?.144:cat?.128:human?(thai||r.bottoms==='Trunks'?.149:.133):.133
    const leg=group(body,stance*s,.581),shin=group(leg,0,-.21),foot=group(shin,0,-.213)
    rig.legs.push(leg);rig.calves.push(shin);rig.feet.push(foot)
    const thigh=new Piece(),calf=new Piece(),legSkin=new Piece()
    // Below shorts, end the skin inside each leg opening. Carrying a bare
    // hip all the way to the belt lets it show through the seat on a turn.
    const upper=thai ? [[-.072,.107,.108],[-.062,.097,.099]] : short ? [[-.072,.119,.123],[-.064,.107,.111]] :
      wide ? [[-.049,.142,.142,-.009*s],[-.015,.146,.143,-.015*s],[.026,.151,.145,-.021*s],
        [.066,.155,.136,-.034*s],[.101,.127,.114,-.044*s],[.143,.001,.001]] :
      [[-.052,.128,.126],[.017,.142,.131,-.019*s],[.063,.155,.135,-.029*s],[.101,.127,.114,-.032*s],[.143,.001,.001]]
    if(bib){
      calf.loft([[-.239,.076,.076],[-.203,.079,.08],[-.108,.079,.081],[-.052,.072,.074]],milk)
    }else if(!painters){
      const fur=r.bottoms==='Fur',limb=finish(fur?15:14)
      limb.uniforms.knee.value=shin.matrix
      limb.uniforms.coat.value=coatMat.uniforms.coat.value
      // The shin and foot rotate independently. Inside ankle wraps, stop
      // the skin between the stripes to keep the heel covered on flexion.
      // The wide cut drops straight from the thigh. Turn the cloth inside
      // the cuff before it meets the shaft. A full shin under the leather
      // pokes through the side of the boot, especially at a bent ankle.
      const ankle=r.shoes==='Wraps' ? [[-.38,.071,.071]] :
        combat ? (rolled ? [[-.334,.067,.068],[-.315,.088,.093]] :
          [[-.423,.048,.05,-.008*s],[-.383,.059,.061,-.008*s],[-.354,.077,.078,-.004*s],[-.31,.09,.093]]) :
        rolled&&(r.shoes==='Moc toes'||r.shoes==='Boots') ? [[-.347,.059,.062],[-.312,.084,.087]] :
          [[-.47,.075,.077],[-.402,.081,.083],[-.342,.089,.091],[-.308,.092,.095]]
      const legRows=wide?
        [[combat?-.284:-.276,.118,.125],[combat?-.255:-.249,.128,.135],
          [-.198,.131,.136],[-.156,.134,.138],[-.103,.136,.141],[-.071,.139,.142,-.003*s]] :
        [[-.275,.097,.101],[-.21,.105,.107],[-.176,.11,.111],[-.143,.114,.115],thai?[-.099,.112,.113]:[-.099,.12,.119]]
      legSkin.loft([...ankle,...legRows,...upper],short||skirt?exposed:cloth,wide?.907:.99,indoors?24:14)
      attach(leg,legSkin,limb)
    }
    if(short&&!thai){
      if(r.bottoms==='Trunks'){
        const rows=[[-.119,.077,cloth],[-.136,.108,cloth],[-.149,.137,paint('#9f2c26')],[-.158,.151,coral],[-.155,.166,coral],[-.143,.173,coral],[-.137,.174,milk],[-.117,.176,milk],[-.115,.176,cloth],[-.063,.175,cloth],[.045,.176,cloth],[.082,.165,cloth],[.129,.145,cloth]]
        const waist=rows.length-1
        rows.push([.148,.117,cloth],[.162,.079,cloth])
        thigh.rings(56,rows.length-1,(a,_,j)=>{
          const t=Math.min(j/waist,1)
          const [y,w,c]=rows[j],outside=sin(a)*s
          const flare=.021*pow(max(0,outside),3)+.003*outside+.005*max(0,-outside)**3
          const stripe=outside-.38*(1-t)
          const tape=j>waist?cloth:stripe>.42?coral:stripe>.326&&j>6?milk:c
          const gather=1-.13*T.MathUtils.smoothstep(t,.53,1)
          const x=sin(a)*w*(.972+.069*outside)*gather+s*(.008-.014*t)
          const fold=(sin(5*a+1.8)+.43*cos(8*a))*.0037*(1-t)
          thigh.add(new T.Vector3(x+fold*sin(a),y+(flare+fold)*((1-t*t)),(w*.966*gather+fold)*cos(a)),tape,.86+.16*sin(t*PI))
        })
        thigh.cap('top',56,[-.006*s,.17,0],cloth,.86)
      }else{
        // Turn the hem back inside the thigh so lifting a knee reveals
        // the shaded underside of the cloth all the way around the leg.
        thigh.loft([[-.143,.092,.093,0,0,.42],[-.168,.128,.139,.011*s,0,.62],
          [-.176,.151,.162,.022*s,0,.78],[-.172,.161,.17,.025*s],
          [-.157,.163,.171,.024*s],[-.087,.159,.174,.017*s],[.065,.149,.154],
          [.116,.133,.122],[.141,.094,.085]],cloth,.83)
        thigh.cap('top',20,[0,.155,0],cloth,.86)
      }
    }
    const turnUp=painters&&combat?new Piece():calf
    if(painters){
      // Bind the lining to the same joint as the outer ring so there is
      // no daylight between them when the foot rolls onto its toe.
      const edge=new Map(), {position:p}=rig.pants.geometry.attributes
      for(let j=0;j<p.count;j++){
        if(p.getY(j)>.11||p.getX(j)*s<=0)continue
        const v=new T.Vector3().fromBufferAttribute(p,j).sub(leg.position).sub(shin.position)
        if(combat)v.sub(foot.position)
        edge.set(Math.atan2(v.x,v.z),v)
      }
      const hem=[...edge].sort(([a],[b])=>a-b).map(([,v])=>v)
      const lining=paint('#424b60')
      turnUp.rings(hem.length,2,(angle,t)=>{
        const v=hem[Math.round(angle*hem.length/tau)].clone()
        v.x*=1-.55*t
        v.z*=1-.55*t
        v.y+=.044*t*t
        turnUp.add(v,lining,1-.75*t)
      },true)
    }
    if(rolled)foldedCuff(calf,s,indoors,wide,combat)
    if(r.shoes==='Paws'){
      const paw=new Piece()
      paw.loft([[-.156,.058,.077,0,.024],[-.148,.071,.092,0,.023],[-.132,.076,.099,0,.022],[-.103,.077,.097,0,.017],[-.056,.079,.087,0,.004],[-.012,.08,.084],[.021,.081,.083],[.055,.079,.079]],pawDye)
      paw.cap('bottom',20,[0,-.158,.012],pawDye)
      attach(foot,paw,fiber)
    }else if(combat){
      const shoe=highcutBoot(s)
      rig.soles??=[]
      rig.soles.push(bootSole(shoe))
      attach(foot,shoe,leather)
      if(painters)attach(foot,turnUp,mat)
    }else if(r.shoes==='Moc toes'||r.shoes==='Boots'){
      attach(foot,workBoot(s,indoors,r.shoes==='Boots'))
      if(r.shoes==='Boots')calf.loft([[-.183,.111,.113],[-.052,.121,.124]],coffee)
    }else if(r.shoes==='Wraps'){
      const bare=new Piece()
      calf.loft([[-.25,.084,.091],[-.233,.093,.099],[-.213,.096,.103],[-.196,.097,.103],[-.13,.103,.108],[-.12,.104,.109],[-.113,.1,.106],[-.11,.096,.104]],charcoal)
      for(const y of [-.187,-.15]){
        const w=.1+.056*(y+.195)
        calf.loft([[y,w,w+.006],[y+.012,w+.001,w+.007]],milk)
      }
      // The foot is visible sole-first on the bench. Close the ball of
      // the foot to the centre of the heel, keeping its landing patch flat.
      bare.loft([[-.158,.049,.086,0,.045],[-.154,.074,.115,0,.048],
        [-.143,.09,.138,0,.048],[-.127,.106,.153,0,.051],[-.111,.108,.16,0,.052],
        [-.096,.105,.156,0,.051],[-.077,.099,.141,0,.049],[-.058,.094,.126,0,.034],
        [-.047,.086,.112,0,.026]],exposed,.96,indoors?32:18)
      bare.cap('bottom',indoors?32:18,[0,-.158,.022],exposed)
      bare.loft([[-.065,.092,.135,0,.034],[-.061,.099,.141,0,.033],[-.05,.102,.139,0,.026],[-.028,.099,.127,0,.012],[-.005,.097,.113],[.014,.095,.104],[.034,.091,.094]],charcoal)
      for(let i=0;i<bare.positions.length;i+=3){
        const z=bare.positions[i+2],side=bare.positions[i]*s
        bare.positions[i+2]+=(.014-.219*side)*T.MathUtils.smoothstep(z,.117,.225)
        bare.positions[i]-=s*.019*T.MathUtils.smoothstep(z,.022,.206)
      }
      attach(foot,bare)
    }else{
      const shoe=new Piece()
      const high=r.shoes==='High tops'
      if(high){
        calf.loft([[-.237,.1,.107],[-.177,.113,.123],[-.11,.116,.118],[-.095,.114,.116],[-.087,.103,.105],[-.092,.092,.095]],coral,.9,18)
        calf.loft([[-.119,.117,.119],[-.108,.117,.119]],milk,.9,18)
      }else calf.loft([[-.229,.095,.1],[-.122,.111,.112]],milk)
      shoe.loft([[-.158,.114,.157,0,.038],[-.144,.133,.178,0,.038],[-.075,.134,.181,0,.041],[-.016,.104,.12],[.015,.076,.078]],milk,.83,14)
      shoe.cap('bottom',14,[0,-.158,.038],milk)
      shoe.loft([[-.123,.137,.188,0,.04],[-.087,.142,.189,0,.04],[-.061,.135,.177,0,.041],[high?.047:0,.115,.137]],high?coral:denim,.81,14)
      for(const y of high?[-.061,-.034,-.007]:[-.063,-.042]){
        const z=.218-(y+.061)*(high?.75:1.31)
        shoe.line([[-.064,y,z-.015],[0,y+.003,z],[.064,y,z-.015]],milk,.008,5)
      }
      attach(foot,shoe)
    }
    if(thigh.indices.length)attach(leg,thigh,seam)
    if(calf.indices.length)attach(shin,calf,mat)
    // Keep the joint axes orthogonal when the hips shift sideways. A
    // narrower leg should not tip the ankle as it counters the hip roll.
    const legWidth=!human&&!cat&&r.bottoms==='Fur'?.845:human&&jeans&&!wide?.899:1
    if(legWidth!==1)leg.traverse(part=>{if(part.isMesh)part.scale.x*=legWidth})
  }
  if(!human){
    rig.tail=group(torso,0,cat?.576:.593,cat?-.15:-.191)
    const plume=attach(rig.tail,tail(r,skin,rig,indoors),r.tail==='Curl'?finish(11):fiber)
    if(r.tail==='Curl'){
      // The tail grows outward in the bind pose. Lift the stalk first
      // and let the upper fan lean away from the cheek. The spiral stays
      // in the original fur coordinates as the silhouette changes.
      const g=plume.geometry
      const straight=g.attributes.position.clone()
      g.setAttribute('furPoint',straight)
      plume.material.defines={CARRIED_PLUME:1}
      plume.rotation.set(.014,-.84,0,'YXZ')
      rig.tail.position.set(0,.611,-.215)
      function raise(amount){
        const p=g.attributes.position
        for(let j=0;j<p.count;j++){
          const y=straight.getY(j),d=-straight.getZ(j)
          const fan=T.MathUtils.smoothstep(d,.091,.573)
          const end=T.MathUtils.smoothstep(d,.732,1.366)
          const inner=T.MathUtils.smoothstep(y,-.286,.494)
          const distance=d+amount*(.153*fan*inner*(1-end)-.092*end)
          const rise=.543*amount*T.MathUtils.smoothstep(d,.048,.751)
          p.setXYZ(j,straight.getX(j),y+rise,-distance)
        }
        p.needsUpdate=true
        g.computeVertexNormals()
        g.computeBoundingSphere()
        g.computeBoundingBox()
      }
      raise(1)
      rig.bindTail=()=>{
        raise(0)
        rig.tail.position.set(0,.593,-.191)
        rig.tail.quaternion.copy(plume.quaternion).invert()
      }
    }
    if(cat && r.tail==='Short'){
      plume.scale.set(r.markings==='Calico'?.923:.824,.726,.88)
      plume.rotation.z=.201
    }
    plush(plume)
  }
  if(r.prop==='Flower'){
    const flower=attach(rig.hands[0],handFlower(),mono?finish(0):garmentFinish(finish(21),own,'flower'))
    rig.prop=flower
    // The stem passes through the paw, just ahead of the wrist. Keep
    // the blossom upright as the shoulder and forearm swing.
    const axis=new T.Quaternion(), up=new T.Quaternion().setFromEuler(new T.Euler(.16,.02,.41,'YXZ'))
    flower.position.set(-.014,0,.031+r.fit*.006)
    rig.holdFlower=()=>{
      axis.copy(rig.arms[0].quaternion).multiply(rig.forearms[0].parent.quaternion)
        .multiply(rig.forearms[0].quaternion).multiply(rig.wrists[0].quaternion)
      flower.quaternion.copy(axis.invert()).multiply(up)
    }
    rig.holdFlower()
  }else if(!['Gloves','None'].includes(r.prop)){
    const p=new Piece()
    if(r.prop==='Computer'){
      p.loft([[-.1,.001,.001],[-.099,.134,.051],[-.087,.154,.066],[.103,.154,.066],[.119,.134,.053],[.12,.001,.001]],charcoal,.36)
      p.loft([[-.052,.125,.011,0,.069],[.086,.125,.011,0,.069]],paint('#79d9b4'),.27)
      p.line([[-.086,.048,.086],[-.058,.024,.086],[-.086,0,.086]],coffee,.011,4)
      p.line([[-.034,-.007,.084],[.012,-.007,.084]],coffee,.009,4)
      p.ball([.084,-.078,.067],[.012,.012,.012],brass)
      p.ball([-.089,-.078,.067],[.023,.007,.008],milk)
      // Rounded edge sits below the paw, with the screen facing outward.
      p.loft([[.088,.115,.058],[.103,.115,.055],[.114,.103,.046]],paint('#494753'),.52,16)
    }else if(r.prop==='Record'){
      p.ball([0,0,0],[.201,.201,.019],charcoal);p.ball([0,0,.017],[.071,.071,.016],coral)
    }else{
      for(const s of sides)p.line([[0,0,0],[.059*s,-.134,0],[.094*s,-.118,0]],brass,.022)
    }
    rig.prop=attach(rig.hands[0],p)
    rig.prop.position.z=.127+r.fit*.012
    if(r.prop==='Computer'){
      const unit=human||cat?1:1.085
      rig.prop.scale.setScalar(unit)
      // Find the palm's support point along the normal of the actual
      // case. The short animal paw and the round hand have different
      // contact patches. The wrist carries both spaces through a bend.
      rig.prop.rotation.set(-.069,-.057,.487)
      const hand=rig.hands[0]
      const palm=rig.wrists[0].children.find(part=>part.isMesh)
      const vertices=palm.geometry.attributes.position
      const axis=new T.Vector3(0,1,0).applyQuaternion(rig.prop.quaternion)
      const support=new T.Vector3(),candidate=new T.Vector3()
      let nearest=Infinity
      for(let i=0;i<vertices.count;i++){
        candidate.fromBufferAttribute(vertices,i).multiply(palm.scale).sub(hand.position)
        const height=candidate.dot(axis)
        if(height<nearest){
          nearest=height
          support.copy(candidate)
        }
      }
      const lip=new T.Vector3(-.008+r.fit*.008,.115,-.006)
      rig.prop.position.copy(support).sub(lip.clone().multiplyScalar(unit).applyQuaternion(rig.prop.quaternion))
      // A short keeper shows how the rounded paw carries a flat case.
      // Both ends sit in the case. The center wraps over the pad, clear
      // of the screen. Position the keeper with the adjustable grip.
      const keeper=new Piece()
      const x=lip.x-(human?0:.008), depth=human?.096:.072
      const half=human?.112:.09
      keeper.line([[x-half,.102,.035],[x-half,.131,.048],[x-half*.62,.152,depth*.89],
        [x,.159,depth],[x+half*.62,.152,depth*.89],[x+half,.131,.048],
        [x+half,.102,.035]],paint('#423431'),.012,18)
      for(const s of sides)keeper.ball([x+half*s,.109,.052],[.013,.012,.011],brass,8,6)
      rig.keeper=attach(rig.prop,keeper)
      rig.grip={lip,support}
    }
  }
  const [rx,ry,rz]={'Head tilt':[.01,-.17,-.24],'Looking up':[-.23,.28,.08],Shy:[.21,-.25,.17],Hop:[-.16,.06,-.1]}[r.pose]||[0,0,0]
  hinge.rotation.set(rx,ry,rz+r.tilt*PI/180,'YXZ')
  rig.home=hinge.rotation.clone()
  base.userData={rig,dispose(){for(const o of owned)o.dispose()}}
  return base
}
