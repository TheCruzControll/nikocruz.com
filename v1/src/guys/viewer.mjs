import { drawCatalog, faceIcon } from './catalog-art.mjs'
import * as T from 'three'
import { light, loadFigures, doll, shadow, studioFloor } from './pose.mjs'
import { decide, perform, response } from './behavior.mjs'
import { canPerform, restAt, seconds, supportsVillageMoves } from './village-motion.mjs'
import { paused, onPause } from '../motion'
import { ranges } from './kit.mjs'
import { rehearsal } from './replay.mjs'
import { cadence } from './interests.mjs'
import { guestSize, residentUnit } from './positions.mjs'

const clamp = T.MathUtils.clamp
// Hold a planted step, the top of a jump, or the expressive part of a gesture.
const stillAt = { wave: .42, joy: .24, surprise: .22, walk: .48, dance: .41, doze: .58 }
const reactions = {
  ball: { watch: 'watches the ball roll by', peek: 'peeks at the passing ball' },
  butterfly: { watch: 'watches the butterfly drift by', peek: 'peeks at the butterfly', study: 'takes a closer look at the butterfly' },
  neighbor: { watch: 'watches the neighbor wave', peek: 'opens one eye to say hello', doze: 'nods off mid-greeting' },
  music: { peek: 'opens one eye when the music starts', rest: 'rests while the record plays', listen: 'keeps time with the record' },
}
export function viewer(stage, dragEdit) {
  const canvas = stage.querySelector('canvas')
  const fallback = stage.querySelector('.portrait')
  const cue = stage.querySelector('.visitor')
  const world = new T.Scene(),
    base = new T.Group(),
    shade = shadow(),
    floor = studioFloor()
  const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 40)
  const preview=rehearsal(world)
  light(world)
  const bounce = new T.DirectionalLight(0xfff7ee, 1.57)
  bounce.position.set(1,-2.6,3.7)
  world.add(bounce)
  world.add(base, shade, floor)
  shade.scale.set(1.31, 2, 1)
  const position = shade.position.clone()
  // Shared Three resources retain the renderer's disposal callbacks. Give each
  // studio its own wrappers, sharing only the immutable vertex buffers.
  const resources = new Map()
  function local(original) {
    if (!resources.has(original)) {
      let copy
      if (original.isBufferGeometry) {
        copy = new T.BufferGeometry()
        copy.setIndex(original.index)
        for (const key in original.attributes) copy.setAttribute(key, original.attributes[key])
        copy.boundingBox = original.boundingBox
        copy.boundingSphere = original.boundingSphere
      } else copy = original.clone()
      resources.set(original, copy)
    }
    return resources.get(original)
  }
  function isolate(mesh) {
    if (!mesh.isMesh || mesh.material.userData.resident) return
    mesh.material = local(mesh.material)
    if (!mesh.geometry.userData.custom) mesh.geometry = local(mesh.geometry)
  }
  isolate(shade)
  let source,
    render,
    model,
    recipe,
    drag,
    clay = false,
    hillSize = false,
    shape = false,
    zoom = 1,
    angle = 0
  let scheduled = 0,
    closed = false,
    dirty = true,
    act = null,
    low = false
  let span = 3.45,
    center = 1.2
  let panel = '', transition
  const headBox = new T.Box3()
  const facePanels=['head','hair','eyes','mouth','hat']
  function focus(next) {
    if (next === panel) return
    const wasTail = panel === 'tail'
    panel = next
    if (recipe?.version !== 3 || hillSize) return
    const front = wasTail || (['eyes','mouth','hat','prop'].includes(next) && Math.cos(angle)<.84)
    if (front || next === 'tail') {
      // Aim the viewer at the selected part via the shortest turn.
      const target = next === 'tail' ? 2.68 : 0
      angle -= Math.atan2(Math.sin(angle-target),Math.cos(angle-target))
    }
    zoom = 1
    if (!paused && render && model) {
      transition = {at:performance.now(),height:lens.top*2, y:lens.position.y-1.64,
        yaw:T.MathUtils.euclideanModulo(base.rotation.y-angle+Math.PI,Math.PI*2)-Math.PI}
    }
    queue()
  }
  function framing(ratio, high) {
    let y = center+(high?.2:0)
    let height = Math.max(span,2.55/ratio)/zoom+(high?.54:0)
    if(hillSize){
      const tall=innerWidth<=innerHeight
      const rig=model.userData.rig
      const unit=residentUnit({width:innerWidth,height:innerHeight,scale:1,tall},guestSize(tall,rig),rig)
      return [y,canvas.clientHeight/unit]
    }
    if(recipe.version===3 && !act) {
      const chin=headBox.min.y
      if(facePanels.includes(panel)){
        const extra=panel==='eyes'||panel==='mouth' ? 1.11 : panel==='hat' ? 1.34 : 1.23
        const length=headBox.max.y-chin
        y=chin+length*.49-.014
        height=Math.max(length*extra,(headBox.max.x-headBox.min.x)*1.13/ratio)/zoom
      }
      if(panel==='tail'){
        const plume=recipe.tail==='Curl'
        // Leave room for the mobile toolbar above the raised curl.
        y=chin*(plume?1.025:.767)
        height=Math.max(plume?2.16:1.62,chin*(plume?2.25:1.76),3.38/ratio)/zoom
      }
      if(panel==='tops') {
        y=chin*.75
        height=Math.max(1.16,chin*1.045,1.62/ratio)/zoom
      }
      if(panel==='prop' && recipe.prop!=='None'){
        y=chin*.54
        height=Math.max(.94,chin*.82,1.7/ratio)/zoom
      }
      if(panel==='shoes'||panel==='bottoms'){
        const shoes = panel === 'shoes'
        y=shoes ? .19 : chin*.395
        height=Math.max(shoes ? .62 : 1.04, (shoes ? 1.06 : 1.38) / ratio) / zoom
      }
    }
    if(act?.event)height=Math.max(height,(act.event==='neighbor'?4.5:3.06)/ratio)
    return [y,height]
  }
  function fail() {
    canvas.hidden = true
    fallback.hidden = false
    stage.classList.add('flat')
    if (recipe) {
      fallback.src=recipe.version===3?faceIcon(recipe):'/cast/'+recipe.head.replaceAll(' ','')+'.webp'
      fallback.alt=recipe.version===3?'Flat face preview':'Starter portrait'
    }
    stage.querySelector('.load-note').hidden = false
    stage.querySelector('.load-note').textContent = recipe?.version===3?'3D unavailable. Showing facial features only.':'3D unavailable. Showing the starting face only.'
  }
  const needsClassicMeshes = () => recipe.version !== 3 && !source
  function refresh() {
    if (closed || !render || !recipe || needsClassicMeshes()) return
    if (dirty) {
      if (model) {
        base.remove(model)
        model.userData.dispose()
      }
      model = doll(source, recipe, true, clay)
      bounce.intensity = model.userData.rig.village ? 1.57 : 0
      floor.visible = Boolean(model.userData.rig.modern)
      shade.visible = !floor.visible
      model.traverse(isolate)
      base.add(model)
      // Measure the rest pose in front view, independent of the previous
      // turntable angle, the animated tail or which prop is being held.
      base.rotation.y=0
      base.updateMatrixWorld(true)
      if (recipe.version===3) headBox.setFromObject(model.userData.rig.face,true)
      const box = new T.Box3().setFromObject(model)
      center = box.max.y * 0.49
      span = Math.max(2.75, box.max.y * 1.27)
      dirty = false
    }
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const d = Math.min(devicePixelRatio, 2, Math.sqrt(1700000 / (w * h)))
    if (Math.floor(w * d) !== canvas.width || Math.floor(h * d) !== canvas.height)
      render.setSize(w * d, h * d, false)
    const ratio = w / h
    const high = act?.action === 'jump' || act?.action === 'joy'
    let [target,full]=framing(ratio,high)
    let yaw=angle
    if(transition){
      const t=paused||hillSize||act?1:clamp((performance.now()-transition.at)/230,0,1)
      const ease=(1-t)**3
      target=T.MathUtils.lerp(target,transition.y,ease)
      full=T.MathUtils.lerp(full,transition.height,ease)
      yaw+=transition.yaw*ease
      if (t===1) transition=null
      else queue()
    }
    lens.left = -full * ratio * 0.5
    lens.right = -lens.left
    lens.top = full * 0.5
    lens.bottom = -lens.top
    lens.position.set(0, target + 1.64, 12)
    lens.lookAt(0, target, 0)
    lens.updateProjectionMatrix()
    base.rotation.y = act?.event?(act.event==='neighbor'?.38:0):yaw
    shade.position.copy(position)
    shade.scale.x = 1.31
  }
  function paint(now) {
    scheduled = 0
    if (closed || !render || !recipe || canvas.hidden || needsClassicMeshes()) return
    if (dirty || !act || paused) refresh()
    if(act?.event){
      const t=paused?(act.event==='ball'?(.51+.49*act.delay/act.time):.46):clamp((now-act.start)/act.time,0,1)
      base.position.x=act.event==='neighbor'?-.74:0
      preview.draw(model.userData.rig,act,t,paused)
      if(!paused){
        if(t<1)queue()
        else stop()
      }
    }else if (act) {
      const age = paused ? stillAt[act.action] : Math.max(0,(now - act.start) / act.time)
      const t = clamp(age, 0, 1)
      const lift = perform(model.userData.rig, act.action, t, age * 15.7)
      shade.scale.x = 1.31 - 0.41 * lift
      const width = canvas.clientWidth
      const dx = act.action === 'follow' || act.action === 'walk' ? 0.3 * Math.sin(Math.PI * t) : 0
      base.position.x = dx
      shade.position.x = position.x + dx
      if (!cue.hidden) cue.style.transform =
        'translate(' +
        width * (0.32 - t * 0.3) +
        'px,' +
        -canvas.clientHeight * (0.16 + 0.16 * Math.sin(Math.PI * t)) +
        'px) rotate(' +
        (-24 + 44 * t) +
        'deg)'
      cue.style.opacity = String(Math.min(t * 10, (1 - t) * 7, 1))
      if (t === 1) stop()
      else if (!paused) queue()
    } else if (canPerform(model.userData.rig) && (!paused || recipe.version === 3)) {
      // A reduced-motion preview holds one quiet frame of the same rest
      // pose, including hand placement on a prop and the shoulder turn.
      if(!paused && recipe.version===3) restAt(model.userData.rig, now/1000)
      else perform(model.userData.rig, 'rest', paused ? .084 : (now / 1000 / seconds.rest) % 1)
      if (!paused) queue()
    }
    if (floor.visible) floor.follow(model.userData.rig)
    render.render(world, lens)
    if (!canvas.dataset.ready) {
      stage.querySelector('.load-note').hidden = true
      canvas.dataset.ready = 'true'
    }
  }
  function queue() {
    if (!closed && !scheduled) scheduled = requestAnimationFrame(paint)
  }
  function stop() {
    if (!act) return
    act.control?.setAttribute('aria-pressed', 'false')
    act = null
    preview.clear()
    cue.hidden = true
    base.position.x = 0
    dirty = true
    queue()
  }
  let loadingClassic = false
  function update(next) {
    stop()
    // A new tab can reuse the assembled figure. Recipe edits are immutable.
    if (next === recipe && !dirty) return
    recipe = next
    dirty = true
    if (!render || low) return fail()
    if (needsClassicMeshes()) {
      delete canvas.dataset.ready
      const note = stage.querySelector('.load-note')
      note.hidden = false
      note.textContent = 'Loading classic character…'
      if (!loadingClassic) {
        loadingClassic = true
        loadFigures().then(data => {
          source = data
          if (!closed && recipe.version !== 3) update(recipe)
        }).catch(() => {
          if (!closed && recipe.version !== 3) fail()
        }).finally(() => { loadingClassic = false })
      }
      return
    }
    if (canvas.hidden) {
      canvas.hidden = false
      fallback.hidden = true
      stage.classList.remove('flat')
      delete canvas.dataset.ready
    }
    queue()
  }
  function gesture(action, { event, control } = {}) {
    const active = control && act?.control === control
    stop()
    if (!active && (!paused || control) && !canvas.hidden) {
      dirty = true
      const time = supportsVillageMoves(recipe) && seconds[action] ? seconds[action]*1000 : action === 'jump' ? 1350 : 1880
      act = { start: performance.now(), time, action, control }
      control?.setAttribute('aria-pressed', 'true')
      if (event) cue.src = event === 'butterfly' ? '/visitor.svg' : '/swallow.svg'
      cue.hidden = !event
      queue()
    }
  }
  function encounter(event) {
    const action=decide(recipe,event,{seed:0,tired:.16})
    if(recipe.version===3&&['ball','butterfly','music','neighbor','quiet'].includes(event)&&!canvas.hidden){
      stop()
      const delay=cadence(recipe)*1000
      dirty=true
      act={event,action,start:performance.now(),delay,time:delay+seconds[action]*1000}
      queue()
    }else gesture(action,{ event })
    const line = reactions[event]?.[action] ?? response[action]
    return recipe.name + ' ' + line + '.'
  }
  function turn(delta) {
    if(act?.event)stop()
    transition=null
    angle += delta
    queue()
  }
  canvas.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(e.key)) return
    e.preventDefault()
    turn(e.key === 'Home' ? -angle : ((e.key === 'ArrowRight' ? 1 : -1) * Math.PI) / 12)
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary || !model) return
    if (!paused || !act?.control) stop()
    const box = canvas.getBoundingClientRect()
    const x = (e.clientX - box.left - box.width / 2) / box.height,
      y = (e.clientY - box.top) / box.height
    const grab = e.shiftKey && shape && !hillSize && Math.abs(x) < 0.28 && y > 0.09 && y < 0.92
    drag = {
      x: e.clientX,
      y: e.clientY,
      angle,
      id: e.pointerId,
      grab,
      body: y > 0.61 && !(['head','tail'].includes(panel)&&recipe.version===3),
      left: x < 0,
      initial: recipe,
    }
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return
    const dx = (e.clientX - drag.x) / canvas.clientHeight
    const dy = (drag.y - e.clientY) / canvas.clientHeight
    if (!drag.grab) {
      angle = drag.angle + dx * Math.PI * 1.75
      queue()
      return
    }
    const change = (k, value) => Math.round(clamp(drag.initial[k] + value, ...ranges[k]))
    dragEdit(
      drag.body
        ? { stature: change('stature', dy * 128) }
        : {
            headSize: change('headSize', dy * 100),
            cheeks: change('cheeks', dx * (drag.left ? -91 : 91)),
          },
      drag,
    )
  }
  canvas.onlostpointercapture = () => {
    drag = null
  }
  const detach = onPause(() => {
    if(paused) stop()
    queue()
  })
  const resize = new ResizeObserver(() => {
    if (!closed) {
      refresh()
      queue()
    }
  })
  resize.observe(canvas)
  const lost = (e) => {
    e.preventDefault()
    low = true
    fail()
  }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', () => {
    if (closed || !low) return
    low = false
    canvas.hidden = false
    fallback.hidden = true
    stage.classList.remove('flat')
    stage.querySelector('.load-note').hidden = true
    dirty = true
    queue()
  })
  try {
    if (!window.WebGL2RenderingContext) throw Error('3D unavailable')
    render = new T.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    })
  } catch {
    fail()
  }
  return {
    update,
    focus,
    tiles(nodes) {
      drawCatalog(nodes, recipe)
    },
    zoom(delta) {
      hillSize = false
      zoom = clamp(zoom + delta, 0.7, 1.8)
      queue()
    },
    turn,
    encounter,
    gesture,
    canPreview: supportsVillageMoves,
    stop,
    settings: () => ({ angle, clay }),
    finish(mono) {
      clay = mono
      dirty = true
      update(recipe)
    },
    shape(on) {
      shape = on
      canvas.classList.toggle('grab-shape', on)
    },
    size(on) {
      hillSize = on
      if (!act?.control) stop()
      dirty = true
      queue()
    },
    dispose() {
      closed = true
      drag = null
      detach()
      resize.disconnect()
      cancelAnimationFrame(scheduled)
      canvas.removeEventListener('webglcontextlost', lost)
      model?.userData.dispose()
      for (const resource of resources.values()) resource.dispose()
      preview.dispose()
      floor.geometry.dispose()
      floor.material.dispose()
      resources.clear()
      render?.dispose()
      render?.forceContextLoss()
    },
  }
}
