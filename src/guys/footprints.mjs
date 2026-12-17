import { Matrix4, Vector3 } from 'three'

// Project two contact points on each sole down onto the hillside. Work
// relative to the actor's anchor, before the hill compresses depth for
// compositing. A carried resident moves up independently of that anchor.
export function footprints() {
  const inverse = new Matrix4()
  const worldToFoot = new Matrix4()
  const pads = Array.from({length:4},()=>new Vector3())
  function project(anchor,rig) {
    inverse.copy(anchor.matrixWorld).invert()
    const kind=rig.recipe.shoes
    const reach=kind==='Paws'?.074:kind==='Wraps'?.102:.166
    for(let i=0;i<2;i++){
      worldToFoot.multiplyMatrices(inverse,rig.feet[i].matrixWorld)
      pads[2*i].set(0,-.158,-.038).applyMatrix4(worldToFoot)
      pads[2*i+1].set(0,-.158,reach).applyMatrix4(worldToFoot)
    }
    return pads
  }
  return {pads,project}
}

// Sample the skyline over the two halves of the shadow in rig units.
// A silhouette at the edge of the ridge must not cast a shadow on the sky.
export function shadowEdge(samples, { sky, w, h }, anchor) {
  const {position,scale,rotation}=anchor
  const slope=Math.sin(rotation.z)
  for(let i=0;i<samples.length;i++){
    const x=(i-2)*.5
    const u=.5+(position.x+x*scale.x)/w
    samples[i]=(sky(u)*h-position.y)/scale.y-slope*x
  }
}

// The broad shadow falls away from the window. A smaller contact darkens
// only under the planted part of each foot. A lifted foot fades by height.
export const groundContact=`
  uniform float strength;
  uniform float width;
  uniform vec3 pads[4];
  uniform vec2 footing;
  uniform float horizon[5];
  varying vec2 v;
  float pad(vec2 p,vec3 sole,float level) {
    vec2 d=(p-vec2(sole.x,level-sole.z*.164))*vec2(1.,1.96)/width;
    float height=max(sole.y-level+sole.z*.095-.009,0.);
    return exp(-dot(d,d)*54.-height*19.);
  }
  void main(){
    vec2 p=(v-.5)*vec2(1.95,.7367)+vec2(.006,-.017);
    float left=max(pad(p,pads[0],footing.x),pad(p,pads[1],footing.x));
    float right=max(pad(p,pads[2],footing.y),pad(p,pads[3],footing.y));
    float height=max(0.,min(min(pads[0].y,pads[1].y)-footing.x,min(pads[2].y,pads[3].y)-footing.y));
    vec2 q=(p-vec2(-.126,-.028))*vec2(1.18,2.56);
    float shade=.426*exp(-dot(q,q)*2.83-height*2.86);
    float u=clamp(2.+2.*p.x,0.,3.999);
    int i=int(u);
    float edge=mix(horizon[i],horizon[i+1],fract(u));
    float terrain=smoothstep(-.012,.063,edge-p.y);
    float contact=.56*max(left,right);
    vec2 fade=smoothstep(vec2(.0),vec2(.095),min(v,1.-v));
    gl_FragColor=vec4(.062,.087,.04,min(.76,strength*(contact+shade))*fade.x*fade.y*terrain);
  }`
