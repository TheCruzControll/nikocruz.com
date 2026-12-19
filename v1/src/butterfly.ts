import * as T from 'three'

// Paired forewings and hindwings hinge at the thorax. The stroke that
// brushes the grass can dislodge this one small visitor.
export function butterfly(color = 0x3075eb) {
  const pigment = new T.Color(color).convertLinearToSRGB()
  const body = new T.Group()
  const wings = [new T.Group(), new T.Group()]
  const dark = new T.MeshBasicMaterial({ color: 0x483025 })
  const thorax = new T.Mesh(new T.SphereGeometry(0.009, 8, 10), dark)
  thorax.scale.set(1, 7, 0.91)
  body.add(thorax, ...wings)
  for (const [side, hinge] of wings.entries()) {
    const sign = side ? 1 : -1
    const antenna = new T.QuadraticBezierCurve3(
      new T.Vector3(0, 0.047, 0),
      new T.Vector3(sign * 0.028, 0.116, 0.009),
      new T.Vector3(sign * 0.041, 0.117, 0.01),
    )
    body.add(new T.Mesh(new T.TubeGeometry(antenna, 7, 0.0022, 4, false), dark))
    for (const upper of [true, false]) {
      const xyz: number[] = [],
        uv: number[] = [],
        indices: number[] = []
      for (let row = 0; row <= 40; row++) {
        const v = row / 40
        const theta = upper ? -0.14 + v * 1.43 : -1.43 + v * 1.66
        const profile = upper
          ? 0.086 + 0.095 * Math.pow(Math.sin(v * Math.PI), 0.65) * (0.36 + 1.39 * v)
          : 0.061 + 0.064 * Math.pow(Math.sin(v * Math.PI), 0.46)
        const size = profile * (1 + 0.014 * Math.cos(v * 42))
        for (let col = 0; col <= 6; col++) {
          const t = col / 6
          const k = xyz.length / 3
          xyz.push(
            sign * Math.cos(theta) * size * t,
            Math.sin(theta) * size * t,
            0.039 * t * t +
              0.009 * t * Math.sin(v * 8) +
              0.003 * t * Math.sin(v * 41) +
              (upper ? 0.008 : 0),
          )
          uv.push(t, v)
          if (col && row) indices.push(k - 8, k - 7, k, k - 8, k, k - 1)
        }
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      g.setIndex(indices)
      g.computeVertexNormals()
      // Ribbed, cupped membranes with light passing through the distal scales.
      const material = new T.ShaderMaterial({
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        forceSinglePass: true,
        uniforms: { pigment: { value: pigment } },
        vertexShader: `
        varying vec2 a;
        varying vec3 direction;
        void main(){
         a=uv;direction=normalMatrix*normal;
         gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
        fragmentShader: `
        uniform vec3 pigment;
        varying vec2 a;
        varying vec3 direction;
        void main(){
          vec3 n=normalize(direction+vec3(0.,0.,.0001));
          if(n.z<0.)n=-n;
          vec3 incident=normalize(vec3(-.82,.56,.53));
          float warmth=dot(n,incident);
          float rib=sin(37.*a.y+3.8*a.x+sin(a.y*19.));
          float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
          float dist=smoothstep(.29,.99,a.x);
          vec3 c=mix(pigment*.42+vec3(.055,.029,.025),pigment, smoothstep(0.,.54,a.x));
          c*=.76+.42*max(0.,warmth)+.24*n.z;
          c+=vec3(.24,.33,.31)*dist*(.64+.36*rib);
          c+=vec3(.24,.18,.11)*pow(max(0.,dot(n,normalize(incident+vec3(0.,0.,1.)))),6.);
          c*=1.-.26*smoothstep(.67,.986,rib);
          float eyespot=length(vec2(a.x-.78,(fract(a.y*5.)-.5)*.26));
          c=mix(c,c*.29,.44*(1.-smoothstep(.028,.065,eyespot)));
          c=mix(c,vec3(1.,.955,.78),.78*(1.-smoothstep(.014,.041,eyespot)));
          float fringe=smoothstep(.891,1.,a.x);
          c=mix(c,pigment*.77+vec3(.11,.05,.02),.54*fringe);
          c+=grain*.20;
          gl_FragColor=vec4(c,.975-.19*dist-.12*fringe);
        }`,
      })
      hinge.add(new T.Mesh(g, material))
    }
  }
  function flap(f: number) {
    const angle = f > 0.92 ? 0.92 + 0.28 * Math.tanh((f - 0.92) / 0.28) : f
    wings[0].rotation.y = angle
    wings[1].rotation.y = -angle
  }
  return { body, flap, pigment }
}

export function shadow(width: number, strength = 0.12) {
  const geo = new T.PlaneGeometry(width * 1.98, 0.295)
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
  varying vec2 at;
  void main(){
    at=uv-.5;
    vec4 p=vec4(position,1.);
    #ifdef USE_INSTANCING
      p=instanceMatrix*p;
    #endif
    gl_Position=projectionMatrix*modelViewMatrix*p;
  }`,
    fragmentShader: `
   varying vec2 at;
   void main(){
     gl_FragColor=vec4(vec3(.12,.16,.062),${strength.toFixed(3)}*exp(-dot(at,at)*20.));
   }`,
  })
  return new T.Mesh(geo, m)
}
