'use strict';
/* One transparent surface for the whole collection, a second only for the opened item.
   A buffer contains XYZ, the original painted UVs and the face illumination.
   Static meshes never move back through JS. Only joint positions and blinking faces change. */
function surface(canvas,redraw){
 const gl=canvas.getContext('webgl',{antialias:true,alpha:true,depth:true,stencil:false,powerPreference:'low-power',failIfMajorPerformanceCaveat:true});
 if(!gl)return null;
 let meshes,textures,transform,screen,atlas,pipeline,ready=false;
 let width=-1,height=-1,pixelRatio=0;
 function shader(type,source){
   const s=gl.createShader(type);
   gl.shaderSource(s,source);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
   return s
 }
 function init(){
   meshes=new WeakMap();textures=new WeakMap();
   pipeline=gl.createProgram();
   const position=shader(gl.VERTEX_SHADER,`
   precision highp float;
   attribute vec3 xyz;
   attribute vec3 paint;
   uniform vec4 rot;
   uniform vec4 view;
   uniform float texH;
   varying vec2 uv;
   varying float shade;
   void main(){
     float u=xyz.x*rot.x-xyz.z*rot.y;
     float z=xyz.x*rot.y+xyz.z*rot.x;
     float y=xyz.y-501.0;
     gl_Position=vec4(view.xy+vec2(u,y*rot.z+z*rot.w)*view.zw,(z*rot.z-y*rot.w)*.0007,1.0);
     uv=paint.xy*vec2(1.0/128.0,texH);shade=paint.z;
   }`);
   const color=shader(gl.FRAGMENT_SHADER,`
   precision mediump float;
   varying vec2 uv;
   varying float shade;
   uniform sampler2D art;
   void main(){
     vec3 rgb=texture2D(art,uv).rgb*shade;
     gl_FragColor=vec4(max(vec3(0.0235),floor(rgb*42.5+.5)/42.5),1.0);
   }`);
   gl.attachShader(pipeline,position);gl.attachShader(pipeline,color);
   gl.bindAttribLocation(pipeline,0,'xyz');gl.bindAttribLocation(pipeline,1,'paint');
   gl.linkProgram(pipeline);
   if(!gl.getProgramParameter(pipeline,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pipeline));
   gl.deleteShader(position);gl.deleteShader(color);
   gl.useProgram(pipeline);
   screen=gl.getUniformLocation(pipeline,'view');
   transform=gl.getUniformLocation(pipeline,'rot');
   atlas=gl.getUniformLocation(pipeline,'texH');
   gl.uniform1i(gl.getUniformLocation(pipeline,'art'),0);
   gl.enable(gl.DEPTH_TEST);
   gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);
   gl.clearColor(0,0,0,0);
   ready=true
 }
 function fill(buf,geo,first){
   const a=buf.data;
   for(let j=0,k=0;j<geo.length;j++){
     const t=geo[j];
     for(let i=0;i<3;i++){
       const p=t.pos[i];
       a[k]=p[0];a[k+1]=p[1];a[k+2]=p[2];
       if(first){a[k+3]=t.uv[i][0];a[k+4]=t.uv[i][1]}
       a[k+5]=t.light;k+=6
     }
   }
 }
 function begin(w,h){
   if(!ready||w<1||h<1)return false;
   const ratio=Math.min(1.72,window.devicePixelRatio||1,Math.sqrt(1970000/(w*h)));
   if(w!==width||h!==height||pixelRatio!==ratio){
     width=w;height=h;pixelRatio=ratio;
     canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
     if(canvas.id==='motion'){canvas.style.width=w+'px';canvas.style.height=h+'px'}
     gl.viewport(0,0,canvas.width,canvas.height)
   }
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   return true
 }
 function draw(model,x,y,size,angle,pitch,dynamic=false){
   const {geo,texture}=model,revision=texture.revision??model.revision;
   let buf=meshes.get(model);
   if(!buf){
     buf={id:gl.createBuffer(),data:new Float32Array(geo.length*18)};
     meshes.set(model,buf);gl.bindBuffer(gl.ARRAY_BUFFER,buf.id);
     fill(buf,geo,true);
     gl.bufferData(gl.ARRAY_BUFFER,buf.data,model.pose||model.gesture?gl.DYNAMIC_DRAW:gl.STATIC_DRAW)
   }else{
     gl.bindBuffer(gl.ARRAY_BUFFER,buf.id);
     if(dynamic){
       fill(buf,geo,false);
       gl.bufferSubData(gl.ARRAY_BUFFER,0,buf.data)
     }
   }
   let map=textures.get(texture);
   const h=texture.length/384;
   if(!map){
     map={id:gl.createTexture(),rev:revision};
     textures.set(texture,map);
     gl.bindTexture(gl.TEXTURE_2D,map.id);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,128,h,0,gl.RGB,gl.UNSIGNED_BYTE,texture);
   }else{
     gl.bindTexture(gl.TEXTURE_2D,map.id);
     if(map.rev!==revision){
       gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,128,h,gl.RGB,gl.UNSIGNED_BYTE,texture);map.rev=revision
     }
   }
   gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);
   gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
   const a=angle*Math.PI/180,b=pitch*Math.PI/180,r=1.864*size/984;
   gl.uniform1f(atlas,1/h);
   gl.uniform4f(transform,Math.cos(a),Math.sin(a),Math.cos(b),Math.sin(b));
   gl.uniform4f(screen,2*x/width-1,1-2*y/height,r/width,-r/height);
   gl.drawArrays(gl.TRIANGLES,0,geo.length*3)
 }
 try{init()}catch(e){console.warn('Using software rendering',e.message);return null}
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;redraw()});
 canvas.addEventListener('webglcontextrestored',()=>{init();width=-1;redraw()});
 return {begin,draw}
}

