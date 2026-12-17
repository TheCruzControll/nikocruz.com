import * as T from 'three'
import { unzlibSync } from 'three/addons/libs/fflate.module.js'
import { fabrics } from './kit.mjs'
import data from './garments.json' with {type:'json'}

// ShoesHighcutWorkboots7. The packer splits the two lasts without mirroring
// the UV seams. The foot joint is .158 above the floor in a standing pose.
function unpack(str){
  if(Uint8Array.fromBase64)return unzlibSync(Uint8Array.fromBase64(str))
  const text=atob(str), bytes=new Uint8Array(text.length)
  for(let i=0;i<text.length;i++)bytes[i]=text.charCodeAt(i)
  return unzlibSync(bytes)
}

function planes(src,channel,tint){
  const bytes=unpack(src[channel])
  const change=tint===fabrics['Leaf green']&&src.greenDelta?.[channel]
  if(change){
    const delta=unpack(change)
    for(let i=0;i<bytes.length;i++)bytes[i]+=delta[i]
  }
  return bytes
}
function surface(src,weighted=false){
  const v=new Float32Array(unpack(src.vertices).buffer)
  const stride=weighted?12:8
  const count=v.length/stride
  const g=new T.BufferGeometry()
  const attributes=[['position',0,3],['normal',3,3],['uv',6,2]]
  if(weighted)attributes.push([src===data.pants||src===data.thai||src===data.bibLegs?'legWeight':'armWeight',8,4])
  for(const [name,offset,n] of attributes){
    const a=new Float32Array(count*n)
    for(let i=0;i<count;i++)a.set(v.subarray(i*stride+offset,i*stride+offset+n),i*n)
    g.setAttribute(name,new T.BufferAttribute(a,n))
  }
  g.setIndex(new T.BufferAttribute(new Uint16Array(unpack(src.faces).buffer),1))
  return g
}

export function toolGeometry(kind){
  return surface(data[kind])
}

export function highcutBoot(side){
  const g=surface(data.boots.feet[side>0?1:0])
  // Keep the entire supplied last, including the shaft and pull loop.
  // Put the sole back on the ground after sizing it to the smaller foot.
  g.scale(.123,.123,.123)
  g.translate(0,-.158,.022)
  g.computeTangents()
  g.computeBoundingBox()
  return g
}

// Lower outline of the supplied sole in the ankle's plane of rotation.
// The toe curves up, so its last contact is forward of the flat tread.
export function bootSole(geometry){
  const p=geometry.attributes.position, outline=[]
  const points=Array.from({length:p.count},(_,i)=>({z:p.getZ(i),y:p.getY(i)}))
  for(const c of points.sort((a,b)=>a.z-b.z||a.y-b.y)){
    if(c.z===outline.at(-1)?.z)continue
    while(outline.length>1){
      const a=outline.at(-2), b=outline.at(-1)
      if((b.z-a.z)*(c.y-b.y)>(b.y-a.y)*(c.z-b.z))break
      outline.pop()
    }
    outline.push(c)
  }
  return outline
}
export function painterPants(overBoots=false){
  const g=surface(data.pants,true)
  g.scale(0.17,0.17,0.17)
  g.translate(0,-0.045,0.021)
  // Fit only the waistband inside the jacket. Leave the legs, knee
  // taper and turn-ups at the same uniform scale as the original mesh.
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)
    // Keep the outside straight from knee to jacket. The original
    // side bulged at the hip before the waistband narrowed abruptly.
    const side=T.MathUtils.smoothstep(y,.696,.829)
    const depth=T.MathUtils.smoothstep(p.getY(i),.563,.773)
    const x=p.getX(i)
    const ease=T.MathUtils.smoothstep(Math.abs(x),.163,.272)
    const edge=.278+.006*(1-T.MathUtils.smoothstep(y,.105,.275))
    const original=edge+.015*T.MathUtils.smoothstep(y,.408,.656)+.01*T.MathUtils.smoothstep(y,.645,.72)
    p.setX(i,x*(1-ease*(1-edge/original))*(1-.212*side))
    p.setZ(i,(p.getZ(i)-.021*depth)*(1-.419*depth))
  }
  if(overBoots){
    // Blend around the leg at a consistent height. Adjacent vertices on
    // the front crease used to switch abruptly from the ankle to the
    // thigh, pulling a corner out of the denim as the knee passed.
    const ankle=new T.BufferAttribute(new Float32Array(p.count*2),2)
    const leg=g.attributes.legWeight
    for(let i=0;i<p.count;i++){
      const y=p.getY(i)
      if(y>=.529)continue
      const side=p.getX(i)>0?1:0
      const total=leg.getComponent(i,side)+leg.getComponent(i,side+2)
      const thigh=total*T.MathUtils.smoothstep(y,.242,.529)
      const foot=(total-thigh)*(1-T.MathUtils.smoothstep(y,.24,.426))
      ankle.setComponent(i,side,foot)
      leg.setComponent(i,side,thigh)
      leg.setComponent(i,side+2,total-thigh-foot)
    }
    g.setAttribute('ankleWeight',ankle)
  }
  g.computeTangents()
  g.computeBoundingBox()
  return g
}

export function bibJeans(){
  const g=surface(data.bibLegs,true)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const y=p.getY(i), hip=T.MathUtils.smoothstep(y,3.35,5.86)
    const middle=Math.sign(p.getX(i))*.84
    const ease=1-T.MathUtils.smoothstep(y,1,2.8)
    const x=p.getX(i)+.23*(p.getX(i)-middle)*ease
    p.setXYZ(i,x*(.152-.012*hip),.108*y+.208,
      p.getZ(i)*(.156-.034*hip)+.036*ease+.027*hip)
  }
  g.computeTangents()
  g.computeBoundingBox()
  return g
}

export function thaiShorts(){
  const g=surface(data.thai,true)
  g.scale(.157,.14,.14)
  g.translate(0,.024,0)
  // Draw the elastic in around the tucked singlet, while the lower
  // panels still flare out over the moving thighs.
  const {position:p,legWeight}=g.attributes
  for(let i=0;i<p.count;i++){
    // Follow each raised knee all the way round the open hem. Keeping
    // part of the back hem on the pelvis pulls the cloth under the seat.
    const rim=1-T.MathUtils.smoothstep(p.getY(i),.49,.55)
    const side=p.getX(i)>0?1:0
    if(rim>0)legWeight.setComponent(i,side,T.MathUtils.lerp(legWeight.getComponent(i,side),1,rim))
    const band=T.MathUtils.smoothstep(p.getY(i),.579,.802)
    p.setX(i,p.getX(i)*(1-.105*band))
    // Let the curved front ride over the thigh as the knee rises.
    const front=T.MathUtils.smoothstep(p.getZ(i),0,.11)
    // The printed stars span the fly. Fade both legs out across that
    // patch, otherwise the outer stars rise with the alternating knees.
    const print=front*T.MathUtils.smoothstep(p.getY(i),.482,.606)
    legWeight.setComponent(i,side,legWeight.getComponent(i,side)*(1-.94*print))
    p.setZ(i,p.getZ(i)*(1-.234*band)+.018*front*(1-band))
  }
  g.computeTangents()
  g.computeBoundingBox()
  return g
}

// The long shirt is one continuous surface. Rotate its outstretched
// sleeves into the same bind pose as the hands before animating it.
const humanSleeve={x:.1654,y:1.179,z:-.026,angle:.711}
const catSleeve={x:.196,y:1.103,z:0,angle:.563}
export function shoulderFit(kind){
  return kind==='jacket'?humanSleeve:catSleeve
}

export function longSleeves(kind, animal=false){
  const g=surface(data[kind==='gumdrop'?'dress':kind],true)
  const {x,y,z,angle}=shoulderFit(kind)
  if(kind==='jacket'){
    g.scale(.149,.145,.15)
    g.translate(0,0,.019)
  }else{
    // Villager garments use a much shorter torso and longer cuffs
    // relative to the arm. The cat rig bends at its own elbow.
    g.scale(.202,.193,.177)
    g.translate(0,.054,0)
  }
  const {position,normal,armWeight}=g.attributes
  const axis=new T.Vector3(0,0,1), point=new T.Vector3(), pivot=new T.Vector3()
  for(let i=0;i<position.count;i++){
    const side=Math.sign(position.getX(i))
    pivot.set(x*side,y,z)
    const weight=armWeight.getX(i)+armWeight.getY(i)+armWeight.getZ(i)+armWeight.getW(i)
    const turn=side*(angle-Math.PI/2)*weight
    point.fromBufferAttribute(position,i)
    if(kind==='jacket' && animal){
      const band=(1-weight)*(1-T.MathUtils.smoothstep(point.y,.69,1.09))
      point.y-=band*.168
      point.x*=1+.083*band
      point.z*=1+.07*band
    }
    if(kind!=='jacket'){
      const drop=1-T.MathUtils.smoothstep(point.y,.812,1.008)
      point.y-=drop*(kind==='aran'?.132:.104)
      if(kind==='aran'){
        // Ribbing pulls the bottom band in under the cables. Keep the
        // sleeve weights out of the shaping so a raised cuff stays round.
        const band=(1-weight)*(1-T.MathUtils.smoothstep(point.y,.467,.657))
        const cable=(1-weight)*Math.exp(-(((point.y-.596)/.079)**2))
        point.x*=1-.127*band+.056*cable
        point.z*=1-.098*band+.069*cable
        point.y+=.025*band
      }
      if(kind==='dress'||kind==='gumdrop'||kind==='overalls'){
        // Keep the cat's narrow hip and a short kick at the hem.
        const hem=1-T.MathUtils.smoothstep(point.y,.36,.655)
        // The light polka-dot fabric hangs a touch lower and swings out
        // below the waist. Keep the denim bib's original fit.
        const light=kind==='gumdrop'
        point.y+=(light?.022:.043)*hem
        point.x*=1-(light?.061:.136)*hem
        point.z*=1-(light?.084:.147)*hem
      }
      point.x+=side*.027*T.MathUtils.smoothstep(Math.abs(point.x),.36,.72)
    }
    point.sub(pivot).applyAxisAngle(axis,turn).add(pivot)
    position.setXYZ(i,point.x,point.y,point.z)
    point.fromBufferAttribute(normal,i).applyAxisAngle(axis,turn)
    normal.setXYZ(i,point.x,point.y,point.z)
  }
  g.computeTangents()
  g.computeBoundingBox()
  return g
}

export function drapeGarment(mesh,rig,kind){
  const cuffs=!!mesh.geometry.attributes.ankleWeight
  const joints=Array.from({length:cuffs?6:4},()=>new T.Matrix4())
  const sleeves=!!mesh.geometry.attributes.armWeight
  if(cuffs)mesh.material.defines.BOOT_CUFFS=1
  mesh.material.defines.CLOTHING_SKIN=1
  if(sleeves)mesh.material.defines.SLEEVES=1
  mesh.material.uniforms.joints={value:joints}
  const update=mesh.onBeforeRender
  const offset=new T.Matrix4(), upper=new T.Matrix4()
  const {x,y,z,angle}=shoulderFit(kind)
  const bind=sleeves&&[-1,1].map(s=>new T.Matrix4().makeRotationZ(-s*angle)
    .multiply(offset.makeTranslation(-s*x,-y,-z)))
  mesh.onBeforeRender=function(...args){
    update.apply(this,args)
    updateJoints()
  }
  // The seat contact solver needs the same matrices before the draw.
  return updateJoints
  function updateJoints(){
    for(let i=0;i<2;i++){
      if(sleeves){
        const arm=rig.arms[i],elbow=rig.forearms[i]
        upper.multiplyMatrices(arm.parent.matrix,arm.matrix).multiply(elbow.parent.matrix)
        joints[i].multiplyMatrices(upper,bind[i])
        joints[i+2].multiplyMatrices(upper,elbow.matrix)
          .multiply(offset.makeTranslation(0,-elbow.position.y,0)).multiply(bind[i])
      }else{
        const leg=rig.legs[i], shin=rig.calves[i]
        const {x,y}=leg.position
        joints[i].multiplyMatrices(leg.matrix,offset.makeTranslation(-x,-y,0))
        joints[i+2].multiplyMatrices(leg.matrix,shin.matrix)
          .multiply(offset.makeTranslation(-x,-y-shin.position.y,0))
        if(cuffs){
          const foot=rig.feet[i]
          joints[i+4].multiplyMatrices(leg.matrix,shin.matrix).multiply(foot.matrix)
            .multiply(offset.makeTranslation(-x,-y-shin.position.y-foot.position.y,0))
        }
      }
    }
    return joints
  }
}

export function handFlower(){
  const g=surface(data.flower)
  g.scale(.09,-.09,-.09)
  // Turn the flower toward the light without tipping its stem out
  // of the paw. The two components meet at the top of the stalk.
  const origin=new T.Vector3(.003,.27,0), v=new T.Vector3()
  const tilt=new T.Quaternion().setFromEuler(new T.Euler(1.39,-.416,0,'YXZ'))
  const {position,normal}=g.attributes
  for(let i=data.flower.stem;i<position.count;i++){
    // The leaf shares the flower's atlas but belongs to the stalk.
    if(position.getY(i)<.19)continue
    v.fromBufferAttribute(position,i).sub(origin).applyQuaternion(tilt).add(origin)
    position.setXYZ(i,v.x,v.y,v.z)
    v.fromBufferAttribute(normal,i).applyQuaternion(tilt)
    normal.setXYZ(i,v.x,v.y,v.z)
  }
  g.computeTangents()
  g.computeBoundingBox()
  return g
}

function texture(bytes,width,space,height=width/2){
  const map=new T.DataTexture(bytes,width,height)
  map.colorSpace=space
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

function dyedFabric(kind,tint,src=data[kind]){
  const green=kind==='dress'&&tint===fabrics['Leaf green']
  const channels=planes(src,'diffuse',tint), size=src.width*src.height
  const color=new Uint8Array(4*size)
  const metal=src.metal&&planes(src,'metal',tint)
  const opacity=src.opacity&&planes(src,'opacity',tint)
  const gold=[224,162,62], selvage=[236,220,189], stripe=[175,39,34]
  const target=!green&&tint&&new T.Color(tint).convertLinearToSRGB().toArray()
  const wool=target||[.152,.35,.749]
  const ring=kind==='thai'&&new T.Color(fabrics['Ring red']).convertLinearToSRGB().toArray()
  for(let i=0;i<color.length;i+=4){
    const texel=i/4
    // Invert the packer's R-G, G, B-G planes before applying any dye.
    // Uint8Array restores the original channel modulo 256.
    const g=channels[size+texel]
    color[i]=channels[texel]+g
    color[i+1]=g
    color[i+2]=channels[2*size+texel]+g
    let shadow=channels[3*size+texel]/255
    if(ring){
      if(color[i]>60&&color[i+1]<51&&color[i+2]<50){
        // Match the singlet dye on the red panel, retaining the supplied
        // folds, star, cord and waistband. Use the median red as the base.
        const value=color[i]/110
        for(let c=0;c<3;c++)color[i+c]=Math.min(255,Math.round(255*ring[c]*value))
        shadow=.94+.06*shadow
      }else if(color[i]>97&&color[i+1]>51){
        // The light embroidery was picking up the full fold occlusion.
        shadow=.59+.41*shadow
      }else if(color[i]<24&&color[i+1]<24&&color[i+2]<26){
        for(let c=0;c<3;c++)color[i+c]+=17
      }
    }
    if(kind==='flower'){
      // White rays share the atlas with the gold disk, leaf, and stem.
      // Keep the warm veins near the center, neutralize the pale blades.
      const ray=T.MathUtils.smoothstep(Math.min(color[i],color[i+1],color[i+2]),76,151)
      const white=Math.min(255,Math.round(color[i]*1.094))
      for(let c=0;c<3;c++)color[i+c]=Math.round(T.MathUtils.lerp(color[i+c],white,.915*ray))
      shadow=T.MathUtils.lerp(shadow,1,.74*ray)
    }
    if(kind==='aran'){
      // Preserve the original cables in the creases when the normal
      // map is filtered out on the hill.
      shadow=Math.pow(shadow,1.42)
      for(let c=0;c<3;c++)color[i+c]=Math.round(255*wool[c])
    }
    if(kind==='dress'){
      // The atlas also contains the striped tee. Lift the hardware and
      // pale stitching separately from the dark bib and from the sleeve.
      const blue=color[i+2]>1.4*color[i]
      const buckle=color[i]>50 && color[i+1]>color[i]*.67 && color[i+2]<color[i+1]*.9
      shadow=.38+.62*shadow
      if(green&&color[i+1]>1.25*color[i]&&color[i+1]>1.15*color[i+2]){
        // The green wash has its own pale thread and orange tee.
        const thread=T.MathUtils.smoothstep(color[i],31,100)
        for(let c=0;c<3;c++)color[i+c]=Math.min(255,Math.round(color[i+c]*1.31+thread*32))
      }else if(blue&&!target){
        const thread=T.MathUtils.smoothstep(color[i],21,85)
        for(let c=0;c<3;c++)color[i+c]=Math.min(255,Math.round(color[i+c]*1.42+thread*(c===2?24:48)))
      }else if(buckle){
        for(let c=0;c<3;c++)color[i+c]=Math.min(255,Math.round(1.32*color[i+c]))
      }
    }
    if(kind==='dress'&&target&&color[i+2]>color[i]*1.6){
      const denim=color[i+2]/110
      for(let c=0;c<3;c++)color[i+c]=Math.min(255,Math.round(255*target[c]*denim))
    }
    if(kind==='overalls'&&target&&color[i]>color[i+2]*1.2&&color[i+2]>13){
      const check=color[i]/232
      for(let c=0;c<3;c++)color[i+c]=Math.min(255,Math.round(255*target[c]*check))
    }
    // The Mix map separates silver hardware from the pale stitch thread.
    if(kind==='jacket'){
      const thread=T.MathUtils.clamp((color[i]-30)/51,0,1)*(1-T.MathUtils.smoothstep(metal[texel],1,67))
      const tone=color[i+2]/76
      for(let c=0;c<3;c++){
        const base=metal[texel]>=10?color[i+c]:Math.min(255,target?target[c]*255*tone:color[i+c]*1.39)
        color[i+c]=Math.round(T.MathUtils.lerp(base,gold[c],thread))
      }
    }
    if(kind==='pants'&&texel>=22*src.width){
      // Thread is pale blue in this atlas. Leave the brass fly button,
      // weave and the reverse of the cuffs at their original colors.
      const thread=color[i+2]>=color[i]?T.MathUtils.clamp((color[i]-32)/76,0,1):0
      for(let c=0;c<3;c++)color[i+c]=Math.min(255,Math.round(T.MathUtils.lerp(1.164*color[i+c],gold[c]/1.13,thread)))
    }
    // The final 22 rows of the albedo are the reverse of each turn-up.
    // Continue each outseam down the cuff as ivory tape with a red tracer.
    if(kind==='pants' && texel<22*src.width){
      const x=texel%src.width
      const d=Math.min(Math.abs(x-182.5),Math.abs(x-295.5))
      if(d<3){
        const thread=d<1?stripe:selvage
        const weave=.86+.14*color[i+2]/255
        for(let c=0;c<3;c++)color[i+c]=Math.round(thread[c]*weave)
      }
    }
    // Leave a glint on the eyelets above the black tongue.
    const dye=kind==='pants'?1.13:kind==='boots'?.43+.44*T.MathUtils.smoothstep(color[i+2],76,130):1
    for(let j=0;j<3;j++)color[i+j]=Math.min(255,Math.round(color[i+j]*dye*shadow))
    color[i+3]=opacity?opacity[texel]:255
  }
  return color
}

export function garmentFinish(material,own,kind,tint){
  const src=data[kind], {width,height}=src
  const color=dyedFabric(kind,tint,src)
  const rg=planes(src,'relief',tint), normal=new Uint8Array(color.length)
  for(let i=0;i<color.length;i+=4){
    const x=rg[i/4],y=rg[width*height+i/4]
    const z=Math.sqrt(Math.max(0,1-(x/127.5-1)**2-(y/127.5-1)**2))
    normal[i]=x
    normal[i+1]=y
    normal[i+2]=Math.round((z+1)*127.5)
    normal[i+3]=255
  }
  material.defines.WORKWEAR=1
  if(src.opacity){
    material.side=T.DoubleSide
    material.defines.CUTOUT=1
  }
  if(kind==='thai'||kind==='pants'){
    // The cuffs and shorts both have open ends. From below, the far
    // half of each lining needs to remain visible around the leg.
    material.side=T.DoubleSide
    material.defines.TROUSER_LINING=1
  }
  if(kind==='aran')material.defines.CABLE_KNIT=1
  if(kind==='gumdrop')material.defines.POPLIN=1
  material.uniforms.clothMap={value:own(texture(color,width,T.SRGBColorSpace,height))}
  material.uniforms.clothNormal={value:own(texture(normal,width,T.NoColorSpace,height))}
  return material
}

// Sample six full twill repeats in the front leg, clear of the pocket
// and fly. The white border lets the same draw call keep the original
// thread, snaps and exposed skin without dyeing them navy.
export function jacketTwill(own){
  const fabric=dyedFabric('pants')
  const side=192, bytes=new Uint8Array(side*side*4).fill(255)
  for(let y=0;y<side;y++){
    for(let x=16;x<side;x+=32){
      const start=4*((56+y%32)*data.pants.width+206)
      bytes.set(fabric.subarray(start,start+4*Math.min(32,side-x)),4*(y*side+x))
    }
  }
  return own(texture(bytes,side,T.SRGBColorSpace,side))
}

export function lineWithTwill(mesh,piece,swatch){
  const {material,geometry}=mesh
  const {position:p,color}=geometry.attributes
  const uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
  const sleeve=material.defines.ARTICULATED
  for(let i=0;i<p.count;i++){
    const strength=piece.dye[i]
    if(!strength){
      uv.setXY(i,8/192,.5)
      continue
    }
    const u=p.getX(i)+.68*p.getZ(i), v=p.getY(i)+(sleeve?.25:-.91)
    uv.setXY(i,.54+.9*u, .5+.91*v)
    color.setXYZ(i,strength,strength,strength)
  }
  geometry.setAttribute('uv',uv)
  material.defines.DENIM_TWILL=1
  material.uniforms.twill={value:swatch}
}
