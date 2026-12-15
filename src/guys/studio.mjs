import './studio.css'
import {
  catalog,
  options,
  colors,
  ranges,
  defaults,
  traits,
  starter,
  skirtExample,
  skinTones,
  hairPalette,
  models,
  efforts,
  modelFor,
} from './kit.mjs'
import {
  draft,
  hasSavedDraft,
  saveDraft,
  owner,
  tryPrivate,
  guestList,
  remaining,
  publish,
  removeMine,
  describe,
  events,
  hill,
  start,
  refresh,
  localTime,
} from './client.mjs'
import { viewer } from './viewer.mjs'

const pick = (items) => items[Math.floor(Math.random() * items.length)]
const title = (s) => s[0].toUpperCase() + s.slice(1)
const same = (a, b) => Object.keys(defaults).every((k) => a[k] === b[k])
const paths = {
  body: 'M9 4a3 3 0 1 0 6 0 3 3 0 1 0-6 0M5 13v-2q0-3 4-3h6q4 0 4 3v2l-3 1v7h-3l-1-6-1 6H8v-7z',
  head: 'M4 13C1 5 7 2 12 2s11 3 8 11c3 0 2 4-1 4-3 6-11 6-14 0-3 0-4-4-1-4zM9 12v1m6-1v1',
  hair: 'M3 18Q0 2 12 3q10 0 9 15l-4-3-1-6-1 3-5-3-3 4-1-2-1 5z',
  eyes: 'M2 12Q12-2 22 12 12 26 2 12zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  mouth: 'M2 11q7-5 10-2 3-3 10 2-9 14-20 0zm0 0q10 3 20 0',
  tops: 'M8 3 2 6l2 6 3-1v10h10V11l3 1 2-6-6-3a4 4 0 0 1-8 0z',
  bottoms: 'M6 3h12l2 18h-6l-2-11-2 11H4L6 3zM6 7h12',
  shoes: 'M3 7q3 3 7-1l5 5 6 2v5H3zM3 15h18m-10-5 2-2',
  accessories: 'M3 12h4m10 0h4M3 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0m10 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0m-2 0h2',
  pose: 'M9 5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0M3 6l8 5 10-3M11 11l1 4-8 5m8-5 5 6',
  personality: 'M12 21C6 16 2 13 2 8A5.5 5.5 0 0 1 12 5a5.5 5.5 0 0 1 10 3q0 5-10 13z',
  manual: 'M12 2 2 7v10l10 5 10-5V7L12 2zM2 7l10 5 10-5M12 12v10M7 4.5l10 5',
  ai: 'M10 5q1 8 8 9-7 1-8 8-1-7-8-8 7-1 8-9zM18 2q0 4 4 4-4 0-4 4 0-4-4-4 4 0 4-4z',
  undo: 'M9 4 3 10l6 6M3 10h11q7 0 7 6v3',
  redo: 'M15 4l6 6-6 6m6-6H10q-7 0-7 6v3',
  reset: 'M4 4v6h6 M4 10a8.3 8.3 0 1 1 .7 6',
  shuffle: 'M3 6h3c4 0 8 12 12 12h3M18 15l3 3-3 3M3 18h3q2 0 4-3M14 9q2-3 4-3h3M18 3l3 3-3 3',
  back: 'M14 5l-7 7 7 7M7 12h14',
  down: 'm6 9 6 6 6-6',
  size: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  plus: 'M5 12h14m-7-7v14',
  minus: 'M5 12h14',
  left: 'M15 5 8 12l7 7',
  right: 'M9 5l7 7-7 7',
  send: 'M12 20V4m-7 7 7-7 7 7',
  check: 'm4 12 5 5L20 6',
}
const icon = (k) =>
  `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`
const tool = (k, name, attr = 'data-' + k) =>
  `<button ${attr} title="${name}" aria-label="${name}">${icon(k)}</button>`
const fields = {
  headSize: 'Size',
  cheeks: 'Width',
  stature: 'Height',
  eyes: 'Spacing',
  glance: 'Gaze',
  fit: 'Fit',
  tilt: 'Head tilt',
  quirk: 'Quirk',
  outfit: 'Top',
  style: 'Haircut',
  prop: 'Carry',
  hat: 'Headwear',
}
const label = (k) => fields[k] || title(k)
const select = (k) =>
  `<select name="${k}" aria-label="${label(k)}">${options[k].map((v) => `<option>${v}</option>`).join('')}</select>`
const slider = (k) =>
  `<label class="scale">${label(k)}<input type="range" name="${k}" min="${ranges[k][0]}" max="${ranges[k][1]}"><output data-output="${k}"></output></label>`
const display = (k, v) =>
  k === 'head'
    ? catalog.find((row) => row[0] === v)[1]
    : k === 'outfit'
      ? {
          Fashion: 'Denim',
          'Muay Thai': 'Tank',
          Runner: 'Track',
          DJ: 'Jumper',
          Tech: 'Hoodie',
          Yuzu: 'Tabby',
          'Boh Boh': 'Calico',
        }[v]
      : v
const grid = (k) =>
  `<div class="tiles" role="group" aria-label="${label(k)}">${options[k].map((v) => `<button data-part="${k}" data-pick="${v}"><canvas aria-hidden="true"></canvas><span>${display(k, v)}</span>${icon('check')}</button>`).join('')}</div>`
const dye = (k, list, name) =>
  `<h3>${name}</h3><div class="swatches">${Object.entries(list)
    .map(
      ([v, c]) =>
        `<button title="${v}" aria-label="${name} · ${v}" data-part="${k}" data-pick="${v}" style="--ink:${c || 'conic-gradient(#f65536,#fcda72,#84bc7e,#87abd8,#dd77bb,#f65536)'}"></button>`,
    )
    .join('')}</div>`
const panels = {
  body: grid('body') + dye('skin', skinTones, 'Skin tone') + slider('stature'),
  head: grid('head') + slider('headSize') + slider('cheeks'),
  hair: grid('style') + dye('hair', hairPalette, 'Hair color'),
  eyes: grid('expression') + slider('eyes') + slider('glance'),
  mouth: grid('mouth'),
  tops: grid('outfit') + dye('color', colors, 'Fabric'),
  bottoms: grid('bottoms'),
  shoes: grid('shoes'),
  accessories:
    grid('hat') + slider('fit') + '<h3>Carry</h3>' + grid('prop') + '<h3>Details</h3>' + grid('detail'),
  pose: grid('pose') + slider('tilt'),
  personality: `<label class="quirk">Quirk ${select('quirk')}</label>${traits.map(slider).join('')}<div class="replay"><button data-replay>${icon('reset')} Replay butterfly</button><span role="status" data-reaction></span></div>`,
}
const tabs = Object.keys(panels)
const modelOptions = models
  .map((m) => `<button data-model="${m.id}">${m.label}<small>${m.maker}</small></button>`)
  .join('')
const effortOptions = efforts.map((e) => `<button data-effort="${e}">${title(e)}</button>`).join('')
const layout = `<div class="studio" data-step="start">
  <div class="sculpt">
    <div class="surface"><button data-back>${icon('back')} Back</button>
      <div class="tools">${['undo', 'redo', 'reset', 'shuffle'].map((k) => tool(k, title(k))).join('')}</div>
    </div>
    <div class="turntable">
      <canvas tabindex="0" aria-label="3D character. Drag or use the arrow keys to turn."></canvas>
      <img hidden class="portrait" alt="Starter portrait"><p class="load-note">Setting up the studio…</p>
      <img hidden class="visitor" src="/visitor.svg" alt="">
    </div>
    <div class="rotate">${tool('left', 'Turn left', 'data-turn="-1"')}${tool('right', 'Turn right', 'data-turn="1"')}<i></i>${tool('minus', 'Zoom out', 'data-zoom="-1"')}${tool('plus', 'Zoom in', 'data-zoom="1"')}<i></i><button data-size aria-pressed="false">${icon('size')}<span>Hill size</span></button></div>
  </div>
  <div class="launch">
    <button data-create="manual" class="go">${icon('manual')}Build from premade parts</button>
    <button data-create="ai">${icon('ai')}Create with AI</button>
  </div>
  <div class="composer">
    <div class="prompt">
      <textarea aria-label="Describe your little guy" rows="2" maxlength="220" autocomplete="off" placeholder="Describe your little guy…"></textarea>
      <div class="choose">
        <button data-menu="model" aria-expanded="false" aria-label="Model"><span></span>${icon('down')}</button>
        <button data-menu="effort" aria-expanded="false" aria-label="Effort"><span></span>${icon('down')}</button>
        <button data-menu="both" aria-expanded="false" aria-label="Model and effort"><span></span>${icon('down')}</button>
        <button data-ai class="go">Generate ${icon('send')}</button>
      </div>
      <div class="settings" hidden><section data-models><h3>Model</h3>${modelOptions}</section><section data-efforts><h3>Effort</h3>${effortOptions}<small>Higher effort may take longer</small></section></div>
    </div>
    <div class="ai-note"><span role="status" data-message></span><button data-demo hidden>Try a local example</button><button data-manual>Build by hand</button></div>
  </div>
  <div class="workbench">
    <div class="identity"><div>${select('name')}${icon('down')}</div><span class="hill-info"></span><button data-restore>Load shared look</button><button data-remove>Remove</button></div>
    <div class="panels">
      <div class="tabstrip" role="tablist" aria-label="Character parts">${tabs.map((k) => `<button role="tab" data-tab="${k}" aria-controls="parts" id="tab-${k}">${icon(k)}${title(k)}</button>`).join('')}</div>
      <div class="parts" id="parts" role="tabpanel" tabindex="0"></div>
    </div>
    <p class="feedback" role="alert" hidden></p>
    <div class="release">
      <label class="persist"><input type="checkbox" role="switch" name="persist"><i></i>Persist</label>
      <div class="help"><button data-help aria-label="About Persist" aria-describedby="persist-tip">?</button><span id="persist-tip" role="tooltip"></span></div>
      <button data-cancel>Cancel</button><button data-save class="go">Save</button>
    </div>
  </div>
</div>`
const settingsKey = 'studio-view'
function readSettings() {
  try {
    return JSON.parse(sessionStorage.getItem(settingsKey)) || {}
  } catch {
    return {}
  }
}
function lifetime(ms) {
  const hours = ms / 3600000
  if (hours >= 48 && hours % 24 === 0) return hours / 24 + ' days'
  if (hours < 1) return Math.round(hours * 60) + (Math.round(hours * 60) === 1 ? ' minute' : ' minutes')
  return hours + (hours === 1 ? ' hour' : ' hours')
}
export function mount(host, { home, close }) {
  host.innerHTML = layout
  const $ = (s) => host.querySelector(s),
    all = (s) => host.querySelectorAll(s)
  const root = $('.studio'),
    parts = $('.parts'),
    persist = $('[name=persist]'),
    prompt = $('textarea')
  const saved = readSettings()
  let selected = modelFor(saved.model, saved.effort) || null,
    effort = efforts.includes(saved.effort) ? saved.effort : 'low'
  let r = draft(),
    tab = 'body',
    busy = false,
    closed = false,
    group,
    request,
    small = false,
    ownerId,
    initialized = false,
    edited = false,
    notice = '',
    menu = ''
  const prev = [],
    next = []
  const view = viewer($('.sculpt'), (patch, gesture) => edit({ ...r, ...patch }, gesture))
  const mine = () => guestList().find((g) => g.mine)
  const full = () => hill.guests.length >= hill.cap && !owner()
  const online = (m) => hill.online && !hill.paused && hill.providers.includes(m.provider)
  const rememberSettings = () => {
    try {
      sessionStorage.setItem(
        settingsKey,
        JSON.stringify({
          model: selected?.id,
          effort,
          prompt: prompt.value,
          angle: view.settings().angle,
        }),
      )
    } catch {}
  }
  prompt.value = typeof saved.prompt === 'string' ? saved.prompt.slice(0, 220) : ''
  if (Number.isFinite(saved.angle)) view.turn(saved.angle)
  function status(msg = '') {
    $('.feedback').textContent = msg
    $('.feedback').hidden = !msg
  }
  function paint(refreshTiles = false) {
    for (const el of all('select, .parts input')) {
      el.value = r[el.name]
      if (el.type === 'range') $('[data-output="' + el.name + '"]').textContent = el.value
    }
    for (const b of all('[data-part]'))
      b.setAttribute('aria-pressed', String(r[b.dataset.part] === b.dataset.pick))
    view.update(r)
    if (refreshTiles) view.tiles(all('.tiles canvas'))
    availability()
  }
  function edit(value, gesture) {
    if (busy || same(r, value)) return
    stop()
    if (!gesture || gesture !== group) {
      prev.push(r)
      if (prev.length > 48) prev.shift()
      next.length = 0
    }
    group = gesture
    const updateTiles =
      !gesture &&
      [...all('.tiles')].some((grid) =>
        Object.keys(value).some(
          (k) => value[k] !== r[k] && k !== grid.querySelector('button').dataset.part,
        ),
      )
    r = value
    remember(updateTiles)
  }
  function remember(tiles = true) {
    edited = true
    status(saveDraft(r) ? '' : 'Your draft stays on this page while storage is off.')
    paint(tiles)
  }
  function history(from, to) {
    if (!from.length || busy) return
    to.push(r)
    r = from.pop()
    group = null
    remember()
  }
  function showTab(key, focus = false) {
    tab = key
    for (const b of all('[data-tab]')) {
      const active = key === b.dataset.tab
      b.setAttribute('aria-selected', String(active))
      b.tabIndex = active ? 0 : -1
      if (active) {
        if (focus) b.focus({ preventScroll: true })
        b.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'instant' })
      }
    }
    parts.innerHTML = panels[key]
    parts.setAttribute('aria-labelledby', 'tab-' + key)
    parts.scrollTop = 0
    view.shape(['body', 'head'].includes(key))
    paint(true)
  }
  function step(name) {
    if (busy) return
    stop()
    showMenu('')
    root.dataset.step = name
    if (name === 'editor') showTab(tab, true)
    else {
      view.shape(false)
      view.tiles([])
      if (name === 'ai') prompt.focus({ preventScroll: true })
      else $('[data-create=manual]').focus({ preventScroll: true })
    }
    availability()
  }
  function showMenu(key) {
    menu = key
    $('.settings').hidden = !key
    $('[data-models]').hidden = key === 'effort'
    $('[data-efforts]').hidden = key === 'model'
    for (const b of all('[data-menu]')) b.setAttribute('aria-expanded', String(b.dataset.menu === key))
  }
  function availability() {
    if (closed) return
    const own = owner()
    if (hill.ready && !initialized) {
      initialized = true
      ownerId = own?.id
      persist.checked = !!own && !mine()?.private && !edited && (!hasSavedDraft() || same(own.recipe, r))
      if (persist.checked && !same(r, own.recipe) && !hasSavedDraft()) {
        r = own.recipe
        paint(true)
        return
      }
    } else if (initialized && ownerId !== own?.id && !busy) {
      ownerId = own?.id
      persist.checked = false
      status('Your place on the hill changed. Your draft is safe.')
    }
    const shared = persist.checked
    const blocked = full() || !hill.online || hill.paused
    const unavailable = full()
      ? 'Hill full.' + (hill.next ? ' A spot opens ' + localTime(hill.next) + '.' : '')
      : hill.paused
        ? 'Sharing paused.'
        : 'Sharing offline.'
    $('.hill-info').textContent = own
      ? 'Shared · ' + remaining(own.expires)
      : full() || (shared && blocked)
        ? unavailable
        : ''
    $('[data-restore]').hidden = !own || same(own.recipe, r)
    $('[data-remove]').hidden = !mine()
    $('[data-remove]').disabled = busy || (!!own && !mine()?.private && (!hill.online || hill.paused))
    $('[data-remove]').textContent = mine()?.private && own ? 'Remove private' : 'Remove'
    $('[data-undo]').disabled = busy || !prev.length
    $('[data-redo]').disabled = busy || !next.length
    for (const el of all(
      '[data-back],[data-cancel],[data-shuffle],[data-reset],[data-restore],[name=name]',
    ))
      el.disabled = busy
    persist.disabled = busy || !hill.ready
    $('[data-save]').disabled = busy || !hill.ready || full() || (shared && blocked)
    $('[data-save]').textContent = busy ? 'Saving…' : 'Save'
    $('#persist-tip').textContent = own
      ? 'Your shared guest has ' +
        remaining(own.expires) +
        '. Turn off to try changes privately. The shared version stays as it is.'
      : 'Turn this on to keep your little guy on the hill for everyone who visits. They’ll stay for ' +
        lifetime(hill.ttl) +
        ' after you save.'
    if (!selected && hill.ready) selected = models.find(online) || null
    const m = selected || models[0]
    $('[data-menu=model] span').textContent = m.label
    $('[data-menu=effort] span').textContent = title(effort)
    $('[data-menu=both] span').textContent = m.label + ' · ' + title(effort)
    for (const b of all('[data-model]')) {
      b.disabled = !online(models.find((item) => item.id === b.dataset.model))
      b.setAttribute('aria-pressed', String(m.id === b.dataset.model))
    }
    for (const b of all('[data-effort]'))
      b.setAttribute('aria-pressed', String(effort === b.dataset.effort))
    const noModels = !models.some(online)
    $('[data-demo]').hidden = !hill.ready || !noModels
    $('[data-ai]').disabled = !!request || !online(m) || !prompt.value.trim() || full()
    $('[data-ai]').innerHTML = request ? 'Working…' : 'Generate ' + icon('send')
    $('[data-message]').textContent =
      notice ||
      (!hill.ready
        ? ''
        : full()
          ? unavailable
          : noModels
            ? 'AI is offline.'
            : !online(m)
              ? 'Choose an available model.'
              : '')
    $('[data-manual]').textContent = request ? 'Cancel' : 'Build by hand'
  }
  function stop() {
    request?.abort()
    request = null
    notice = ''
  }
  async function generate() {
    if (request || !selected || !online(selected) || $('[data-ai]').disabled) return
    const ac = (request = new AbortController())
    notice = ''
    rememberSettings()
    availability()
    try {
      const { patch, substitute } = await describe(
        { model: selected.id, effort, prompt: prompt.value },
        ac.signal,
      )
      if (closed || ac !== request) return
      persist.checked = false
      edit({ ...r, ...patch })
      tab = 'tops'
      step('editor')
      if (substitute !== 'none')
        status(
          label(substitute) + ' unavailable. Used ' + display(substitute, r[substitute]) + ' instead.',
        )
    } catch (error) {
      if (!closed && ac === request) {
        notice = error.message
        if (error.code === 'unavailable') refresh()
      }
    } finally {
      if (ac === request) request = null
      availability()
    }
  }
  async function save(remove = false) {
    if (busy || (!remove && $('[data-save]').disabled)) return
    busy = true
    status()
    availability()
    try {
      if (remove) {
        if (mine()?.private) tryPrivate(null)
        else await removeMine()
        ownerId = owner()?.id
        persist.checked = false
        if (!closed) status('Removed from the hill. Your draft is here.')
      } else {
        saveDraft(r)
        if (persist.checked) await publish(r)
        else tryPrivate(r)
        if (!closed) home()
      }
    } catch (e) {
      if (!closed) status(e.message)
    } finally {
      busy = false
      availability()
    }
  }
  for (const b of all('[data-tab]')) b.onclick = () => showTab(b.dataset.tab)
  $('.tabstrip').onkeydown = (e) => {
    const i = tabs.indexOf(tab)
    const at = {
      Home: 0,
      End: tabs.length - 1,
      ArrowRight: i + 1,
      ArrowDown: i + 1,
      ArrowLeft: i - 1,
      ArrowUp: i - 1,
    }[e.key]
    if (at === undefined) return
    e.preventDefault()
    showTab(tabs[(at + tabs.length) % tabs.length], true)
  }
  parts.onclick = (e) => {
    const b = e.target.closest('[data-part]')
    if (b) edit({ ...r, [b.dataset.part]: b.dataset.pick })
    if (e.target.closest('[data-replay]')) $('[data-reaction]').textContent = view.encounter('butterfly')
  }
  parts.oninput = (e) => {
    const el = e.target
    if (el.type === 'range') edit({ ...r, [el.name]: +el.value }, el)
    if ($('[data-reaction]')) $('[data-reaction]').textContent = ''
  }
  parts.onchange = (e) => {
    group = null
    if (e.target.name === 'quirk') edit({ ...r, quirk: e.target.value })
    else view.tiles(all('.tiles canvas'))
  }
  $('[name=name]').onchange = (e) => edit({ ...r, name: e.target.value })
  $('[data-undo]').onclick = () => history(prev, next)
  $('[data-redo]').onclick = () => history(next, prev)
  $('[data-reset]').onclick = () => {
    persist.checked = false
    edit(starter(0))
    availability()
  }
  $('[data-shuffle]').onclick = () => {
    const value = starter(0)
    for (const k of [
      'name',
      'head',
      'outfit',
      'pose',
      'body',
      'color',
      'quirk',
      'shoes',
      'bottoms',
      'mouth',
      'style',
      'hat',
      'hair',
      'skin',
    ])
      value[k] = pick(options[k])
    for (const k of traits) value[k] = Math.round(Math.random() * 100)
    persist.checked = false
    edit(value)
  }
  for (const b of all('[data-turn]')) b.onclick = () => view.turn((+b.dataset.turn * Math.PI) / 4)
  for (const b of all('[data-zoom]'))
    b.onclick = () => {
      if (small) $('[data-size]').click()
      view.zoom(+b.dataset.zoom * 0.15)
    }
  $('[data-size]').onclick = (e) => {
    small = !small
    e.currentTarget.setAttribute('aria-pressed', String(small))
    $('[data-size] span').textContent = small ? 'Studio size' : 'Hill size'
    view.size(small)
  }
  $('[data-create=manual]').onclick = () => step('editor')
  $('[data-create=ai]').onclick = () => step('ai')
  $('[data-back]').onclick = () => step('start')
  $('[data-cancel]').onclick = close
  $('[data-save]').onclick = () => save()
  $('[data-remove]').onclick = () => save(true)
  $('[data-restore]').onclick = () => {
    if (owner()) edit(owner().recipe)
  }
  persist.onchange = () => {
    status()
    availability()
  }
  $('[data-help]').onclick = () => $('.help').classList.toggle('open')
  $('[data-help]').onblur = () => $('.help').classList.remove('open')
  for (const b of all('[data-menu]'))
    b.onclick = () => showMenu(menu === b.dataset.menu ? '' : b.dataset.menu)
  for (const b of all('[data-model],[data-effort]'))
    b.onclick = () => {
      stop()
      if (b.dataset.model) selected = models.find((m) => m.id === b.dataset.model)
      if (b.dataset.effort) effort = b.dataset.effort
      rememberSettings()
      $('[data-menu=' + menu + ']').focus({ preventScroll: true })
      if (menu !== 'both') showMenu('')
      availability()
    }
  root.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.settings,[data-menu]')) showMenu('')
    if (!e.target.closest('.help')) $('.help').classList.remove('open')
  })
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu) {
      e.preventDefault()
      $('[data-menu=' + menu + ']').focus({ preventScroll: true })
      showMenu('')
    } else if (
      root.dataset.step === 'editor' &&
      (e.metaKey || e.ctrlKey) &&
      e.key.toLowerCase() === 'z'
    ) {
      e.preventDefault()
      if (e.shiftKey) history(next, prev)
      else history(prev, next)
    }
  })
  prompt.oninput = () => {
    stop()
    rememberSettings()
    availability()
  }
  prompt.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault()
      generate()
    }
  }
  $('[data-ai]').onclick = generate
  $('[data-manual]').onclick = () => {
    if (request) {
      stop()
      availability()
    } else step('editor')
  }
  $('[data-demo]').onclick = () => {
    persist.checked = false
    edit({ ...skirtExample })
    tab = 'bottoms'
    step('editor')
    status('Local example · No request sent.')
  }
  const viewport = window.visualViewport
  function fit() {
    if (!viewport) return
    root.style.setProperty(
      '--available',
      Math.round(
        viewport.height - $('.studio').closest('dialog').querySelector('.showcase__bar').offsetHeight,
      ) + 'px',
    )
  }
  fit()
  viewport?.addEventListener('resize', fit)
  viewport?.addEventListener('scroll', fit)
  window.addEventListener('online', refresh)
  events.addEventListener('change', availability)
  const end = start()
  refresh()
  paint()
  return () => {
    closed = true
    rememberSettings()
    stop()
    viewport?.removeEventListener('resize', fit)
    viewport?.removeEventListener('scroll', fit)
    events.removeEventListener('change', availability)
    window.removeEventListener('online', refresh)
    if (!document.querySelector('#top .neighbors')) end()
    view.dispose()
  }
}
