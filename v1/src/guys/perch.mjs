import * as T from 'three'
import { Piece } from './village.mjs'
import { shadow } from './pose.mjs'
import { seatTilt, seatLevel, coatDepth, coatThickness } from './seat.mjs'

const tone = hex => ({ rgb: new T.Color(hex) })
const oak = tone('#c98348'), cut = tone('#e7aa63'), dark = tone('#854322')
const brass = tone('#fcd484'), blue = tone('#324870'), fold = tone('#516a99')
const stitch = tone('#ffdda5')
const sides = [-1,1]

// Rounded boards share a mesh. The folded coat has its own pivot at the
// seat so the top sinks when occupied and the underside stays on the wood.
export function board(p, x, y, z, w, h, d, color) {
  const r = Math.min(.024, h*.28, d*.2)
  p.loft([
    [y,.001,.001,x,z,.52], [y,w-r,d-r,x,z,.66],
    [y+r,w,d,x,z,.82], [y+h-r,w,d,x,z],
    [y+h,w-r,d-r,x,z,1.06], [y+h,.001,.001,x,z,1.08],
  ], color, .21, 24)
}
export function paintedPiece(p) {
  return new T.Mesh(p.finish().g, new T.MeshStandardMaterial({vertexColors:true,roughness:.84}))
}

export const seatOffset = .65
export function makeBench() {
  const p = new Piece()
  for (const s of sides) {
    for (const side of sides) {
      board(p, s*.92, -.052, side*.172, .066, .437, .057, dark)
      board(p, s*.92, -.012, side*.172, .073, .069, .064, oak)
    }
    board(p,s*.92,.269,0,.096,.081,.348, oak)
    p.ball([s*.92,.306,.347],[.024,.024,.012],brass)
  }
  board(p,0,.115,-.043,1.039,.088,.056, dark)
  for(const [i,z] of [-.221,0,.221].entries()){
    board(p,0,.343,z,2*seatOffset,.103,.106,i===1?oak:cut)
    for(const s of sides)p.ball([s*1.068,.447,z],[.021,.009,.021],dark)
  }
  // Two folds, one turned-up sleeve and a selvedge edge.
  const coat = new Piece()
  board(coat,0,0,0,.4,.093,.266,blue)
  board(coat,0,.082,-.008,.382,coatThickness-.082,.237,fold)
  // Let a buttoned sleeve hang past the board. The fabric under the
  // sitter stays at the same level when the paw presses the upper fold.
  coat.sweep([[-.054,.141,-.085,.11,.036],[-.118,.17,.143,.125,.036],
    [-.186,.141,.259,.131,.042],[-.247,.059,.345,.107,.038],
    [-.266,-.054,.365,.097,.018]],blue,16,18,[0,.7,-1])
  coat.loft([[-.128,.001,.001,-.28,.367,.52],[-.127,.099,.032,-.28,.367,.7],
    [-.116,.109,.039,-.28,.365],[-.027,.11,.041,-.26,.362],
    [-.018,.102,.033,-.26,.36]],fold,.37,16)
  for(const x of [-.39,-.11,-.02,.07,.16,.25]){
    coat.line([[x,.06,.269],[x+.056,.06,.269]],stitch,.006,2)
  }
  coat.line([[-.366,-.099,.394],[-.28,-.097,.406],[-.194,-.094,.394]],stitch,.006,5)
  coat.ball([-.231,-.056,.405],[.026,.026,.012],brass)
  const root=new T.Group(), jacket=paintedPiece(coat), wood=paintedPiece(p)
  wood.rotation.x=seatTilt
  jacket.rotation.x=seatTilt
  jacket.position.set(seatOffset,seatLevel,coatDepth)
  const shade=shadow()
  shade.scale.set(2.11,1.55,1)
  shade.position.set(.038,.003,-.11)
  root.add(shade,wood,jacket)
  // A seated resident occludes light on the board, or on the upper
  // fold of the jacket as that fold compresses. Keep the patch inside
  // the seat even when the hill camera flattens the depth.
  const patch=new T.PlaneGeometry(.78,.442)
  const contacts=sides.map(s=>{
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{strength:{value:0}},
      vertexShader:`
        varying vec2 offset;
        void main(){
          offset=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 offset;
        uniform float strength;
        void main(){
          float r=dot(offset,offset);
          float weight=1.-smoothstep(.07,1.,r);
          gl_FragColor=vec4(.045,.022,.014,weight*strength);
          #include <colorspace_fragment>
        }`,
    })
    const patchMesh=new T.Mesh(patch,material)
    patchMesh.rotation.x=seatTilt-Math.PI/2
    patchMesh.position.x=s*seatOffset
    patchMesh.visible=false
    root.add(patchMesh)
    return patchMesh
  })
  function support(i,amount){
    const foot=contacts[i]
    foot.visible=amount>0
    const height=i?coatThickness*jacket.scale.y:0
    foot.position.z=i?coatDepth:.04
    foot.position.y=seatLevel+.006+height/Math.cos(seatTilt)-(i?0:foot.position.z*Math.tan(seatTilt))
    foot.material.uniforms.strength.value=.48*amount
  }
  return {root,jacket,support}
}
