import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { resident } from '../src/guys/resident.mjs'
import { desktop, residentUnit } from '../src/guys/positions.mjs'

// Cylindrical atlas. Duplicate only vertices straddling the rear seam, so the
// surfaces can still be edited as indexed meshes. A second render covers the
// sliver that wraps beyond 1. A few extra pixels of color protect the edge.
export function unwrap(g, swept=false){
  const box=g.boundingBox,center=box.getCenter(new T.Vector3())
  const p=g.attributes.position, span=box.max.y-box.min.y
  const attr=Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,Array.from(a.array)]))
  const uv=[],edges=new Map(),idx=[]
  const columns = swept && g.userData.columns
  if (swept && !columns) throw new Error('Expected a single swept UV surface')
  for(let i=0;i<p.count;i++){
    if (columns) {
      // At the tip of a pointed ear a world-space angle wraps back on
      // itself. A row and column chart keeps even those faces distinct.
      const row = Math.floor(i/columns)
      uv.push((i%columns)/columns, .003+.994*row/(p.count/columns-1))
      continue
    }
    const a=Math.atan2(p.getX(i)-center.x,p.getZ(i)-center.z)
    uv.push(.5+a/(2*Math.PI),.003+.994*(p.getY(i)-box.min.y)/span)
  }
  function dupe(i){
    if(edges.has(i))return edges.get(i)
    const next=uv.length/2
    for(const [name,data] of Object.entries(attr)){
      const n=g.attributes[name].itemSize
      for(let j=0;j<n;j++)data.push(data[i*n+j])
    }
    uv.push(uv[i*2]+1,uv[i*2+1])
    edges.set(i,next)
    return next
  }
  for(let j=0;j<g.index.count;j+=3){
    const tri=g.index.array.slice(j,j+3)
    const us=Array.from(tri,i=>uv[2*i])
    const wraps=Math.max(...us)-Math.min(...us)>.5
    for(const i of tri)idx.push(wraps&&uv[i*2]<.5?dupe(i):i)
  }
  const copy=new T.BufferGeometry()
  for(const [name,data] of Object.entries(attr))copy.setAttribute(name,new T.Float32BufferAttribute(data,g.attributes[name].itemSize))
  copy.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  copy.setIndex(idx)
  return copy
}

function bake(renderer,part){
  const mat=part.material.clone()
  const swept = mat.defines?.EAR_ROOT || mat.uniforms.part.value === 11
  const geometry=unwrap(part.geometry,swept)
  const h=mat.defines?.FACE_ATLAS?768:256
  renderer.setSize(h*2,h)
  renderer.autoClear=false
  renderer.setClearColor(new T.Color().fromArray(geometry.attributes.color.array))
  renderer.clear()
  const stage=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,8)
  cam.position.z=4
  const m=new T.Mesh(geometry,mat)
  m.frustumCulled=false
  stage.add(m)
  mat.side=T.DoubleSide
  mat.uniforms.occlusion.value=false
  mat.uniforms.wrap={value:0}
  mat.vertexShader='uniform float wrap;\n'+mat.vertexShader.replace(
    'gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);',
    'gl_Position=vec4(2.*(uv-vec2(wrap,0.))-1.,-.42*length(position.xz),1.);'
  )
  renderer.render(stage,cam)
  mat.uniforms.wrap.value=1
  renderer.render(stage,cam)
  const canvas=document.createElement('canvas')
  canvas.width=h*2;canvas.height=h
  canvas.getContext('2d').drawImage(renderer.domElement,0,0)
  const map=new T.CanvasTexture(canvas)
  map.wrapS=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  mat.dispose()
  geometry.deleteAttribute('color')
  geometry.deleteAttribute('furPoint')
  geometry.deleteAttribute('rootBlend')
  part.geometry=geometry
  part.material=new T.MeshBasicMaterial({map})
}

export async function encode(name,look){
  const base=resident(look,true)
  const {rig,dispose}=base.userData
  // Preserve local joint coordinates. Normalize the shared hill scale
  // against Niko so every file can be imported onto the same ground line.
  const layout={tall:false,width:1440,height:900,scale:72}
  const unit=residentUnit(layout, desktop.Fashion[2], {head:'Human',modern:true})
  base.scale.setScalar(residentUnit(layout,desktop[name][2],rig)/unit)
  base.updateMatrixWorld(true)
  for(const [key,part] of Object.entries(rig)){
    if(part?.isObject3D)part.name=key
    else if(Array.isArray(part))part.forEach((joint,i)=>{if(joint.isObject3D)joint.name=key+(i?'.L':'.R')})
  }
  base.name=name
  base.userData={recipe:look}
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  const pieces=[]
  base.traverse(o=>{if(o.isMesh)pieces.push(o)})
  try{
    for(const part of pieces){
      const mat=part.material
      if(mat.defines?.FLOSS){part.removeFromParent();continue}
      const id=mat.uniforms.part.value
      if (mat.defines?.ARTICULATED) part.userData.flex = 'elbow'
      else if (id === 14 || id === 15) part.userData.flex = 'knee'
      if (mat.defines?.FACE_ATLAS || mat.defines?.EAR_ROOT || mat.defines?.FUR_SLEEVE || [5,6,9,11,15,16].includes(id)) bake(renderer,part)
      else if(mat.defines?.DENIM_TWILL) part.material=new T.MeshStandardMaterial({
        vertexColors:true, map:mat.uniforms.twill.value, roughness:.88
      })
      else if(mat.defines?.WORKWEAR) part.material=new T.MeshStandardMaterial({
        map:mat.uniforms.clothMap.value, normalMap:mat.uniforms.clothNormal.value, roughness:.62,
        alphaTest:mat.defines.CUTOUT?.5:0, side:mat.side
      })
      else part.material=new T.MeshStandardMaterial({vertexColors:true,roughness:id===2?.6:.94})
      part.name=(part.parent.name||part.parent.parent?.name||'piece')+' '+(id===2?'Hair':mat.defines?.FACE_ATLAS?'Face':id===11?'Plume':id===20||id===3?'Denim':id===13?'Nose':'Mesh')
      part.material.name=part.name
    }
    const bytes=await new GLTFExporter().parseAsync(base,{binary:true,trs:true})
    return await new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result)
      reader.onerror=()=>reject(reader.error)
      reader.readAsDataURL(new Blob([bytes],{type:'model/gltf-binary'}))
    })
  }finally{
    dispose()
    base.traverse(o=>{if(o.isMesh){o.material.map?.dispose();o.material.dispose();o.geometry.dispose()}})
    renderer.dispose()
  }
}
