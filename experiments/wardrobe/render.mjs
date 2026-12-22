// One interleaved orthographic triangle stream shared by WebGL and the CPU proof renderer.
const W=512,H=1024
// Material-space texture. Four components of the diagonal dobby repeat are
// combined with yarn noise. The reverse uses a smoother, directional satin.
export function paint(){
  const gen=weave()
  let step
  do { step=gen.next() } while(!step.done)
  return step.value
}
function* weave(){
  const tex=new Uint8ClampedArray(W*H*4)
  let seed=7385
  const rand=()=>((seed=seed*16807%2147483647)/2147483647-.5)
  const {cos,sin,PI}=Math
  for(let y=0;y<H;y++){
    if(y&&!(y%128))yield
    for(let x=0;x<W;x++){
    const phase=(x+.67*y+.67*sin(y*.22)+.44*sin(x*.37)+.62*sin(.12*y+.19*x))*PI/7.9
    const pile=rand()+rand()*.6+rand()*.3
    const warp=1.2-5.1*Math.pow((1+cos(phase))*.5,8)+.51*cos(.32*y-.29*x)+.55*sin(phase)
    const thread=(x%3===0?1:-.35)*cos(2.2*y)+sin(x*2.59-y*1.6)
    const signal=y>=512?4*pile+3*sin(x*2.5):2.57*warp+18*pile+6*thread+2.8*sin(.62*x-.42*y)
    const v=128+signal,idx=(y*W+x)*4
    tex[idx]=v+rand()*3;tex[idx+1]=v;tex[idx+2]=v+rand()*4;tex[idx+3]=255
  }
  }
  return new Uint8Array(tex.buffer)
}
// Initialize once in Node. The browser yields between strips during startup.
let atlas=typeof document==='undefined'?paint():null
export async function prepareFabric(){
  if(atlas)return
  const task=weave()
  for(let result=task.next();;result=task.next()){
    if(result.done){atlas=result.value;return}
    await new Promise(resolve=>setTimeout(resolve,0))
  }
}
export class Batch{
  constructor(){this.buf=new Float32Array(41000*3*8)}
  begin(yaw,pitch,scale,x=0,y=0){
    this.studio=0;this.n=0;this.c=Math.cos(yaw);this.s=Math.sin(yaw);this.cp=Math.cos(pitch);this.sp=Math.sin(pitch)
    this.scale=scale; this.x=x; this.y=y
  }
  project([x,y,z]){
    const d=z*this.c-x*this.s
    return [(x*this.c+z*this.s)*this.scale+this.x,(y*this.cp-d*this.sp)*this.scale+this.y,d*this.cp+y*this.sp]
  }
  // Recover the actual closest intersection in garment coordinates. A drag
  // outside the silhouette must never select a panel on the other side.
  pick(x,y){
    let z=-Infinity
    const b=this.buf
    for(let i=0;i<this.n;i+=24){
      const ax=b[i],ay=b[i+1],bx=b[i+8],by=b[i+9],cx=b[i+16],cy=b[i+17]
      const d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
      if(Math.abs(d)<1e-6)continue
      const u=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/d
      const v=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/d
      if(u<0||v<0||u+v>1)continue
      z=Math.max(z,u*b[i+2]+v*b[i+10]+(1-u-v)*b[i+18])
    }
    if(!Number.isFinite(z))return null
    return this.localVector((x-this.x)/this.scale,(y-this.y)/this.scale,z)
  }
  localVector(x,y,z){
    const d=z*this.cp-y*this.sp
    return [x*this.c-d*this.s,y*this.cp+z*this.sp,x*this.s+d*this.c]
  }
  tri(a,b,c,color,l=1,kind=0){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],ex=c[0]-a[0],ey=c[1]-a[1],ez=c[2]-a[2]
    let nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex
    const inv=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1)
    nx*=inv;ny*=inv;nz*=inv
    for(const p of [a,b,c]){
      if(p[5]!=null){nx=p[5];ny=p[6];nz=p[7]}
      this.vertex(this.buf,this.n,p,color,l,kind,nx,ny,nz)
      this.n+=8
    }
  }
  // A smooth grid shares its vertices across up to six neighboring
  // triangles. Shade once, then expand the indexed corners into the VBO.
  vertex(out,n,p,color,l,kind,nx,ny,nz){
      const vx=nx*this.c+nz*this.s,vz=nz*this.c-nx*this.s,vy=ny*this.cp-vz*this.sp
      const facing=vz*this.cp+ny*this.sp,sg=facing<0?-1:1
      const key=sg*(-.58*vx-.56*vy+.59*facing)
      const fill=sg*(.85*vx-.48*vy+.2*facing)
      const edge=1-Math.abs(facing)
      const spec=sg*(-.32*vx-.38*vy+.866*facing)
      const satin=kind<=1?kind:0
      const diffuse=.51+.65*Math.max(-.21,key)+.35*Math.max(0,fill)
      let shade=l*diffuse,glow=l*((.07+.15*satin)*Math.pow(Math.max(0,spec),9)+.052*edge*edge)
      if(this.studio&&kind!==2){
        // Broad overhead softbox and lateral fill. The outer layer is brushed
        // and the yoke has a lower sheen than the lining.
        const overhead=Math.max(0,sg*(.22*vx-.87*vy+.44*facing))
        const soft=Math.max(0,sg*(-.37*vx-.54*vy+.754*facing))
        const sheen=soft*soft*soft*soft
        const weight=this.studio*.86
        const height=Math.max(0,Math.min(1,.51-p[1]/455))
        const occlusion=p[8]??1
        const topLight=.71+.48*height
        shade=l*occlusion*(diffuse*(1-weight)+weight*topLight*(.24+.55*Math.max(0,key)+.24*Math.max(0,fill)+.72*overhead))
        glow=glow*(1-weight)+weight*l*occlusion*(.019+.17*sheen*sheen+(.05+.17*satin)*edge*edge)*topLight
      }
      if(kind===2){
        shade=l*(.35+.52*Math.max(0,key)+.14*vy)
        glow=.41*Math.pow(Math.max(0,spec),18)+.15*Math.pow(Math.max(0,fill),6)
      }
      if(kind===3)glow*=.27
      const lit=glow*(kind===2?235:128)
      const d=p[2]*this.c-p[0]*this.s
      const x=p[0], y=p[1],u=p[3]??.5,v=p[4]??.5
      out[n++]=(x*this.c+p[2]*this.s)*this.scale+this.x
      out[n++]=(y*this.cp-d*this.sp)*this.scale+this.y
      out[n++]=d*this.cp+y*this.sp
      out[n++]=(color[0]*shade+lit*.92)/255; out[n++]=(color[1]*shade+lit*.96)/255;out[n++]=(color[2]*shade+lit)/255
      out[n++]=kind===2?0:u*.96+.02
      out[n++]=kind===2?0:v*.48+.01+(kind>=.5?.5:0)
  }
  emit(p){
    const b=this.buf,i=this.n
    b[i]=p[0];b[i+1]=p[1];b[i+2]=p[2];b[i+3]=p[3]
    b[i+4]=p[4];b[i+5]=p[5];b[i+6]=p[6];b[i+7]=p[7]
    this.n+=8
  }
  quad(a,b,c,d,color,l,k){this.tri(a,b,c,color,l,k);this.tri(a,c,d,color,l,k)}
}
export function gpu(canvas){
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:false})
  if(!gl)return
  const program=gl.createProgram(), vbo=gl.createBuffer(),tex=gl.createTexture()
  function shader(type,source){
    const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh)
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
    gl.attachShader(program,sh);gl.deleteShader(sh)
  }
  shader(gl.VERTEX_SHADER,`attribute vec3 point,tint;attribute vec2 uv;uniform vec2 size; varying mediump vec3 ink;varying mediump vec2 st;
  void main(){gl_Position=vec4(point.xy/size*vec2(2.,-2.)+vec2(-1.,1.),-point.z/600.,1.);ink=tint;st=uv;}`)
  shader(gl.FRAGMENT_SHADER,`precision mediump float;uniform sampler2D cloth;varying vec3 ink;varying vec2 st;
  void main(){vec3 c=ink*(st.x==0.?vec3(1.):texture2D(cloth,st).rgb*1.992);
  gl_FragColor=vec4(max(vec3(.012),c),1.);}`)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL)
  gl.bindTexture(gl.TEXTURE_2D,tex)
  for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR)
  for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,atlas)
  gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  for(const [name,n,offset] of [['point',3,0],['tint',3,12],['uv',2,24]]){
    const id=gl.getAttribLocation(program,name)
    gl.enableVertexAttribArray(id);gl.vertexAttribPointer(id,n,gl.FLOAT,false,32,offset)
  }
  const timer=gl.getExtension('EXT_disjoint_timer_query')
  const pending=[]
  const size=gl.getUniformLocation(program,'size')
  return {draw(batch,times){
    let query
    if(times&&timer){
      while(pending.length&&timer.getQueryObjectEXT(pending[0],timer.QUERY_RESULT_AVAILABLE_EXT)){
        const item=pending.shift()
        if(!gl.getParameter(timer.GPU_DISJOINT_EXT)) times.push(timer.getQueryObjectEXT(item,timer.QUERY_RESULT_EXT)/1e6)
        timer.deleteQueryEXT(item)
      }
      if(pending.length<6){
        query=timer.createQueryEXT()
        timer.beginQueryEXT(timer.TIME_ELAPSED_EXT,query)
      }
    }
    gl.viewport(0,0,canvas.width,canvas.height);gl.uniform2f(size,canvas.width,canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.bufferData(gl.ARRAY_BUFFER,batch.buf.subarray(0,batch.n),gl.DYNAMIC_DRAW)
    gl.drawArrays(gl.TRIANGLES,0,batch.n/8)
    if(query){timer.endQueryEXT(timer.TIME_ELAPSED_EXT);pending.push(query)}
  },dispose(){for(const q of pending) timer.deleteQueryEXT(q);gl.deleteTexture(tex);gl.deleteBuffer(vbo);gl.deleteProgram(program)}}
}
export function raster(w,h){
  const rgba=new Uint8ClampedArray(w*h*4),depth=new Float32Array(w*h)
  return batch=>{
    rgba.fill(0);depth.fill(-Infinity)
    const b=batch.buf
    for(let i=0;i<batch.n;i+=24){
      const ax=b[i],ay=b[i+1],bx=b[i+8],by=b[i+9],cx=b[i+16],cy=b[i+17]
      const d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
      if(Math.abs(d)<.00001)continue
      const x0=Math.max(0,Math.floor(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.ceil(Math.max(ax,bx,cx)))
      const y0=Math.max(0,Math.floor(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.ceil(Math.max(ay,by,cy)))
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const u=((by-cy)*(x+.5-cx)+(cx-bx)*(y+.5-cy))/d
        const v=((cy-ay)*(x+.5-cx)+(ax-cx)*(y+.5-cy))/d
        const t=1-u-v
        if(u<-.000001||v<-.000001||t<-.000001)continue
        const p=y*w+x,z=u*b[i+2]+v*b[i+10]+t*b[i+18]
        if(z<depth[p])continue
        depth[p]=z
        let lum=1
        if(b[i+6]){
          const tx=(b[i+6]*u+b[i+14]*v+b[i+22]*t)*W-.5,ty=(b[i+7]*u+b[i+15]*v+b[i+23]*t)*H-.5
          const a=tx|0,c=ty|0,off=(c*W+a)*4,fx=tx-a,fy=ty-c
          lum=((atlas[off]*(1-fx)+atlas[off+4]*fx)*(1-fy)+(atlas[off+W*4]*(1-fx)+atlas[off+W*4+4]*fx)*fy)/128
        }
        for(let j=0;j<3;j++)rgba[4*p+j]=Math.max(3,(b[i+3+j]*u+b[i+11+j]*v+b[i+19+j]*t)*lum*255)
        rgba[4*p+3]=255
      }
    }
    return rgba
  }
}
