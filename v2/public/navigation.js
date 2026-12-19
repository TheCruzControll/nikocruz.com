'use strict';

// These are public bookmarks. Keep them independent of the model names.
const projectLinks=new Map([['lift','#performance-coach'],['boris','#boris']]);
const detailLinks=new Map(projectLinks),albumLinks=new Map();
for(const [key,{album}] of Object.entries(typeof items==='undefined'?{}:items)){
 if(album?.approved!==true||!album.photos?.length)continue;
 const hash=projectLinks.get(key)??'#'+album.slug;
 detailLinks.set(key,hash);
 albumLinks.set(key,album.photos.map((_,i)=>hash+'/photos/'+(i+1)))
}

function shelfNavigation(render){
 const {location,history}=window;
 const homeTitle=document.title;
 const bookmarks=new Map([['#about','loBust'],['#contact','contact'],['#projects','index']]);
 const slides=new Map();
 for(const [key,hash] of detailLinks)bookmarks.set(hash,key);
 for(const [key,links] of albumLinks)links.forEach((hash,i)=>{
   bookmarks.set(hash,key);slides.set(hash,i)
 });
 let address,closeTimer,returning=false,deepest=0;
 const current=()=>bookmarks.get(location.hash);
 const entry=()=>history.state?.shelf?.hash===location.hash?history.state.shelf:null;
 function remember(key){
   address=location.href;
   const depth=entry()?.depth;
   deepest=depth?Math.max(deepest,depth):0;
   document.title=detailLinks.has(key)?items[key].title+' · Niko Cruz':homeTitle
 }
 function clearBookmark(){
   const {shelf,...other}=history.state||{};
   history.replaceState(other,'',location.pathname+location.search);
   remember()
 }
 function restore(){
   // A single traversal can dispatch both popstate and hashchange.
   if(address===location.href&&!returning)return;
   const initial=address===undefined;
   let key=current();
   if(returning){
     clearTimeout(closeTimer);
     // Closing a photo should keep its owner. Closing a project chain
     // should leave even a first visit that was a shared project URL.
     if(returning==='panel'&&detailLinks.has(key)){clearBookmark();key=undefined}
     returning=false
   }
   remember(key);
   const saved=entry();
   if(initial&&!key&&!saved)return;
   render(key,saved?.origin??(key==='index'?'lift':key),saved?.indexed??(key==='index'),slides.get(location.hash))
 }
 function open(key,origin,indexed,slide){
   const hash=slide==null?detailLinks.get(key):albumLinks.get(key)?.[slide];
   if(returning)return false;
   if(!hash||hash===location.hash)return true;
   const depth=entry()?.depth??0;
   // A swipe updates the shareable address without adding a Back step.
   if(slide!=null&&slides.has(location.hash)){
     history.replaceState({...history.state,shelf:{hash,origin,indexed,depth}},'',hash);
     remember(key);
     return true
   }
   // Save the original view too, so Back after a reload can reconstruct it.
   if(!detailLinks.has(current())){
     const shelf={hash:location.hash,origin,indexed,depth:0};
     history.replaceState({...history.state,shelf},'')
   }
   history.pushState({shelf:{hash,origin,indexed,depth:depth+1}},'',hash);
   remember(key);
   return true
 }
 function close(key){
   if(returning)return;
   if(key===current()){
     const photo=slides.has(location.hash);
     const depth=entry()?.depth;
     // A capped history can evict the opener. After Back, length includes
     // forward entries, so use the current index or the deepest visit seen.
     const index=window.navigation?.currentEntry?.index;
     const steps=photo&&depth?1:depth;
     const reachable=index==null?photo||deepest<history.length:steps<=index;
     if(steps>0&&steps<history.length&&reachable){
       returning=photo?'photo':'panel';
       // A discarded opener may make go() a silent no-op after reload.
       // Successful traversal cancels the recovery in restore().
       if(index==null)closeTimer=setTimeout(()=>{
         if(returning&&address===location.href){
           returning=false;
           leaveHere()
         }
       },750);
       history.go(-steps);
       return
     }
     leaveHere();
     return
   }
   render()
 }
 function leaveHere(){
   if(slides.has(location.hash)){
     // A shared slide has no owner in history. Stay in this tab.
     const {shelf,...other}=history.state||{};
     history.replaceState(other,'',detailLinks.get(current()));
     restore();
     return
   }
   clearBookmark();
   render()
 }
 window.addEventListener('popstate',restore);
 window.addEventListener('hashchange',restore);
 function switchView(indexed,origin){
   // Leaving #about via My work or #projects via Back to models.
   if(current()===(indexed?'loBust':'index'))clearBookmark();
   const saved=entry();
   if(saved?.depth===0){
     history.replaceState({...history.state,shelf:{...saved,indexed,origin}},'')
   }
 }
 return {restore,open,close,switchView}
}

function copyProjectLink(hash){
 const button=document.createElement('button');
 button.type='button';button.className='action';button.textContent='Copy link';
 button.setAttribute('aria-live','polite');
 const {origin,pathname}=window.location;
 const url=origin+pathname+hash;
 let timer;
 button.onclick=async()=>{
   try{
     await navigator.clipboard.writeText(url);
     button.textContent='Copied';
     clearTimeout(timer);timer=setTimeout(()=>button.textContent='Copy link',2200)
   }catch{
     // A denied clipboard permission should still leave a selectable address.
     const field=document.createElement('input');
     field.className='project-url';field.readOnly=true;field.value=url;
     field.setAttribute('aria-label','Project link');
     button.replaceWith(field);field.focus();field.select()
   }
 };
 return button
}
