import * as T from 'three'
import { Piece } from './village.mjs'
import { paintedPiece } from './perch.mjs'
import { toolGeometry } from './garments.mjs'

const color=hex=>({rgb:new T.Color(hex)})
const indigo=color('#293658'), brass=color('#f2bf5e'), glass=color('#58b1cc'), gleam=color('#e7ffff')

// The hinge and eyepieces are one draw. Both barrels point along local +Z.
function binoculars(){
  const p=new Piece()
  for(const s of [-1,1]){
    const x=.204*s
    p.loft([[-.063,.001,.001,x],[-.06,.107,.107,x],[.029,.119,.119,x],
      [.113,.146,.146,x],[.221,.145,.145,x],[.232,.114,.114,x],
      [.215,.001,.001,x]],indigo,1,18)
    p.loft([[.17,.146,.146,x],[.193,.148,.148,x]],brass,1,18)
    p.ball([x,.228,0],[.11,.02,.11],glass)
    p.ball([x-.037,.248,-.047],[.041,.008,.025],gleam,8,5)
  }
  p.line([[-.23,.06,0],[0,.064,-.022],[.23,.06,0]],indigo,.047)
  p.ball([0,.066,-.031],[.051,.086,.051],brass,10,6)
  const gear=paintedPiece(p)
  gear.geometry.rotateX(Math.PI/2)
  // A little pair of opera-glass handles spans the gap from the large
  // head to each short paw. Each handle ends exactly inside its grip.
  for(const side of [-1,1]){
    const handle=new T.Mesh(new T.CylinderGeometry(.036,.03,1,9),
      new T.MeshStandardMaterial({color:'#394569',roughness:.64}))
    handle.name=side<0?'left':'right'
    gear.add(handle)
  }
  return gear
}

// Keep the supplied hoop, pouch, glass and handle meshes. At meadow size
// distinct dyes and translucent surfaces survive minification better than
// the texture's subpixel threads. The common origin is inside the grip.
function handTool(net){
  const g=toolGeometry(net?'net':'lens')
  const {position}=g.attributes
  const solid=[],clear=[],colors=[]
  const wood=new T.Color(net?'#c9883f':'#734127')
  const rim=new T.Color(net?'#e34c34':'#334372')
  const transparent=new T.Color(net?'#fffce6':'#a1e8ff')
  const pane=i=>net?i>=206&&i<352:i>=283
  for(let i=0;i<position.count;i++){
    const handle=net?i>=376:i<48
    colors.push(...(pane(i)?transparent:handle?wood:rim).toArray())
  }
  for(let i=0;i<g.index.count;i+=3){
    const a=g.index.getX(i)
    ;(pane(a)?clear:solid).push(a,g.index.getX(i+1),g.index.getX(i+2))
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(solid.concat(clear))
  g.addGroup(0,solid.length,0)
  g.addGroup(solid.length,clear.length,1)
  g.rotateX(Math.PI)
  if(net)g.rotateY(-Math.PI/2)
  const scale=net?.111:.196
  g.scale(scale,scale,scale)
  const core=new T.MeshStandardMaterial({vertexColors:true,roughness:.76,side:T.DoubleSide})
  const mesh=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:net?.37:.54,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
  const item=new T.Mesh(g,[core,mesh])
  if(net){
    // Draw the cross threads on the actual curved netting, leaving room
    // to see the butterfly flutter through it.
    mesh.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 weave;\n'+shader.vertexShader.replace('#include <uv_vertex>','weave=uv;')
      shader.fragmentShader='varying vec2 weave;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 uvGrid = vec2(weave.x+weave.y, weave.x-weave.y)*6.;
        vec2 lines=abs(fract(uvGrid)-.5)/max(fwidth(uvGrid),vec2(.01));
        diffuseColor.a *= .56 + .91*(1.-smoothstep(0.,.85,min(lines.x,lines.y)));
      `)
    }
  }else{
    const light=new Piece()
    light.line([[-.105,.33,.035],[-.087,.378,.04],[-.048,.407,.037]],gleam,.017,6)
    item.add(paintedPiece(light))
  }
  return item
}

export function equip(rig,kind){
  const gear=kind==='birdwatch'?binoculars():handTool(kind==='net')
  gear.name=kind
  rig.base.add(gear)
  return gear
}

export function putAway(m){
  if(!m?.gear)return
  m.gear.removeFromParent()
  m.gear.traverse(o=>{
    o.geometry?.dispose()
    if(Array.isArray(o.material))for(const mat of o.material)mat.dispose()
    else o.material?.dispose()
  })
  m.gear=null
}
