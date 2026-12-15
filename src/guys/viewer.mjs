import { drawCatalog } from './catalog-art.mjs'
import * as T from 'three'
import { light, loadFigures, doll, shadow } from './pose.mjs'
import { decide, perform, response } from './behavior.mjs'
import { paused } from '../motion'
import { ranges } from './kit.mjs'

const clamp = T.MathUtils.clamp
export function viewer(stage, dragEdit) {
  const canvas = stage.querySelector('canvas')
  const fallback = stage.querySelector('.portrait')
  const cue = stage.querySelector('.visitor')
  const world = new T.Scene(),
    base = new T.Group(),
    shade = shadow()
  const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 40)
  light(world)
  world.add(base, shade)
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
    if (!mesh.isMesh) return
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
  function fail() {
    canvas.hidden = true
    fallback.hidden = false
    stage.classList.add('flat')
    if (recipe) fallback.src = '/cast/' + recipe.head.replaceAll(' ', '') + '.webp'
    stage.querySelector('.load-note').hidden = false
    stage.querySelector('.load-note').textContent = '3D unavailable. Showing the starting face only.'
  }
  function refresh() {
    if (closed || !render || !recipe || !source) return
    if (dirty) {
      if (model) {
        base.remove(model)
        model.userData.dispose()
      }
      model = doll(source, recipe, true, clay)
      model.traverse(isolate)
      base.add(model)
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
    const full = hillSize
      ? h / (innerWidth < 761 ? 26 : 48)
      : Math.max(span, 2.55 / ratio) / zoom + (act?.action === 'jump' ? 0.54 : 0)
    lens.left = -full * ratio * 0.5
    lens.right = -lens.left
    lens.top = full * 0.5
    lens.bottom = -lens.top
    const target = center + (act?.action === 'jump' ? 0.2 : 0)
    lens.position.set(0, target + 1.64, 12)
    lens.lookAt(0, target, 0)
    lens.updateProjectionMatrix()
    base.rotation.y = angle
    shade.position.copy(position)
    shade.scale.x = 1.31
  }
  function paint(now) {
    scheduled = 0
    if (closed || !source || !render || !recipe || canvas.hidden) return
    if (dirty || !act) refresh()
    if (act) {
      const age = (now - act.start) / act.time
      const t = clamp(age, 0, 1)
      const lift = perform(model.userData.rig, act.action, t, age * 15.7)
      shade.scale.x = 1.31 - 0.41 * lift
      const width = canvas.clientWidth
      const dx = act.action === 'follow' || act.action === 'walk' ? 0.3 * Math.sin(Math.PI * t) : 0
      base.position.x = dx
      shade.position.x = position.x + dx
      cue.style.transform =
        'translate(' +
        width * (0.32 - t * 0.3) +
        'px,' +
        -canvas.clientHeight * (0.16 + 0.16 * Math.sin(Math.PI * t)) +
        'px) rotate(' +
        (-24 + 44 * t) +
        'deg)'
      cue.style.opacity = String(Math.min(t * 10, (1 - t) * 7, 1))
      if (t < 1 && !paused) queue()
      else stop()
    }
    render.render(world, lens)
  }
  function queue() {
    if (!closed && !scheduled) scheduled = requestAnimationFrame(paint)
  }
  function stop() {
    if (!act) return
    act = null
    cue.hidden = true
    base.position.x = 0
    dirty = true
    queue()
  }
  function update(next) {
    stop()
    // A new tab can reuse the assembled figure. Recipe edits are immutable.
    if (next === recipe && !dirty) return
    recipe = next
    dirty = true
    if (canvas.hidden) fail()
    queue()
  }
  function encounter(event) {
    const action = decide(recipe, event)
    stop()
    if (!paused && model && !canvas.hidden) {
      dirty = true
      act = { start: performance.now(), time: action === 'jump' ? 1350 : 1880, action }
      cue.src = event === 'butterfly' ? '/visitor.svg' : '/swallow.svg'
      cue.hidden = false
      queue()
    }
    return recipe.name + ' ' + response[action] + '.'
  }
  function turn(delta) {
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
    stop()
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
      body: y > 0.61,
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
  loadFigures()
    .then((data) => {
      if (closed) return
      source = data
      if (!window.WebGL2RenderingContext) throw Error('3D unavailable')
      render = new T.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      })
      stage.querySelector('.load-note').hidden = true
      canvas.dataset.ready = 'true'
      queue()
    })
    .catch(() => {
      if (!closed) fail()
    })
  return {
    update,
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
      stop()
      dirty = true
      queue()
    },
    dispose() {
      closed = true
      drag = null
      resize.disconnect()
      cancelAnimationFrame(scheduled)
      canvas.removeEventListener('webglcontextlost', lost)
      model?.userData.dispose()
      for (const resource of resources.values()) resource.dispose()
      resources.clear()
      render?.dispose()
      render?.forceContextLoss()
    },
  }
}
