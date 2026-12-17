import * as T from 'three'
import { generator } from './layout'

export type Weather = {
  time: T.IUniform<number>
  trail: T.IUniform<boolean>
  stroke: T.Vector4[]
  contact: T.Vector4
}
export function weatherUniforms(w: Weather) {
  return {
    time: w.time,
    trail: w.trail,
    stroke: { value: w.stroke },
    contact: { value: w.contact },
  }
}

// In the plane of the name. A stroke affects neighboring blades on the same
// face. A second, independent low-frequency field moves the leaves at rest.
export const wind = /* glsl */ `
 uniform float time;
 uniform vec4 stroke[8],contact;
 uniform bool trail;
 // Contact lives as long as the pointer. The separate wake fades behind it.
 vec3 brush(vec2 p, float spread){
   if (!trail && contact.z==0.) return vec3(0.);
   vec2 v=(p-contact.xy)/spread;
   float tip=(1.-smoothstep(.002,.135,dot(v,v)))*contact.z;
   vec2 d=tip*(v*4.15+vec2(contact.w,.34));
   float amount=tip;
   if (!trail) return vec3(d/max(1.,amount),min(1.,amount));
   for(int i=0;i<8;i++){
     vec2 delta = (p-stroke[i].xy)/spread;
     float k = (1.-smoothstep(.002,.14,dot(delta,delta))) * stroke[i].z;
     float w=k*k;
     d+=w*(delta*3.45+vec2(stroke[i].w,.26));
     amount+=w;
   }
   return vec3(d/max(1.,amount),min(1.,amount));
 }
 vec3 brush(vec2 p){return brush(p,1.);}
 // Signed, overlapping eddies. The mean lateral force is zero.
 float gust(vec3 p) {
   vec2 q=p.xy+vec2(.47,-.28)*p.z;
   float turn=.67*sin(q.y*4.7+q.x*1.9)+.44*cos(3.6*q.x-2.2*q.y);
   float broad=sin(2.45*q.x+turn-time*1.46);
   float local=sin(4.4*q.y-3.1*q.x+time*1.89+turn);
   float lull=.68+.32*cos(time*.97-1.3*q.y+2.1*q.x);
   return lull*(.29*broad+.16*local)+.044*sin(11.*q.x+7.*q.y+time*2.61);
 }
`
const surface = /*glsl*/ `
 varying vec3 tint;
 void main(){
   float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
   gl_FragColor=vec4(tint+grain*.034,1.);
 }
`
const blade = /*glsl*/ `
 attribute vec4 leaf;
 attribute vec4 root;
 attribute vec3 tone;
 attribute vec3 axis;
 varying vec3 tint;
 void main(){
  vec3 normalW=mat3(modelMatrix)*axis;
  vec3 p=(modelMatrix*vec4(root.xyz,1.)).xyz;
  float t=position.y, t2=t*t;
  vec3 force = brush(p.xy);
  float wind=gust(p);
  float fringe=sin(leaf.w+time*5.1+p.y*8.)*wind;
  vec2 comb=force.xy*1.62+vec2(wind*.78+fringe*.31,fringe*.24);
  float h=root.w;
  vec3 hair=normalW*.83+vec3(leaf.y,leaf.z,.04);
  vec2 lean=comb+vec2(.068*sin(leaf.w),.034);
  p+=hair*h*(t-.42*force.z*t2-.08*abs(wind)*t2);
  p.xy+=h*lean*t2;
  // Cross-section rotates with the direction of the bent tip.
  vec2 tangent=hair.xy+lean*t*1.7;
  vec2 width=vec2(-tangent.y,tangent.x)/max(.24,length(tangent));
  p.xy+=width*position.x*leaf.x;
  float sun=dot(normalW,normalize(vec3(-.55,.84,.37)));
  float sky=.21+.79*sqrt(clamp(.54+.46*normalW.y,0.,1.));
  float grazing=pow(max(0.,1.-abs(normalW.z)),3.);
  float glint=clamp(.72*force.z+.24*abs(wind)+.08*fringe,0.,1.);
  vec3 c=tone*(.48+.57*max(0.,sun)+.26*sky);
  c*=vec3(.51,.63,.69)+vec3(.63,.52,.39)*t;
  c+=vec3(.17,.179,.064)*(grazing*max(.0,normalW.y)+glint)*t;
  c+=vec3(.11,.08,.036)*position.x*leaf.y;
  tint=c;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`

export type Root = { p: T.Vector3; n: T.Vector3; occlusion: number }
export function field(
  geometry: T.BufferGeometry,
  weather: Weather,
  index: number,
  simple: boolean,
) {
  const rnd = generator(923 + index * 369)
  const pos = geometry.getAttribute('position'),
    nor = geometry.getAttribute('normal')
  const colors = geometry.getAttribute('color'),
    faces = geometry.getIndex()!
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  // Area-weighted sampling including the sides of the letters. The backs never face the camera.
  const areas = new Float32Array(faces.count / 3)
  let area = 0
  for (let j = 0; j < faces.count; j += 3) {
    const i = faces.getX(j)
    a.fromBufferAttribute(pos, i)
    b.fromBufferAttribute(pos, faces.getX(j + 1)).sub(a)
    c.fromBufferAttribute(pos, faces.getX(j + 2)).sub(a)
    if (nor.getZ(i) > -0.52) area += b.cross(c).length() * 0.5
    areas[j / 3] = area
  }
  const total = Math.round(area * (simple ? 10500 : 18500))
  const roots = new Float32Array(total * 4),
    leaves = new Float32Array(total * 4)
  const tones = new Float32Array(total * 3),
    axes = new Float32Array(total * 3)
  const seeds: Root[] = []
  let tr = 0
  for (let j = 0; j < total; j++) {
    const k = ((j + rnd()) * area) / total
    while (areas[tr] < k && tr + 1 < areas.length) tr++
    const u = faces.getX(tr * 3),
      v = faces.getX(tr * 3 + 1),
      w = faces.getX(tr * 3 + 2)
    const r = Math.sqrt(rnd()),
      s = rnd() * r
    const mix = (buf: T.BufferAttribute | T.InterleavedBufferAttribute, target: T.Vector3) => {
      target.fromBufferAttribute(buf, u).multiplyScalar(1 - r)
      target.addScaledVector(c.fromBufferAttribute(buf, v), r - s)
      target.addScaledVector(c.fromBufferAttribute(buf, w), s)
    }
    mix(pos, a)
    mix(nor, b)
    b.normalize()
    const occ = colors.getX(u)
    const x = a.x,
      y = a.y,
      z = a.z
    const part = x * 9 + y * 3.7 + index * 4 + 1.03 * Math.sin(y * 7 + z * 8)
    const patch = 0.5 + 0.5 * Math.sin(part) * Math.cos(5 * y - z * 8 - index)
    // A few millimeters of shared root direction, then a finer tuft direction.
    const tuft = Math.sin(part * 4 + y * 12) * Math.cos(y * 36 + x * 3 + 4 * z)
    const curl = 0.42 * Math.sin(part * 1.5 + 6 * z) + tuft * 0.22
    const tip = rnd(),
      variation = rnd()
    const long = tip > 0.92
    const height =
      (0.023 + tip * 0.034 + (long ? 0.035 * variation : 0)) * (1 + 0.32 * tuft + 0.22 * patch)
    const width = (0.0029 + rnd() * 0.0034) * (long ? 0.66 : 1)
    const shine = (0.72 + 0.36 * rnd() + 0.18 * tuft) * occ
    const warm = long && rnd() > 0.73
    // Fill the instanced attributes in place. Do not allocate four tiny
    // arrays for every blade while the opening scene is being assembled.
    // Each quarter covers the entire letter. A slower device can draw a
    // shorter prefix of the buffers without shaving one end of the glyph.
    const group = j % 4
    const slot = group * Math.floor(total / 4) + Math.min(group, total % 4) + (j >>> 2)
    const q = 4 * slot,
      t = 3 * slot
    roots[q] = x - 0.003 * b.x
    roots[q + 1] = y - 0.003 * b.y
    roots[q + 2] = z - 0.003 * b.z
    roots[q + 3] = height
    b.toArray(axes, t)
    leaves[q] = width
    leaves[q + 1] = curl + (rnd() - 0.5) * 0.85
    leaves[q + 2] = 0.26 + (rnd() - 0.5) * 0.81 + 0.2 * Math.sin(part * 1.2)
    leaves[q + 3] = rnd() * 6.28
    tones[t] = (0.19 + 0.24 * patch + 0.2 * variation + (warm ? 0.32 : 0)) * shine
    tones[t + 1] = (0.37 + 0.22 * patch + 0.23 * variation + (warm ? 0.13 : 0)) * shine
    tones[t + 2] = (0.13 + 0.12 * variation + 0.025 * patch + (warm ? 0.13 : 0)) * shine
    if (j % 9 === 0 && b.z > -0.035 && b.y > -0.54)
      seeds.push({ p: a.clone(), n: b.clone(), occlusion: occ })
  }
  const blades = new T.InstancedBufferGeometry()
  // At phone scale the blade is only a few pixels long. One bend and
  // a tapered tip keep the shape at three triangles instead of five.
  blades.setIndex(
    simple ? [0, 1, 2, 2, 1, 3, 2, 3, 4] : [0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6],
  )
  blades.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      simple
        ? [-1, 0, 0, 1, 0, 0, -0.67, 0.56, 0, 0.67, 0.56, 0, 0, 1, 0]
        : [
            -1, 0, 0, 1, 0, 0, -0.84, 0.35, 0, 0.84, 0.35, 0, -0.44, 0.76, 0, 0.44, 0.76, 0, 0, 1,
            0,
          ],
      3,
    ),
  )
  for (const [name, values, size] of [
    ['root', roots, 4],
    ['leaf', leaves, 4],
    ['axis', axes, 3],
    ['tone', tones, 3],
  ] as const) {
    blades.setAttribute(name, new T.InstancedBufferAttribute(values, size))
  }
  blades.instanceCount = total
  const uniforms = weatherUniforms(weather)
  const grass = new T.Mesh(
    blades,
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      vertexShader: wind + blade,
      fragmentShader: surface,
    }),
  )
  grass.frustumCulled = false
  const heart = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      vertexColors: true,
      vertexShader: `
    varying vec3 tint;
    void main(){
     vec3 n=mat3(modelMatrix)*normal;
     float sun=max(0.,dot(n,normalize(vec3(-.55,.84,.37))));
     vec4 p=modelMatrix*vec4(position,1.);
     tint=(vec3(.069,.172,.068)+sun*vec3(.142,.137,.025))*color.r;
     gl_Position=projectionMatrix*viewMatrix*p;
    }`,
      fragmentShader: surface,
    }),
  )
  return { grass, heart, seeds }
}
