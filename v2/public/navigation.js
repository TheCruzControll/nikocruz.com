'use strict';

// These are public bookmarks. Keep them independent of the model names.
const projectLinks=new Map([['lift','#performance-coach'],['boris','#boris']]);

function shelfNavigation(render){
 const {location,history}=window;
 const homeTitle=document.title;
 const bookmarks=new Map([['#about','loBust'],['#contact','contact'],['#projects','index']]);
 for(const [key,hash] of projectLinks)bookmarks.set(hash,key);
 let address,closeTimer,returning=false,deepest=0;
 const current=()=>bookmarks.get(location.hash);
 const entry=()=>history.state?.shelf?.hash===location.hash?history.state.shelf:null;
 function remember(key){
   address=location.href;
   const depth=entry()?.depth;
   deepest=depth?Math.max(deepest,depth):0;
   document.title=projectLinks.has(key)?items[key].title+' · Niko Cruz':homeTitle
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
     returning=false;
     // The first visit might itself have been a shared project URL.
     if(projectLinks.has(key)){clearBookmark();key=undefined}
   }
   remember(key);
   const saved=entry();
   if(initial&&!key&&!saved)return;
   render(key,saved?.origin??(key==='index'?'lift':key),saved?.indexed??(key==='index'))
 }
 function open(key,origin,indexed){
   const hash=projectLinks.get(key);
   if(returning)return false;
   if(!hash||hash===location.hash)return true;
   const depth=entry()?.depth??0;
   // Save the original view too, so Back after a reload can reconstruct it.
   if(!projectLinks.has(current())){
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
     const depth=entry()?.depth;
     // A capped history can evict the opener. After Back, length includes
     // forward entries, so use the current index or the deepest visit seen.
     const index=window.navigation?.currentEntry?.index;
     const reachable=index==null?deepest<history.length:depth<=index;
     if(depth>0&&depth<history.length&&reachable){
       // Close leaves the whole dialog. Browser Back skips no projects.
       returning=true;
       // After Back and a reload, history.length includes forward entries.
       // Without a current index an evicted opener can make go() a silent
       // no-op. A successful traversal cancels this fallback in restore().
       if(index==null)closeTimer=setTimeout(()=>{
         if(!returning||address!==location.href)return;
         returning=false;
         clearBookmark();
         render()
       },750);
       history.go(-depth);
       return
     }
     clearBookmark()
   }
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
