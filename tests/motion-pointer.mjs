// Chromium screenshots exclude the system pointer. Record the hotspot
// of an actual drag, including the last pointerup position.
export function recordPointer(){
  const cursor=document.createElement('div')
  cursor.style.cssText='position:fixed;width:15px;height:20px;z-index:9999;pointer-events:none;transform:translate(-1px,-1px);opacity:0'
  cursor.innerHTML='<svg viewBox="0 0 15 20"><path stroke="white" stroke-width="1.6" stroke-linejoin="round" fill="#222" d="M1 1v15l4-4 3 7 3-1.5-3-6h6Z"/></svg>'
  document.body.append(cursor)
  function point(e){
    cursor.style.left=e.clientX+'px'
    cursor.style.top=e.clientY+'px'
  }
  document.addEventListener('pointerdown',e=>{
    point(e)
    cursor.style.opacity=1
  },true)
  document.addEventListener('pointermove',e=>{if(e.buttons)point(e)},true)
  document.addEventListener('pointerup',e=>{
    point(e)
    setTimeout(()=>{cursor.style.opacity=0},180)
  },true)
}
