'use strict';
// Public profile only. Browsers keep the last good reading for brief outages,
// and revalidate on a visible tab, on returning to the site, or when online.
const contributions=(()=>{
 const key='niko.github.calendar.v1',ttl=300000;
 const valid=d=>d&&/^\d{4}-\d{2}-\d{2}$/.test(d.start)&&/^\d{4}-\d{2}-\d{2}$/.test(d.through)
   &&Number.isFinite(d.fetchedAt)&&d.fetchedAt<=Date.now()+ttl
   &&Array.isArray(d.levels)&&d.levels.length===56
   &&d.levels.every(v=>v===null||(Number.isInteger(v)&&v>=0&&v<=4))
   &&Number.isInteger(d.activeDays)&&(d.contributions===null||Number.isSafeInteger(d.contributions));
 let current,waiting=false,timer,update;
 function redraw(data){
   if(!valid(data))return;
   current=data;
   update(data)
 }
 async function load(){
   try{
     const response=await fetch('/api/github',{signal:AbortSignal.timeout(11000)});
     if(response.ok){
       const data=await response.json();
       if(valid(data))return data
     }
   }catch{}
   // A public, CORS-enabled calendar is also available when the site
   // server can't reach GitHub. Don't send a referrer or credentials.
   const {mirrorUrl,readMirror}=await import('./calendar.mjs');
   const mirror=await fetch(mirrorUrl,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(7000)});
   if(!mirror.ok)return;
   return {...readMirror(await mirror.json()),fetchedAt:Date.now()}
 }
 async function refresh(){
   if(waiting||document.hidden||!update)return;
   clearTimeout(timer);
   const due=(current?.fetchedAt||0)+ttl-Date.now();
   if(due>0){timer=setTimeout(refresh,due+1000);return}
   waiting=true;
   try{
     const data=await load();
     if(!valid(data))return;
     redraw(data);
     try{localStorage.setItem(key,JSON.stringify(data))}catch{}
   }catch{
     // The site and profile link stay available during an outage.
   }finally{
     waiting=false;
     timer=setTimeout(refresh,Math.max(60000,(current?.fetchedAt||0)+ttl-Date.now()+1000))
   }
 }
 function start(onChange){
   update=onChange;
   try{
     const saved=JSON.parse(localStorage.getItem(key));
     if(valid(saved)&&Date.now()-saved.fetchedAt<86400000)redraw(saved)
   }catch{}
   document.addEventListener('visibilitychange',refresh);
   window.addEventListener('online',refresh);
   window.addEventListener('pageshow',refresh);
   refresh()
 }
 return {start,refresh}
})();
