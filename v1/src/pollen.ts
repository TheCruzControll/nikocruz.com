import * as T from 'three'
// Petals and little flecks of pollen leave the brush, then fall out of view.
export function pollen(scene: T.Scene) {
  const n = 54,
    slots = n + 120,
    positions = new Float32Array(slots * 3),
    props = new Float32Array(slots * 3)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  geometry.setAttribute('petal', new T.BufferAttribute(props, 3))
  const mat = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    uniforms: { size: { value: 1 } },
    vertexShader: `
    attribute vec3 petal;
    varying vec3 a;uniform float size;
    void main(){
      a=petal;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_PointSize=max(1.,size*petal.z);
    }`,
    fragmentShader: `
    varying vec3 a;
    void main(){
     if(a.z<.01)discard;
     vec2 q=gl_PointCoord-.5;
     vec2 p=mat2(cos(a.y),-sin(a.y),sin(a.y),cos(a.y))*q;
     float d=length(vec2(p.x,p.y*1.95));
     if(a.x<.46)d=pow(sqrt(abs(p.x))+sqrt(abs(p.y)),2.);
     else if(a.x>.78)d=length(p)*1.5;
     vec3 tint=a.x<.25?vec3(1.,.992,.83):a.x<.54?vec3(1.,.69,.07):a.x<.85?vec3(1.,.345,.037):vec3(.92,.93,.56);
     gl_FragColor=vec4(tint,1.-smoothstep(.33,.49,d));
    }`,
  })
  const points = new T.Points(geometry, mat)
  points.frustumCulled = false
  scene.add(points)
  const pool = Array.from({ length: n }, () => ({ t: 8, x: 0, y: 0, vx: 0, vy: 0, k: 0, size: 1 }))
  let next = n
  function grain(x: number, y: number, i: number, twist: number, lead: boolean, size = 1) {
    if (next >= slots) return
    const a = next++ * 3
    const tail = 1 - i / 10
    positions[a] = x + 0.003 * i * Math.sin(4 * i + twist)
    positions[a + 1] = y + 0.003 * i * Math.cos(7 * i + twist)
    positions[a + 2] = 1.23
    props[a] = i === 0 ? 0.65 : i % 3 === 1 ? 0.43 : i % 2 === 0 ? 0.73 : 0.9
    props[a + 1] = twist + i * 1.37
    props[a + 2] = size * (lead ? 1 : 0.87) * (i === 0 ? 0.176 : 0.108 * tail)
  }
  let cur = 0,
    dist = 0
  function scatter(p: T.Vector2, count: number) {
    for (let j = 0; j < count; j++) {
      const d = pool[cur],
        a = Math.random() * Math.PI * 2
      d.x = p.x
      d.y = p.y
      d.t = 0
      d.k = Math.random()
      d.size = count >= 20 ? 1.42 : 1
      d.vx = Math.cos(a) * (0.16 + Math.random() * 0.61)
      d.vy = (count > 1 ? 0.24 : 0.4) + Math.sin(a) * 0.49 + Math.random() * 0.45
      cur = (cur + 1) % n
    }
  }
  function trail(p: T.Vector2, d: number) {
    dist += Math.min(d, 0.32)
    if (dist > 0.109) {
      scatter(p, 1)
      dist = 0
    }
  }
  function step(dt: number, size: number, reduced: boolean) {
    let active = !reduced && next > n
    geometry.setDrawRange(0, reduced ? n : next)
    next = n
    mat.uniforms.size.value = size
    for (let i = 0; i < n; i++) {
      const a = pool[i]
      a.t += dt
      if (reduced) a.t = 2
      const t = a.t
      if (t > 1) {
        props[i * 3 + 2] = 0
        continue
      }
      active = true
      a.x += (a.vx + 0.105 * Math.sin(t * 9 + a.k * 18)) * dt
      a.y += (a.vy - t * 1.45) * dt
      const k = 3 * i
      positions[k] = a.x
      positions[k + 1] = a.y
      positions[k + 2] = 1.24
      props[k] = a.k
      props[k + 1] = a.k * 9 + t * a.vx * 12
      props[k + 2] = a.size * (0.048 + 0.065 * (1 - a.k)) * Math.min(1, t * 13, (1 - t) * 2)
    }
    points.visible = active
    geometry.attributes.position.needsUpdate = geometry.attributes.petal.needsUpdate = active
    return active
  }
  return { trail, scatter, grain, step }
}
