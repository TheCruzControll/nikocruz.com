import * as T from 'three'
import { light, doll, loadFigures, names, desktop, portrait, shadow } from '../../src/guys/pose.mjs'
import { draft } from '../../src/guys/client.mjs'
import { perform, idle } from '../../src/guys/behavior.mjs'
import { runningPose } from '../../src/guys/stride.mjs'
import candidates from './candidates.json'
import { sample, clips as published, retarget } from '../../src/guys/motion.mjs'
import { restPose } from '../../src/guys/pickup.mjs'
import { hills } from '../../src/ridge'
const clips = { ...published, ...candidates }
const $ = (id) => document.getElementById(id)
const source = await loadFigures()
const fps = 60,
  canvas = $('scene'),
  ctx = $('overlay').getContext('2d')
const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
renderer.autoClear = false
const silhouette = new T.MeshBasicMaterial({ color: 0x212620 })
const takes = {
  performance: 'Hillside performance',
  watch: 'Watch',
  jump: 'Jump',
  sniff: 'Flower',
  walkBy: 'Wander',
  duck: 'Duck',
  copy: 'Imitate',
}
for (const clip of Object.keys(clips)) takes[clip] = 'Mixamo · ' + clip
for (const name of [...names, 'Studio draft']) $('actor').add(new Option(name, name))
$('actor').value = 'Muay Thai'
$('second').add(new Option('Off', ''))
for (const name of ['first', 'second'])
  for (const [key, label] of Object.entries(takes)) $(name).add(new Option(label, key))
const fieldScene = new T.Scene(),
  skyCamera = new T.OrthographicCamera(-1, 1, 1, 0, 0.01, 12)
skyCamera.position.z = 4
const weather = {
  time: { value: 0 },
  trail: { value: false },
  contact: new T.Vector4(),
  stroke: Array.from({ length: 8 }, () => new T.Vector4()),
}
let field
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
let at = 0,
  fixedView = false,
  last = 0,
  duration,
  angle = 0,
  pointer = null
const actors = []
function audition(take, i) {
  const name = $('actor').value
  const guest = name === 'Studio draft'
  const recipe = guest ? draft() : { head: name, outfit: name }
  const scene = new T.Scene(),
    body = new T.Group(),
    base = new T.Group(),
    model = doll(source, recipe, $('stage').value === 'Studio'),
    dark = shadow()
  const camera = new T.OrthographicCamera(-1, 1, 1, 0, 0.01, 60)
  camera.position.z = 15
  light(scene)
  scene.add(base)
  base.add(body, dark)
  body.add(model)
  const a = {
    model,
    rig: model.userData.rig,
    scene,
    body,
    base,
    dark,
    camera,
    size: 1,
    take,
    name,
    guest,
  }
  a.neutral = restPose(a)
  const lengths = {
    'Muay Thai': 17,
    'Boh Boh': 22,
    Yuzu: 29,
    Tech: 13.8,
    Fashion: 32,
    DJ: 14,
    Runner: 2.5,
  }
  a.length = clips[take]?.seconds ?? (take === 'performance' ? (lengths[name] ?? 3.4) : 2)
  $(i ? 'right' : 'left').textContent =
    (i ? 'B' : 'A') + '  /  ' + takes[take] + '  ·  ' + a.length.toFixed(2) + 's'
  return a
}
function setUp() {
  for (const a of actors) a.model.userData.dispose()
  actors.length = 0
  $('right').textContent = ''
  for (const id of ['first', 'second'])
    if ($(id).value) actors.push(audition($(id).value, actors.length))
  duration = Math.max(...actors.map((a) => a.length))
  $('time').max = Math.round(duration * fps)
  at = 0
  $('screen').toggleAttribute('data-hill', $('stage').value === 'Hillside')
  resize()
}
function resize() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  const d = Math.min(devicePixelRatio, 2)
  renderer.setPixelRatio(d)
  renderer.setSize(w, h, false)
  ctx.canvas.width = canvas.width
  ctx.canvas.height = canvas.height
  ctx.setTransform(d, 0, 0, d, 0, 0)
  if ($('stage').value === 'Hillside') {
    field ??= hills(fieldScene, weather)
    const width = Math.round(w / actors.length),
      scale = Math.max(50, Math.min(h / 6, width / 6.8))
    field.resize({ width, height: h, scale, stacked: $('size').value === 'Phone' })
    skyCamera.left = -width / scale / 2
    skyCamera.right = -skyCamera.left
    skyCamera.top = h / scale
    skyCamera.updateProjectionMatrix()
  }
  draw()
}
function debug(a, x, w, h) {
  const r = a.rig
  function project(obj, y = 0) {
    const v = obj.localToWorld(new T.Vector3(0, y, 0)).project(a.camera)
    return [x + (w * (1 + v.x)) / 2, (h * (1 - v.y)) / 2]
  }
  function mark(pos, color, size) {
    ctx.beginPath()
    ctx.arc(...pos, size, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }
  const lines = []
  for (const j of [0, 1]) {
    lines.push([r.hinge, r.arms[j], r.elbows[j], r.wrists[j], r.hands[j]].filter(Boolean))
    if (r.legs[j].visible) lines.push([r.hinge, r.legs[j], r.calves[j], r.feet[j]])
    if ($('points').checked) mark(project(r.wrists[j] || r.hands[j]), '#ffa623', 6)
    if ($('feet').checked && r.legs[j].visible) {
      const p = project(r.feet[j], -0.141),
        y = project(a.base)[1]
      ctx.fillStyle = '#31513c'
      ctx.fillRect(x + 8, y, w - 16, 1)
      mark(p, Math.abs(p[1] - y) < 3 ? '#a8fb44' : '#ee4939', 5)
    }
  }
  for (const line of lines) {
    ctx.beginPath()
    for (const node of line) ctx.lineTo(...project(node))
    if ($('bones').checked) {
      ctx.strokeStyle = '#09caf6'
      ctx.lineWidth = 2
      ctx.stroke()
    }
    if ($('joints').checked) for (const node of line) mark(project(node), '#e6317c', 3)
  }
}
function pose(a, t) {
  const { name, rig, take } = a
  a.neutral()
  a.base.position.set(0, 0, 0)
  if (clips[take]) retarget(rig, sample(rig, clips[take], t / a.length))
  else if (take !== 'performance' || a.guest)
    perform(rig, take === 'walkBy' || take === 'performance' ? 'walk' : take, t / a.length, t * 9.4)
  else if (name === 'Runner') {
    // Reconstruct the preceding two footprints so seeking backwards or
    // advancing one frame gives the same solution as continuous playback.
    a.cycle = null
    for (const step of [0, 1, 2, 2 + ((t * 3.2) % 2)]) {
      a.base.position.x = step * 0.73
      runningPose(
        a,
        1,
        0,
        () => 0.011,
        () => {},
      )
    }
    a.base.position.x = 0
  } else idle(rig, t, name, names.indexOf(name))
}
function draw() {
  const w = canvas.clientWidth / actors.length,
    h = canvas.clientHeight
  ctx.clearRect(0, 0, canvas.clientWidth, h)
  const hill = $('stage').value === 'Hillside'
  if (hill) {
    weather.time.value = at
    field.step(0, true)
  }
  renderer.setScissorTest(true)
  for (const [index, a] of actors.entries()) {
    const left = w * index
    renderer.setScissor(left, 0, w, h)
    renderer.setViewport(left, 0, w, h)
    renderer.clear()
    const dims = $('size').value === 'Phone' ? portrait : desktop
    const unit = dims[a.guest ? 'Guest' : a.name][2]
    const scale =
      (($('size').value === 'Close-up' ? Math.min(w / 3.72, h / 3.75) : unit) * $('zoom').value) / 100
    let ground = 0.5 - (1.23 * scale) / h
    if (hill) {
      const crest = field.sky(0.5)
      const delta = Math.max(0, 0.21 - crest)
      skyCamera.position.y = -delta * skyCamera.top
      renderer.render(fieldScene, skyCamera)
      renderer.clearDepth()
      ground = crest + delta - 0.082
    }
    pose(a, at === a.length ? at : at % a.length)
    a.base.rotation.y = angle - (fixedView ? a.model.rotation.y : 0)
    a.body.rotation.x = hill ? 0.099 : 0.063
    a.base.scale.z = hill ? 0.26 : 1
    const cam = a.camera
    cam.right = w / scale / 2
    cam.left = -cam.right
    cam.bottom = (-ground * h) / scale
    cam.top = cam.bottom + h / scale
    cam.updateProjectionMatrix()
    a.scene.overrideMaterial = $('silhouette').checked ? silhouette : null
    a.dark.visible = !a.scene.overrideMaterial
    renderer.render(a.scene, cam)
    debug(a, left, w, h)
  }
  $('stamp').textContent = at.toFixed(2) + ' s · ' + Math.round(at * fps) + ' f'
  $('time').value = Math.round(at * fps)
  $('play').textContent = playing ? 'Pause' : 'Play'
}
function seek(frame) {
  playing = false
  at = Math.min(duration, Math.max(0, frame / fps))
  draw()
}
$('time').oninput = (e) => seek(+e.target.value)
$('prev').onclick = () => seek(Math.round(at * fps) - 1)
$('next').onclick = () => seek(Math.round(at * fps) + 1)
$('play').onclick = () => {
  playing = !playing
  draw()
}
$('restart').onclick = () => {
  at = 0
  playing = true
  draw()
}
for (const el of document.querySelectorAll('[data-angle]'))
  el.onclick = () => {
    fixedView = true
    angle = (el.dataset.angle * Math.PI) / 180
    draw()
  }
for (const id of ['actor', 'first', 'second', 'stage', 'size']) $(id).onchange = setUp
for (const el of document.querySelectorAll('.tools input')) el.oninput = draw
const screen = $('screen')
screen.onpointerdown = (e) => {
  screen.setPointerCapture(e.pointerId)
  pointer = e.clientX
}
screen.onpointermove = (e) => {
  if (pointer !== null) {
    angle += (e.clientX - pointer) * 0.012
    pointer = e.clientX
    draw()
  }
}
screen.onlostpointercapture = () => (pointer = null)
screen.onwheel = (e) => {
  e.preventDefault()
  $('zoom').value = Number($('zoom').value) - e.deltaY * 0.14
  draw()
}
function tick(now) {
  if (playing) {
    at = (at + Math.min(0.08, (now - last) / 1000) * $('speed').value) % duration
    draw()
  }
  last = now
  requestAnimationFrame(tick)
}
setUp()
new ResizeObserver(resize).observe(screen)
requestAnimationFrame(tick)
