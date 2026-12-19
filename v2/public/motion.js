'use strict';
// One clock in seconds. Each gesture acts on parts of the existing mesh.
// Keep an untouched copy for the detail view and a rest position for every joint.
const motion=(()=>{
 const {sin,cos,exp,PI}=Math;
 const sat=x=>Math.max(0,Math.min(1,x));
 const ease=(t,a,b)=>{const u=sat((t-a)/(b-a));return u*u*(3-2*u)};
 const beat=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));
 const rigid=id=>accessories.has(id)?accessories.get(id):minis.get(id);
 const modal=id=>id==='loBust'?portraits.figure():rigid(id);
 // Start times, duration, and repeat interval. Actions settle completely
 // between cues. The two characters use their own breathing and expression rigs.
 const moments={
   github:[1.2,1.94,5.7],contact:[.8,3.68,7.25],postman:[3.64,1.55,5.2],
   meta:[1.93,2.62,5.5],blend:[.05,1.88,4.9],sfsu:[2.86,1.48,5.8],
   lift:[.24,1.75,5.3],boris:[3.15,1.98,5.8]
 };
 function cue(k,t){
   if(!moments[k])return -1;
   const [at,len,period]=moments[k],phase=(t+period-at)%period;
   return phase<len?phase/len:-1
 }
 const clones=new Map();
 function partModel(id,instance=id){
   if(id.startsWith('lo'))return portraits.get(id);
   const src=rigid(id);
   if(clones.has(instance))return clones.get(instance);
   // The weight has no joints. Share its geometry, but give the tile its
   // own raster buffers so a viewer draw never evicts the smaller image.
   if(id==='lift'){
     const tile={...src,draw:renderer(src.geo,src.texture)};
     clones.set(instance,tile);
     return tile
   }
   const vertices=new Map();
   const geo=src.geo.map(tri=>({pos:tri.pos.map(p=>{
       if(!vertices.has(p))vertices.set(p,p.slice());
       return vertices.get(p)
   }),uv:tri.uv,light:tri.light}));
   const model={...src,geo,draw:renderer(geo,src.texture)};
   function joint(start,end){
     const points=[...new Set(geo.slice(start,end).flatMap(t=>t.pos))].map(p=>[p,...p]);
     return (x0,y0,angle,xShift,yShift,zShift=0,s=1)=>{
       const C=s*cos(angle),S=s*sin(angle);
       for(const [p,x,y,z] of points){
         p[0]=x0+(x-x0)*C-(y-y0)*S+xShift;
         p[1]=y0+(y-y0)*C+(x-x0)*S+yShift;
         p[2]=z+zShift
       }
     }
   }
   function light(start,end,v){
     for(let j=start;j<end;j++)geo[j].light=src.geo[j].light*v
   }
   // Rotate vertices about the local horizontal crease, including the envelope's roll.
   function hinge(name,roll){
     const [cx,cy,cz]=src.groups.hinge,a=roll*PI/180,c=cos(a),s=sin(a);
     const vertices=[...new Set(geo.slice(...src.groups[name]).flatMap(t=>t.pos))]
        .map(p=>[p,(p[0]-cx)*c+(p[1]-cy)*s,(p[1]-cy)*c-(p[0]-cx)*s,p[2]-cz]);
     return (angle,depth=0)=>{
       const C=cos(angle),S=sin(angle);
       for(const [p,x,y,z] of vertices){
         const height=y*C+z*S;
         p[0]=cx+x*c-height*s;
         p[1]=cy+x*s+height*c;
         p[2]=cz+z*C-y*S+depth
       }
     }
   }
   function setUp(){
    switch(id){
     case 'contact':{
       const flap=hinge('flap',9),letter=joint(...src.groups.letter);
       const [first,last]=src.groups.flap;
       return (t,f,v,pull=null)=>{
         const phase=t%4.6,idle=v*moments.contact[1];
         const mix=(...range)=>f*beat(phase,...range)+(1-f)*beat(idle,...range);
         // The note clears the flap on both the shelf and the turntable.
         const open=mix(.06,.65,2.9,3.51);
         const note=mix(.66,1.1,2.44,2.89)*ease(open,.82,.99);
         model.open=open;
         // Roll the crease over the top rim to the back of the pocket.
         // The folded lip must sit behind both faces of the card as it rises.
         flap(4.32*open,52*ease(open,.33,.72));
         // In the viewer the paper starts just above the pocket. Keep its
         // edge parallel to the crease as it travels all the way clear.
         const lift=pull===null?265*note:166+418*pull;
         model.lift=lift;
         letter(0,0,0,pull===null?42*note:lift*Math.tan(PI/20),-lift);
         light(first+35,last,1+.38*mix(3.48,3.54,3.56,3.66))
       }
     }
     case 'github':{
       const lid=hinge('lid',0),[start,end]=src.groups.grid;
       return (t,f,v)=>{
         const wake=f*beat(t%3.75,0,.60,2.59,3.31);
         lid(-.23*wake+.135*(1-f)*beat(v,0,.22,.34,.88));
         // The backlight sweeps across the existing cells without changing their values.
         for(let i=start;i<end;i+=2){
           const col=Math.floor((i-start)/14),row=((i-start)/2)%7;
           const off=col*.095+row*.027;
           const brightness=beat(t%3.75-off,.17,.43,.59,1.24)*f+
             .73*beat(v-.077*col-.019*row,0,.10,.14,.29)*(1-f);
           light(i,i+2,1+1.09*brightness);
         }
       }
     }
     case 'boris':{
       // Centers and angles of the three cards in the original fan.
       const cards=[[-191,516,-22],[8,451,-1],[194,512,18]].map(([x,y,tilt],i)=>{
         const [start,end]=src.groups['card'+i];
         return {start,end,x,y,tilt:tilt*PI/180,move:joint(start,end)}
       });
       return (t,f,v,weights=null)=>{
         const u=t%3.9;
         const fan=f*beat(u,0,.42,2.4,3.08)+.45*(1-f)*beat(v,0,.34,.59,1);
         const held=weights?weights[0]+weights[1]+weights[2]:0,idle=1-held;
         model.spread=fan*idle+held;
         for(const [i,{start,end,x,y,tilt,move}] of cards.entries()){
           const side=i-1,raise=weights?.[i]||0,rest=held-raise;
           const pick=f*beat(u-i*.56,.23,.52,.74,1.1)*idle;
           // Keep the raised card upright and its neighbors just clear of
           // its edges. Translate their centers relative to the fan pivot.
           const angle=side*.087*rest-tilt*held,scale=1-.2*held+.36*raise;
           const dx=side*408-scale*(x*cos(angle)-(y-760)*sin(angle));
           const dy=554-760-scale*(x*sin(angle)+(y-760)*cos(angle));
           move(0,760,side*.075*fan*idle+angle,side*74*fan*idle+dx*held,
             -(i===1?90:8)*fan*idle-68*pick+dy*held-140*raise,-13*pick-9*raise,scale);
           light(start,end,1+.058*pick-.26*rest)
         }
       }
     }
     case 'postman':{
       // Catch a glint on successive segments of the beveled edge.
       return (t,f,v)=>{
         for(let i=0;i<24;i++){
           const age=v-((i+15)%24)*.031;
           const q=(1-f)*beat(age,0,.072,.112,.245);
           light(8*i,8*i+2,1+.92*q);
           light(8*i+6,8*i+8,1+1.14*q);
           light(8*i+2,8*i+3,1+.215*q)
         }
       }
     }
     case 'meta':{
       const links=[...new Set(geo.flatMap(t=>t.pos))].map(p=>[p,p[0],p[1],p[2]]);
       return (t,f,v)=>{
         const twist=beat(v,0,.44,.49,1)*(1-f);
         for(const [p,x,y,z] of links){
           const a=.42*twist*cos(x*.0052),b=y-501;
           p[1]=501+b*cos(a)-z*sin(a);p[2]=z*cos(a)+b*sin(a)
         }
         // Wrap the light around the infinity loop. The energy and speed ease
         // independently, so the highlight can coast through a pointer exit.
         const idle=beat(v,0,.17,.78,1)*(1-f);
         for(let i=0;i<90;i++){
           const pos=i/90;
           const wave=exp(6.8*(cos(2*PI*(t-pos))-1));
           const glow=exp(4.8*(cos(2*PI*(v-pos))-1));
           light(i*16,i*16+16,1+f*(1.68*wave+.07)+.86*idle*glow)
         }
       }
     }
     case 'blend':{
       // One solid mark. A reflection follows its turn from top to bottom.
       const bands=geo.map(t=>t.pos.reduce((sum,p)=>sum+p[1]+.43*p[0],0)/3);
       return (t,f,v)=>{
         const u=t%3.22;
         const sweep=(f*beat(u,0,.38,1.02,1.47));
         const idle=beat(v,0,.19,.74,.98)*(1-f);
         for(let j=0;j<bands.length;j++){
           const a=(bands[j]-(51+u*752))/162,b=(bands[j]-(16+990*v))/190;
           geo[j].light=src.geo[j].light*(1+.9*sweep*exp(-a*a)+.58*idle*exp(-b*b))
         }
       }
     }
     case 'sfsu':{
       const S=joint(164,270),F=joint(270,344);
       return (t,f,v)=>{
         const u=t%2.9,s=f*beat(u,0,.2,.26,.51),pressF=f*beat(u,.22,.42,.48,.73);
         S(-175,430,0,-11*s,-18*s,-155*s,1+.172*s);F(167,568,0,11*pressF,-18*pressF,-155*pressF,1+.172*pressF);
         light(0,164,1+f*.51*beat(u,.55,.71,.78,1.1));
         light(164,270,1+(1-f)*.59*beat(v,0,.16,.26,.51));
         light(270,344,1+(1-f)*.59*beat(v,.3,.49,.58,.91))
       }
     }
    }
   }
   model.gesture=setUp();clones.set(instance,model);return model
 }
 // Each rep eases up, pauses at the top and has a slower controlled descent.
 function reps(seconds){
   const t=seconds%3.8;
   return beat(t,.03,.43,.55,1.16)+beat(t,1.29,1.75,1.9,2.58)
 }
 function animate(o,selected,hovering,now,time,dt){
   const k=o.k,focus=k===selected,live=focus&&now<o.held;
   const actor=k==='loCats'||k==='loBust';
   const model=partModel(k);
   const previously=o.force;
   const phase=Math.max(0,(now-o.active)*.001);
   const easeTo=1-exp(-dt/89);
   const target=live?1:0;
   if(k==='meta'){
     const a=1-exp(-dt/(live?105:145));
     o.energy=(o.energy||0)+(target-(o.energy||0))*a;
     o.force+=(o.energy-o.force)*a;
     o.travel=((o.travel||0)+dt*(.00019+.00036*o.force))%1;
     if(!live&&o.force<.004)o.force=o.energy=0
   }else{
     const tau=(k==='blend'||k==='github')?(live?98:158):(live?52:102);
     o.force+=(target-o.force)*(1-exp(-dt/tau))
   }
   if(o.force<.001)o.force=0;
   if(o.force>.999)o.force=1;
   o.zoom+=(Number(focus)-o.zoom)*(1-exp(-dt/103));
   const f=o.force;
   const gaze=o.tracking?1:o.glance||0;
   if(k==='loBust'){
     const weight=o.watch||0;
     o.watch=weight+(gaze-weight)*(1-exp(-dt/(gaze?92:170)));
     if(o.watch<.003)o.watch=0
   }
   o.lookX+=((gaze?o.aimX:hovering===k?o.tx:0)-o.lookX)*easeTo;
   o.lookY+=((gaze?o.aimY:hovering===k?o.ty:0)-o.lookY)*easeTo;
   const z=o.zoom;
   // Keep the feet planted as the cats enlarge on focus.
   let scale=1+z*.085,dy=-z*(k==='loCats'?.02:.034);
   let yaw=model.yaw,pitch=model.pitch,dx=0;
   const moment=cue(k,time);
   o.dynamic=!!(actor||model.gesture&&(f||previously||moment>=0||o.inCue));
   if(actor)model.pose(time%(k==='loCats'?16:8),f,phase,o.lookX,o.lookY,o.watch);
   else if(o.dynamic)model.gesture(k==='meta'?o.travel:phase,f,moment);
   const idle=(1-f)*beat(moment,0,.36,.455,.99);
   switch(k){
     case 'blend':yaw+=idle*14;pitch-=idle*5;break;
     case 'postman':yaw-=idle*12;break;
     case 'lift':{
       // A single transform at the handle moves both heads the same distance.
       const height=f*reps(phase)+.45*idle;
       dy+=.034*f-.157*height;
       dx+=.042*sin(PI*height);
       break
     }
     case 'boris':{
       const spread=model.spread||0;
       scale-=spread*.167;dy+=.035*spread;
       break
     }
     case 'contact':{
       const open=model.open||0;
       dy+=.102*open;scale-=.202*open;
       yaw+=15*open;pitch+=11*open;break
     }
     case 'sfsu':yaw-=idle*7;break;
   }
   o.inCue=moment>=0;
   if(k==='postman'&&live&&phase%3.1<.76)o.launch=now-(phase%3.1)*1000;
   if(f>0||(k==='postman'&&now-o.launch<760)){
     switch(k){
       case 'github':{
         const wake=f*beat(phase%3.75,0,.60,2.59,3.31);
         yaw-=22*wake;pitch+=5*wake;break
       }
       case 'blend':{
         const turn=f*beat(phase%3.22,0,.72,1.14,2.06);
         yaw+=36*turn;pitch+=turn*8;break
       }
       case 'postman':{
         const u=(now-(o.launch??-5000))*.001;
         // Complete the coin flip on exit instead of rotating backwards.
         const flip=ease(u,0,.76);
         pitch+=(flip<=.5?flip:flip-1)*360;
         dy-=.095*4*flip*(1-flip)*f;break
       }

     }
   }
   o.base=-z*(k==='loCats'?.02:.034);o.model=model;o.yaw=yaw;o.pitch=pitch;o.dx=dx;o.dy=dy;o.scale=scale
 }
 // Each day owns a separate texel in the atlas. Keep UVs fixed so the
 // hardware and software renderers can keep their geometry buffers.
 function paintActivity(levels){
   const model=rigid('github'),{texture,geo,groups}=model;
   const colors=[[53,67,81],[12,130,80],[27,180,101],[73,217,115],[162,255,136]];
   for(let day=0;day<levels.length;day++){
     const [x,y]=geo[groups.grid[0]+day*2].uv[0];
     const rgb=colors[levels[day]]||[26,38,52];
     const offset=3*(Math.floor(y)*128+Math.floor(x));
     texture.set(rgb,offset);texture.set(rgb,offset-3)
   }
   texture.revision=(texture.revision||0)+1;
   return model
 }
 // Angles in degrees, times in milliseconds. A flick keeps its direction
 // and eases down to the steady rate without a delay or a jump on release.
 function turntable(key){
   // The weight stays on its grip axis until the visitor turns it by hand.
   const speed=key==='lift'?0:key==='boris'?.029:key==='github'?.036:.046;
   let angle=0,rate=speed,elapsed=0,direction=1,greeting=null;
   // A choice belongs to this opening of the dialog, never to the shared
   // model. Contact has one movable part, Boris has three exclusive ones.
   const weights=key==='contact'?[0]:key==='boris'?[0,0,0]:null;
   let choice=-1;
   function settle(dt){
     const easeOut=exp(-dt/90);
     let moving=false;
     for(let i=0;i<weights.length;i++){
       const target=Number(choice===i);
       if(weights[i]===target)continue;
       moving=true;
       const delta=(weights[i]-target)*easeOut;
       weights[i]=target+(Math.abs(delta)<.001?0:delta)
     }
     return moving
   }
   function choose(index,instant=false){
     choice=index;
     rate=direction*speed;
     if(instant){
       settle(Infinity);
       if(choice!==-1||key==='contact')angle=key==='contact'?0:-modal(key).yaw
     }
   }
   // Give both cats a clear view of the visitor, even after a flick. Take
   // the short way around and let Yuzu react just before the turn finishes.
   function greet(){
     if(key!=='loCats'||greeting)return;
     const from=(angle%360+540)%360-180;
     const duration=100+5.5*Math.abs(from);
     greeting={from,start:elapsed,faceAt:elapsed+duration,age:(100-duration)*.001,weight:1};
     rate=0
   }
   function cancelGreeting(){greeting=null}
   // Freeze the last displayed expression on manual input, then fade only
   // its contribution. Repeated pointer moves must not restart the release.
   function interruptGreeting(){
     if(!greeting||greeting.releaseAt!=null)return false;
     greeting.releaseAt=elapsed;
     return true
   }
   return {
     get angle(){return angle},
     get time(){return elapsed*.001},
     get greeting(){return greeting},
     greet,interruptGreeting,cancelGreeting,
     get choice(){return choice},
     get pull(){return weights[0]},
     choose,
     slide(value){weights[0]=sat(value)},
     pose(){return detail(key,this.time,this.greeting,weights)},
     turn(delta,dt){
       interruptGreeting();
       angle+=delta;
       if(delta){
         direction=Math.sign(delta);
         rate=direction*Math.max(speed,Math.min(.28,Math.abs(delta)/Math.max(8,dt)))
       }
     },
     release(held){
       if(held>85)rate=direction*speed
     },
     advance(dt,dragging=false){
       elapsed+=dt;
       if(greeting?.releaseAt!=null){
         greeting.weight=1-ease(elapsed-greeting.releaseAt,0,150);
         if(!greeting.weight)cancelGreeting()
       }else if(greeting){
         const {from,start,faceAt}=greeting;
         greeting.age=(elapsed-faceAt+100)*.001;
         angle=from*(1-ease(elapsed,start,faceAt));
         if(elapsed<faceAt+2000)return;
         dt=elapsed-faceAt-2000;
         cancelGreeting()
       }
       if(dragging)return;
       const moving=weights&&settle(dt);
       if(key==='contact'||key==='boris'&&choice>=0){
         // Ease the address side or the chosen card back into view.
         const front=key==='contact'?0:-modal(key).yaw;
         const offset=((angle-front)%360+540)%360-180;
         if(!moving&&angle===front)return false;
         angle=Math.abs(offset)<.01?front:front+offset*exp(-dt/(key==='contact'?320:130))
       }else{
         const cruise=direction*speed;
         const decay=exp(-dt/155);
         angle=(angle+cruise*dt+(rate-cruise)*155*(1-decay))%360;
         rate=cruise+(rate-cruise)*decay
       }
     }
   }
 }
 function envelope(time,pull=null){
   const model=partModel('contact','detail');
   if(pull!==null){
     model.gesture(1.1,1,-1,pull);
     return {model,yaw:model.yaw+15,pitch:model.pitch+11,size:.755-.055*pull,dy:.1+.06*pull}
   }
   const age=time%7.6;
   model.gesture(Math.max(0,Math.min(3.7,age-.23)),1,-1);
   // Face the viewer as the letter lifts, then turn while the envelope is shut.
   const open=model.open,turn=ease(age,3.95,7.48);
   return {model,yaw:model.yaw+15*open+360*turn,pitch:model.pitch+11*open,
     size:.96-.185*open,dy:.109*open}
 }
 function detail(key,time,greeting=null,weights=null){
   if(key==='loCats'&&greeting?.age>=0){
     const model=portraits.get('catDetail');
     const {age,weight}=greeting;
     // Yuzu tilts, blinks and settles first. Boh Boh answers
     // with a slower, heavier blink and a small dip of the nose.
     model.pose(weight*beat(age,0,.32,.84,1.34),weight*beat(age,.44,.56,.63,.81),
       weight*beat(age,.69,1.16,1.46,2.04),weight*beat(age,.84,1.13,1.39,1.79));
     return {model,yaw:model.yaw,pitch:model.pitch,size:1.008,dy:0}
   }
   if(key==='contact')return envelope(time,weights?.[0]);
   if(key==='boris'){
     const model=partModel('boris','deck-detail');
     model.gesture(time+.36,1,-1,weights);
     return {model,yaw:model.yaw,pitch:model.pitch,size:.955-.176*model.spread,dy:.04*model.spread}
   }
   const model=modal(key);
   const size=key==='loBust'?.98:key==='loCats'?1.008:key==='lift'?.914:.96;
   const dy=key==='lift'?.043-.132*reps(time):0;
   return {model,yaw:model.yaw,pitch:model.pitch,size,dy}
 }
 // Same orthographic projection as surface() and the software renderer,
 // in fractions of the viewer width so a touch works at either resolution.
 function project({size,dy,yaw,pitch},angle){
   const a=(yaw+angle)*PI/180,b=pitch*PI/180,k=size*.932/984;
   const c=cos(a),s=sin(a),C=cos(b),S=sin(b);
   return ([x,y,z])=>{
     const depth=x*s+z*c;
     return [.5+k*(x*c-z*s),.5+dy+k*((y-501)*C+depth*S),depth*C-(y-501)*S]
   }
 }
 function paperEdge(pose,angle){
   // Only the exposed paper owns a vertical drag. Clip the bottom to the
   // V of the pocket and let visitors scroll over the envelope and its back.
   if(cos((pose.yaw+angle)*PI/180)<.3)return [];
   const {model}=pose,[x,y]=model.groups.hinge,a=PI/20;
   const top=16-model.lift/cos(a),bottom=top+518;
   const edge=Math.min(bottom,32),middle=Math.min(bottom,251),screen=project(pose,angle);
   return [[-360,top],[360,top],[360,edge],[0,middle],[-360,edge]].map(([u,v])=>
     screen([x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a),6]))
 }
 function cardAt(pose,angle,x,y){
   // Test only on a tap. The nearest triangle wins even where cards
   // overlap or when someone turns the deck around to inspect the backs.
   const {model}=pose,screen=project(pose,angle);
   let nearest=Infinity,card=-1;
   for(let i=0;i<3;i++){
     const [start,end]=model.groups['card'+i];
     for(let j=start;j<end;j++){
       const [[ax,ay,az],[bx,by,bz],[cx,cy,cz]]=model.geo[j].pos.map(screen);
       const det=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
       if(Math.abs(det)<1e-10)continue;
       const u=((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/det;
       const v=((y-ay)*(bx-ax)-(x-ax)*(by-ay))/det;
       if(u<0||v<0||u+v>1)continue;
       const depth=az+u*(bz-az)+v*(cz-az);
       if(depth<nearest){nearest=depth;card=i}
     }
   }
   return card
 }
 return {modal,detail,animate,cue,paintActivity,envelope,turntable,paperEdge,cardAt}
})();

