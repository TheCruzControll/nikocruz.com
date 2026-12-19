import './studio.css'
import {
  catalog,
  options,
  colors,
  ranges,
  newDraft, valid, looks, coats, complexions, strands, fabrics, irises,
  residents, partsFor, fits, changeSpecies, disposition,
  traits,
  starter,
  villageLook,
  personalities,
  personality,
  personalityOf,
  skirtExample,
  skinTones,
  hairPalette,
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
import { reactions, pastime } from './village-motion.mjs'
import { draftContext, localTurn, applyTurn } from './draft-tools.mjs'
import { viewer } from './viewer.mjs'
import { familiarLine } from './interests.mjs'

const pick = (items) => items[Math.floor(Math.random() * items.length)]
const title = (s) => s[0].toUpperCase() + s.slice(1)
const same = (a, b) => a.version === b.version && Object.keys(a).every((k) => a[k] === b[k])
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
  `<button ${attr} data-hint aria-label="${name}">${icon(k)}</button>`
const fields = {
  headSize: 'Size', eyeset:'Eyes', head:'Species',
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
  hat: 'Accessories',
  subtype: 'Return greeting',
}
const valueText = (recipe, key) => key === 'subtype' ? familiarLine(recipe, 3) : partName(key, recipe[key])
const partName = (key, value) => key === 'body' && value === 'Classic' ? 'Standard' : value
const label = (k) => fields[k] || title(k)
const editorTab = key => ({
  style:'hair', hair:'hair', outfit:'tops', color:'tops', eyeset:'eyes', iris:'eyes',
  brow:'eyes', eyes:'eyes', glance:'eyes', expression:'eyes', nose:'mouth', mouth:'mouth',
  detail:'mouth', hat:'accessories', prop:'accessories', fit:'accessories',
  bottoms:'bottoms', shoes:'shoes', pose:'pose', tilt:'pose', head:'body', body:'body',
  stature:'body', skin:'head', fur:'head', ears:'head', tail:'head', markings:'head',
  cheeks:'head', headSize:'head',
})[key] || 'personality'
const select = (k, values=options[k]) =>
  `<select name="${k}" aria-label="${label(k)}">${values.map((v) => `<option>${v}</option>`).join('')}</select>`
const slider = (k) =>
  `<label class="scale"><span>${label(k)}</span><input type="range" name="${k}" min="${ranges[k][0]}" max="${ranges[k][1]}"><output data-output="${k}"></output>${k==='fit'?'<span class="fit-range" aria-hidden="true"></span>':''}</label>`
const display = (k, v) =>
  k === 'head'
    ? catalog.find((row) => row[0] === v)?.[1] ?? 'Villager'
    : k === 'outfit'
      ? {
          Selvedge: 'Selvedge',
          Fashion: 'Denim',
          'Muay Thai': 'Tank',
          Runner: 'Track',
          DJ: 'Jumper',
          Tech: 'Hoodie',
          Yuzu: 'Tabby',
          'Boh Boh': 'Calico',
        }[v]
      : v
const grid = (k, values=options[k], modern=false) =>
  `<div class="tiles" role="group" aria-label="${label(k)}">${values.map((v) => `<button data-part="${k}" data-pick="${v}"><canvas aria-hidden="true"></canvas><span>${modern ? partName(k, v) : display(k, v)}</span>${icon('check')}</button>`).join('')}</div>`
const dye = (k, list, name) =>
  `<h3>${name}</h3><div class="swatches">${Object.entries(list)
    .map(
      ([v, c]) =>
        `<button title="${v}" aria-label="${name} · ${v}" data-part="${k}" data-pick="${v}" style="--ink:${c || 'conic-gradient(#f65536,#fcda72,#84bc7e,#87abd8,#dd77bb,#f65536)'}"></button>`,
    )
    .join('')}</div>`
const panels = {
  body: '<div class="classic-options"><button data-village>Classic Niko</button><button data-modern>New villager</button></div>' + grid('body') + dye('skin', skinTones, 'Skin tone') + slider('stature'),
  head: grid('head') + slider('headSize') + slider('cheeks'),
  hair: grid('style') + dye('hair', hairPalette, 'Hair color'),
  eyes: grid('expression') + slider('eyes') + slider('glance'),
  mouth: grid('mouth'),
  tops: grid('outfit') + dye('color', colors, 'Fabric'),
  bottoms: grid('bottoms'),
  shoes: grid('shoes'),
  accessories:
    grid('hat') + slider('fit') + '<h3>Carry</h3>' + grid('prop') + '<h3>Details</h3>' + grid('detail'),
  pose: `<div class="replay" data-moves hidden role="group" aria-label="Try a move"><h3>Preview a move</h3>${Object.entries(reactions).map(([key,label])=>`<button data-gesture="${key}" aria-pressed="false">${label}</button>`).join('')}</div><h3>Saved pose</h3>`+
    grid('pose') + slider('tilt'),
  personality: `<label class="quirk">Personality <select data-temperament aria-label="Personality"><option value="" disabled>Custom</option>${Object.keys(personalities).map(k=>`<option>${k}</option>`).join('')}</select></label><label class="quirk">Quirk ${select('quirk')}</label>${traits.map(slider).join('')}<div class="replay"><button data-replay>${icon('reset')} Replay butterfly</button><span role="status" data-reaction></span></div>`,
}
const portraitButtons=(attr)=>Object.entries(residents).map(([role,look])=>{
  const image=role.toLowerCase().replaceAll(' ','-')
  return '<button '+attr+'="'+role+'" aria-label="Start from '+look.name+'">'+
    '<img alt="" width="72" height="72" src="/cast/starters/'+image+'.webp">'+
    '<span>'+look.name+'</span></button>'
}).join('')
// Legacy recipes keep their original palettes and part names. A new
// character only offers combinations supported by the selected species.
function appearance(tab, r) {
  if(r.version!==3) return panels[tab]
  const human=r.head==='Human'
  const gallery=(k,title='')=>(title ? '<h3>'+title+'</h3>' : '')+grid(k,looks[k].filter(v=>fits(r.head,k,v)),true)
  switch(tab){
    case 'body':
      return gallery('head')+gallery('body','Build')+slider('stature')+
        '<details class="studio-alternates"><summary>Start from a resident</summary><div>'+
        portraitButtons('data-template')+
        '<button data-village>Classic Niko</button></div></details>'
    case 'head':
      return (human?dye('skin',complexions,'Skin tone'):dye('fur',coats,'Fur')+gallery('markings','Markings')+
        gallery('ears','Ears')+gallery('tail','Tail'))+slider('headSize')+slider('cheeks')
    case 'hair':return gallery('style')+dye('hair',strands,'Hair color')
    case 'eyes':return dye('iris',irises,'Eye color')+gallery('eyeset','Shape')+gallery('brow','Brows')+
      gallery('expression','Expression')+slider('eyes')+slider('glance')
    case 'mouth':return gallery('nose','Nose')+gallery('mouth','Mouth')+gallery('detail','Details')
    case 'tops':return gallery('outfit')+dye('color',fabrics,'Fabric')
    case 'bottoms':return gallery('bottoms')
    case 'shoes':return gallery('shoes')
    case 'accessories':return gallery('hat')+slider('fit')+
      '<h3 class="carry-heading"><span>Carry</span><button data-carry>Carry <span></span>'+icon('down')+'</button></h3>'+gallery('prop')
    case 'personality':return '<label class="quirk">Personality <select data-temperament aria-label="Personality">'+
      looks.personality.map(k=>'<option>'+k+'</option>').join('')+'</select></label>'+
      '<label class="quirk">Hobby '+select('hobby',looks.hobby)+'</label>'+
      '<div class="replay scenarios" role="group" aria-labelledby="preview-title">'+
      '<h3 id="preview-title">Preview an interaction</h3>'+
      ['butterfly','ball','neighbor','music'].map(key=>'<button data-replay="'+key+'" aria-pressed="false">'+title(key)+'</button>').join('')+
      '<span role="status" data-reaction></span></div>'+
      '<details class="studio-alternates"><summary>Fine-tune</summary><label class="quirk">Return greeting <select name="subtype"></select>'+
      '</label><label class="quirk">Quirk '+select('quirk')+'</label>'+traits.map(slider).join('')+'</details>'
    default:return panels[tab]
  }
}

const tabs = Object.keys(panels)
const layout = `<div class="studio" data-step="start">
  <div class="sculpt">
    <div class="surface"><button data-back>${icon('back')} Back</button>
      <div class="tools">${tool('ai','Edit with AI','data-edit-ai')}${['undo', 'redo', 'reset', 'shuffle'].map((k) => tool(k, title(k))).join('')}</div>
    </div>
    <div class="turntable">
      <canvas tabindex="0" aria-label="3D character. Drag or use the arrow keys to turn."></canvas>
      <img hidden class="portrait" alt="Starter portrait"><p class="load-note">Setting up the studio…</p>
      <img hidden class="visitor" src="/visitor.svg" alt="">
    </div>
    <div class="rotate">${tool('left', 'Turn left', 'data-turn="-1"')}${tool('right', 'Turn right', 'data-turn="1"')}<i></i>${tool('minus', 'Zoom out', 'data-zoom="-1"')}${tool('plus', 'Zoom in', 'data-zoom="1"')}<i></i><button data-size aria-pressed="false">${icon('size')}<span>Hill size</span></button></div>
  </div>
  <div class="starters" role="group" aria-label="Start from a resident">
    <p>Start from a resident</p>
    <div>${portraitButtons('data-start-with')}</div>
  </div>
  <div class="launch">
    <button data-create="manual" class="go">${icon('manual')}Build from premade parts</button>
    <button data-create="ai">${icon('ai')}Create with AI</button>
  </div>
  <div class="composer">
    <div class="prompt">
      <textarea aria-label="Describe your little guy" rows="2" maxlength="220" autocomplete="off" placeholder="Describe your little guy…"></textarea>
      <div class="choose">
        <button data-ai class="go">Generate ${icon('send')}</button>
      </div>
    </div>
    <div class="ai-note"><span role="status" data-message></span><button data-answer="Blue eyes" hidden>Blue eyes</button><button data-answer="Blue top" hidden>Blue top</button><button data-demo hidden>Try a local example</button><button data-manual>Build by hand</button></div>
  </div>
  <div class="workbench">
    <div class="identity"><div>${select('name')}${icon('down')}</div><span class="hill-info"></span><button data-restore>Load shared look</button><button data-remove>Remove</button></div>
    <div class="panels">
      <div class="part-nav">
      ${tool('left','Previous category','data-category="-1"')}
      <div class="tabstrip" role="tablist" aria-label="Character parts">${tabs.map((k) => `<button role="tab" data-tab="${k}" aria-controls="parts" id="tab-${k}">${icon(k)}${title(k)}</button>`).join('')}</div>
      ${tool('right','Next category','data-category="1"')}
      </div>
      <div class="parts" id="parts" role="tabpanel" tabindex="0"></div>
    </div>
    <div class="feedback" role="status" hidden></div>
    <div class="release">
      <label class="persist"><input type="checkbox" role="switch" name="persist" aria-describedby="persist-tip"><i></i>Public</label>
      <div class="help"><button data-help aria-label="Who can see my character?" aria-describedby="persist-tip">?</button><span id="persist-tip" role="tooltip"></span></div>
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
export function mount(host, { home, close, resume }) {
  host.innerHTML = layout
  const $ = (s) => host.querySelector(s),
    all = (s) => host.querySelectorAll(s)
  const root = $('.studio'),
    parts = $('.parts'),
    persist = $('[name=persist]'),
    prompt = $('textarea')
  const saved = readSettings()
  let r = resume ?? draft(),
    tab = 'body',
    busy = false,
    closed = false,
    group,
    request,
    small = false,
    ownerId,
    initialized = false,
    edited = false,
    revision = 0,
    selection = '',
    prior = [],
    clarifying = false,
    retry = false,
    lastAccepted = '',
    notice = ''
  const prev = [],
    next = []
  if (resume && hasSavedDraft() && !same(r, draft())) prev.push(draft())
  const view = viewer($('.sculpt'), (patch, gesture) => edit({ ...r, ...patch }, gesture))
  const mine = () => guestList().find((g) => g.mine)
  const full = () => hill.guests.length >= hill.cap && !owner()
  const online = () => hill.online && !hill.paused && hill.providers.length > 0
  const rememberSettings = () => {
    try {
      sessionStorage.setItem(
        settingsKey,
        JSON.stringify({
          prompt: prompt.value,
          angle: view.settings().angle,
        }),
      )
    } catch {}
  }
  prompt.value = typeof saved.prompt === 'string' ? saved.prompt.slice(0, 220) : ''
  if (Number.isFinite(saved.angle)) view.turn(saved.angle)
  let historyNotice = false
  function status(msg = '') {
    historyNotice = false
    $('.feedback').textContent = msg
    $('.feedback').hidden = !msg
  }
  const changeLine=(before,key)=>label(key)+' · '+valueText(before,key)+' → '+valueText(r,key)
  function showChanges(before, changes, action = '') {
    historyNotice = false
    const result = $('.feedback')
    const detail = document.createElement('details')
    const summary = document.createElement('summary')
    const list = document.createElement('ul')
    summary.textContent = action + (changes.includes('personality') ? r.name + ' is now ' + r.personality + ' · ' : '') + changes.length + ' changes'
    list.tabIndex = 0
    list.setAttribute('aria-label','Changes to this character')
    detail.append(summary, list)
    for (const key of changes) {
      const row = document.createElement('li')
      row.textContent = changeLine(before,key)
      list.append(row)
    }
    result.replaceChildren(detail)
    result.hidden = false
  }
  let populated='', nameVersion, inspectedPart=''
  function paint(refreshTiles = false) {
    if(nameVersion!==r.version){
      $('[name=name]').replaceChildren(...partsFor(r).name.map(v=>new Option(v,v)))
      nameVersion=r.version
      const mouth=$('[data-tab=mouth]')
      mouth.lastChild.textContent=r.version===3?'Face':'Mouth'
    }
    const key=tab+'/'+r.version+(r.version===3?'/'+r.head:'')
    if(root.dataset.step==='editor' && key!==populated) {
      const current=parts.contains(document.activeElement)?document.activeElement.dataset.part:null
      parts.innerHTML=appearance(tab,r)
      parts.scrollTop=0
      populated=key
      refreshTiles=true
      if(current)parts.querySelector('[data-part="'+current+'"][data-pick="'+r[current]+'"]')?.focus({preventScroll:true})
    }
    const greeting = $('[name=subtype]')
    if (greeting && greeting.dataset.for !== r.personality) {
      greeting.replaceChildren(...looks.subtype.map(subtype => new Option(familiarLine({...r,subtype},3),subtype)))
      greeting.dataset.for = r.personality
    }
    for (const el of all('select, .parts input')) {
      el.value = el.hasAttribute('data-temperament') ? personalityOf(r) : r[el.name]
      if (el.type === 'range') $('[data-output="' + el.name + '"]').textContent = el.value
    }
    for (const b of all('[data-part]'))
      b.setAttribute('aria-pressed', String(r[b.dataset.part] === b.dataset.pick))
    const moves = $('[data-moves]')
    if (moves) moves.hidden = !view.canPreview(r)
    const reaction = parts.querySelector('[data-reaction]')
    if (reaction) {
      reaction.textContent = ''
      for (const b of all('[data-replay][aria-pressed=true]')) b.setAttribute('aria-pressed','false')
    }
    view.update(r)
    const isModern = r.version === 3
    const fit = parts.querySelector('[name=fit]')
    if(fit){
      const row=fit.closest('label')
      if(isModern){
        // A recipe saves one Fit value for worn and carried items.
        const worn = r.hat !== 'None' || r.detail === 'Flower'
        const held = !['None','Gloves'].includes(r.prop)
        const carry = held && (!worn || inspectedPart === 'prop')
        const after=parts.querySelector(carry?'[data-part=prop]':'[data-part=hat]').parentElement
        if(after.nextElementSibling!==row)after.after(row)
        row.hidden = !worn && !held
        row.querySelector('span').textContent = worn && held ? 'Fit both' : 'Fit'
        row.querySelector('.fit-range').textContent = carry ? 'Closer · Further' : 'Lower · Higher'
        parts.querySelector('[data-carry] span').textContent = r.prop
      }
    }
    const panel = isModern && inspectedPart ? inspectedPart : tab
    view.focus(root.dataset.step==='editor'?panel:'')
    if (refreshTiles) view.tiles(all('.tiles canvas'))
    availability()
  }
  function edit(value, gesture) {
    if (busy || same(r, value)) return
    if(!valid(value)){
      status('That combination doesn’t fit. Your previous choices are still here.')
      return
    }
    stop()
    const changed=Object.keys(value).filter(k=>value[k]!==r[k])
    prior=[...new Set([...changed,...prior])].slice(0,8)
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
    return true
  }
  function replaceLook(value, message) {
    persist.checked = false
    if (!edit(value)) {
      availability()
      return
    }
    parts.scrollTop = 0
    const feedback = $('.feedback')
    if (!feedback.hidden) return
    status(message)
    const undo = document.createElement('button')
    undo.textContent = 'Undo'
    undo.onclick = () => {
      history(prev, next)
      $('[data-redo]').focus({ preventScroll: true })
    }
    feedback.append(undo)
    historyNotice = true
  }
  function remember(tiles = true) {
    revision++
    edited = true
    status(saveDraft(r) ? '' : 'Your draft stays on this page while storage is off.')
    paint(tiles)
  }
  function revealSelection(key) {
    if (key === 'fit') {
      parts.querySelector('[name=fit]')?.closest('label').scrollIntoView({ block: 'nearest', behavior: 'instant' })
      return
    }
    const selected = parts.querySelector('.tiles [data-part="' + key + '"][aria-pressed=true]')
    const fit = selected?.parentElement.nextElementSibling
    if (fit?.matches('.scale:not([hidden])') && fit.querySelector('[name=fit]'))
      fit.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    selected?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    if(![...traits,'subtype','quirk'].includes(key))return
    const control=parts.querySelector('[name="'+key+'"]')
    const options=control?.closest('details')
    if(options)options.open=true
    control?.scrollIntoView({block:'nearest',behavior:'instant'})
  }
  function history(from, to) {
    if (!from.length || busy) return
    stop()
    to.push(r)
    r = from.pop()
    parts.scrollTop = 0
    const before=to.at(-1)
    const changes=Object.keys(r).filter(k=>r[k]!==before[k])
    if(changes.length===1 && tab==='accessories' && ['hat','prop'].includes(changes[0]))
      inspectedPart=changes[0]
    prior=changes.slice(0,8)
    group = null
    remember()
    if (!$('.feedback').hidden) return
    const action=from===prev?'Undid · ':'Redid · '
    if(r.version!==before.version)status(action+'Restored '+r.name)
    else if(changes.length>1)showChanges(before,changes,action)
    else if(changes.length) {
      status(action+changeLine(before, changes[0]))
      revealSelection(changes[0])
    }
    historyNotice = true
  }
  function replay(event){
    if (historyNotice) status()
    const description=view.encounter(event)
    const caption=$('[data-reaction]')
    for(const b of all('[data-replay]'))b.setAttribute('aria-pressed',String(event===b.dataset.replay))
    if (!caption) return status(description)
    caption.textContent = description
    const group=caption.closest('.scenarios')
    const visible=group && group.offsetHeight<=parts.clientHeight ? group : caption
    visible.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }
  function showTab(key, focus = false, inspect = '') {
    if (historyNotice && key !== tab) status()
    inspectedPart=inspect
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
    populated=''
    parts.setAttribute('aria-labelledby', 'tab-' + key)
    parts.scrollTop = 0
    view.shape(['body', 'head'].includes(key))
    paint(true)
    const section = parts.querySelector('.tiles')
    if (section && section === parts.firstElementChild)
      revealSelection(section.querySelector('[data-part]').dataset.part)
  }
  function step(name, inspect = '') {
    if (busy) return
    stop()
    root.dataset.step = name
    if (name === 'editor') showTab(tab, true, inspect)
    else {
      view.stop()
      view.focus('')
      view.shape(false)
      view.tiles([])
      if (name === 'ai') {
        prompt.placeholder = editing() ? 'What would you like to change?' : 'Describe your little guy…'
        prompt.focus({ preventScroll: true })
        prompt.select()
      }
      else $('[data-create=manual]').focus({ preventScroll: true })
    }
    availability()
  }
  const editing=()=>edited || hasSavedDraft() || !!ownerId
  function availability() {
    if (closed) return
    const own = owner()
    if (hill.ready && !initialized) {
      initialized = true
      ownerId = own?.id
      persist.checked = !!own && !mine()?.private && !edited && (!hasSavedDraft() || same(own.recipe, r))
      if (persist.checked && !same(r, own.recipe) && !hasSavedDraft()) {
        stop()
        revision++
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
        : shared ? 'Will share for ' + lifetime(hill.ttl) : 'Only you · This tab'
    $('[data-restore]').hidden = !own || same(own.recipe, r)
    $('[data-remove]').hidden = !mine()
    $('[data-remove]').disabled = busy || (!!own && !mine()?.private && (!hill.online || hill.paused))
    $('[data-remove]').textContent = mine()?.private && own ? 'Remove private' : 'Remove'
    const undo = $('[data-undo]'), redo = $('[data-redo]')
    const focus = document.activeElement
    undo.disabled = busy || !prev.length
    redo.disabled = busy || !next.length
    if (focus === undo && undo.disabled && !redo.disabled) redo.focus({ preventScroll: true })
    if (focus === redo && redo.disabled && !undo.disabled) undo.focus({ preventScroll: true })
    for (const el of all(
      '[data-back],[data-cancel],[data-shuffle],[data-reset],[data-restore],[data-edit-ai],[name=name]',
    ))
      el.disabled = busy
    persist.disabled = busy || !hill.ready
    $('[data-save]').disabled = busy || !hill.ready || full() || (shared && blocked)
    $('[data-save]').textContent = busy ? 'Saving…' : shared ? (own ? 'Update' : 'Share') : 'Save'
    $('#persist-tip').textContent = own
      ? 'Your public character has ' +
        remaining(own.expires) +
        '. Turn off to try changes privately. The shared version stays as it is.'
      : 'Save keeps your character on your hill in this tab. Turn on Public and choose Share to show them to everyone for ' +
        lifetime(hill.ttl) + '.'
    const noModels = !online()
    $('[data-demo]').hidden = !hill.ready || !noModels
    const local=localTurn(prompt.value,{draft:r})
    const immediate=local.history || local.notice || local.operations?.[0]?.op==='ask'
    if (request && document.activeElement === $('[data-ai]')) $('[data-manual]').focus({ preventScroll: true })
    $('[data-ai]').disabled = !!request || !prompt.value.trim() || (!immediate && (noModels || full()))
    $('[data-ai]').innerHTML = request ? 'Working…' : (retry?'Retry ':'Generate ') + icon('send')
    for(const b of all('[data-answer]'))b.hidden=!clarifying
    $('[data-message]').toggleAttribute('data-error', retry)
    $('[data-message]').textContent =
      notice ||
      (!hill.ready
        ? ''
        : full()
          ? unavailable
          : noModels
            ? 'AI is offline.'
            : '')
    $('[data-manual]').textContent = request ? 'Stop' : 'Build by hand'
    $('.composer').classList.toggle('working',!!request)
  }
  function stop() {
    request?.abort()
    request = null
    retry = clarifying = false
    notice = ''
  }
  function showTurn(result,query) {
    if (result.questions.length) {
      notice=result.questions[0]
      clarifying=true
      prompt.select()
      return
    }
    const changes=result.changes
    const before=r
    if (changes.length) {
      persist.checked=false
      edit(result.recipe)
      selection=changes.at(-1)
      tab=editorTab(changes[0])
    }
    lastAccepted=query
    if(result.event)tab='personality'
    step('editor', changes.find(key=>['hat','tail','prop'].includes(key)&&editorTab(key)===tab))
    if(result.view){
      const angle={front:0,side:Math.PI/2,quarter:Math.PI/4,back:Math.PI}[result.view]
      view.turn(angle-view.settings().angle)
    }
    if(result.alternatives.length)status(result.alternatives.join(' '))
    else if(changes.length>1)showChanges(before, changes)
    else if(changes.length){
      const key=changes[0]
      status(changeLine(before,key))
      revealSelection(key)
    }
    else if(!result.view&&!result.event)status('Already wearing that look.')
    if(result.event)replay(result.event)
  }
  async function generate(answer) {
    if (request || busy || closed || (answer && !clarifying) || (!answer && $('[data-ai]').disabled)) return
    const query=answer||prompt.value.trim()
    const fresh=/\b(?:start (?:over|fresh)|from scratch|new (?:villager|character|draft))\b/i.test(query)
    const mode=editing()&&!fresh?'edit':'create'
    const context=draftContext(r,revision,mode,selection,prior)
    const local=localTurn(query,context)
    if(local.history){
      const undo=local.history==='undo'
      const from=undo?prev:next
      if(from.length){
        history(from,undo?next:prev)
        lastAccepted=query
        step('editor')
        if(prior.length===1)revealSelection(prior[0])
      }else{
        notice='Nothing to '+local.history+'.'
        availability()
      }
      return
    }
    if(local.notice){
      notice=local.notice
      availability()
      return
    }
    const immediate=answer || local.operations[0]?.op==='ask'
    if (!immediate && (!online() || full())) return
    const ac = (request = new AbortController())
    clarifying=retry=false
    notice = ''
    rememberSettings()
    availability()
    try {
      const result=immediate?applyTurn(context,query,local,revision):await describe(
        { prompt: query, context }, ac.signal)
      if (closed || ac !== request || context.revision!==revision) return
      request=null
      showTurn(result,prompt.value.trim())
    } catch (error) {
      if (!closed && ac === request) {
        notice = error.message
        retry = true
        if (document.activeElement === document.body || document.activeElement === root.closest('dialog') ||
            document.activeElement === $('[data-manual]'))
          prompt.focus({ preventScroll: true })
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
  for (const b of all('[data-category]')) b.onclick = () => {
    const at = tabs.indexOf(tab) + Number(b.dataset.category)
    showTab(tabs[(at + tabs.length) % tabs.length],true)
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
    if(e.target.closest('[data-carry]')){
      if (historyNotice) status()
      inspectedPart=selection='prop'
      paint()
      const item=parts.querySelector('[data-part=prop][aria-pressed=true]')
      item.focus({preventScroll:true})
      parts.querySelector('.carry-heading').scrollIntoView({block:'start',behavior:'instant'})
      revealSelection('prop')
      return
    }
    const b = e.target.closest('[data-part]')
    const template=e.target.closest('[data-template]')
    if(template){
      const look=residents[template.dataset.template]
      replaceLook({...look}, 'Started from ' + look.name + '.')
      return
    }
    if (b) {
      const {part,pick}=b.dataset
      selection=part
      inspectedPart=['tail','hat','prop'].includes(part)?part:''
      if(r.version===3 && pick===r[part])paint()
      if(part==='head'&&r.version===3){
        const value=changeSpecies(r,pick)
        const changes=Object.keys(value).filter(k=>k!=='head'&&value[k]!==r[k])
        edit(value)
        if(changes.length)status('Adjusted '+changes.map(k=>label(k).toLowerCase()).join(', ')+' to fit. Undo restores the previous look.')
      }else edit({ ...r, [part]:pick })
      if (b.isConnected) revealSelection(part)
    }
    if(e.target.closest('[data-modern]')){
      replaceLook({...newDraft(),name:r.name}, 'Started a new villager.')
      return
    }
    if (e.target.closest('[data-village]')) {
      replaceLook({ ...villageLook }, 'Replaced ' + r.name + ' with Classic Niko.')
      view.gesture('wave')
    }
    const move = e.target.closest('[data-gesture]')
    if (move) view.gesture(move.dataset.gesture, { control: move })
    const demo=e.target.closest('[data-replay]')
    if(demo)replay(demo.dataset.replay||'butterfly')
  }
  parts.oninput = (e) => {
    const el = e.target
    if (el.type === 'range') {
      selection=el.name
      if(el.name!=='fit')inspectedPart=''
      edit({ ...r, [el.name]: +el.value }, el)
    }
  }
  parts.onchange = (e) => {
    group = null
    if (e.target.matches('[data-temperament]')) {
      selection='personality'
      edit({ ...r, ...(r.version===3?disposition:personality)(e.target.value) })
      if(r.version===3)replay('neighbor')
      else if (view.canPreview(r)) view.gesture(pastime(r))
    } else if (['quirk','hobby','subtype'].includes(e.target.name)){
      selection=e.target.name
      edit({ ...r, [e.target.name]: e.target.value })
      if(e.target.name==='hobby')replay({Play:'ball',Music:'music',Nature:'butterfly',Education:'butterfly',Fashion:'quiet',Fitness:'quiet'}[r.hobby])
    }
    else view.tiles(all('.tiles canvas'))
  }
  $('[name=name]').onchange = (e) => edit({ ...r, name: e.target.value })
  $('[data-undo]').onclick = () => history(prev, next)
  $('[data-redo]').onclick = () => history(next, prev)
  $('[data-reset]').onclick = () => {
    replaceLook(r.version===3 ? newDraft() : starter(0), 'Reset to the starting look.')
  }
  $('[data-shuffle]').onclick = () => {
    if(r.version===3) {
      let value=changeSpecies(newDraft(),pick(looks.head))
      for(const k of Object.keys(looks)){
        if(['head','version','personality','quirk'].includes(k))continue
        const choices=looks[k].filter(v=>fits(value.head,k,v))
        if(choices.length)value[k]=pick(choices)
      }
      replaceLook({...value,...disposition(pick(looks.personality))}, 'Shuffled the whole look.')
      return
    }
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
    replaceLook(value, 'Shuffled the whole look.')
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
    const event=$('[data-replay][aria-pressed=true]')?.dataset.replay
    if(event)replay(event)
  }
  for (const b of all('[data-start-with]')) b.onclick = () => {
    persist.checked = false
    tab = 'body'
    inspectedPart = selection = ''
    view.turn(-view.settings().angle)
    if (small) $('[data-size]').click()
    const firstChoice = !edited && !resume && !hasSavedDraft()
    edit({...residents[b.dataset.startWith]})
    if (firstChoice) prev.length = 0
    step('editor')
  }
  $('[data-create=manual]').onclick = () => step('editor')
  $('[data-create=ai]').onclick = () => step('ai')
  $('[data-edit-ai]').onclick = () => {
    if(prompt.value.trim()===lastAccepted)prompt.value=''
    step('ai')
  }
  for(const b of all('[data-answer]'))b.onclick=()=>generate(b.dataset.answer)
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
  const help = $('[data-help]')
  const placeTip = new ResizeObserver(() => {
    const tip = $('#persist-tip')
    if (tip.offsetWidth) tip.style.setProperty('--arrow', help.offsetLeft + help.offsetWidth / 2 - tip.offsetLeft + 'px')
  })
  placeTip.observe($('#persist-tip'))
  placeTip.observe($('.release'))
  help.onmousedown = e => {
    if (document.activeElement === help) e.preventDefault()
  }
  help.onclick = () => {
    help.focus({preventScroll:true})
    $('.help').classList.remove('dismissed')
    $('.help').classList.toggle('open')
    if (!$('.help').classList.contains('open')) $('.help').classList.add('dismissed')
  }
  help.onblur = () => $('.help').classList.remove('open','dismissed')
  root.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.help')) $('.help').classList.remove('open')
  })
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#persist-tip').getClientRects().length) {
      e.preventDefault()
      e.stopPropagation()
      $('.help').classList.remove('open')
      $('.help').classList.add('dismissed')
      return
    }
    if (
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
  $('[data-ai]').onclick = () => generate()
  $('[data-manual]').onclick = () => {
    if (request) {
      stop()
      notice='Stopped. Nothing changed.'
      status()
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
  if (resume) step('editor')
  else paint()
  return () => {
    closed = true
    rememberSettings()
    stop()
    viewport?.removeEventListener('resize', fit)
    viewport?.removeEventListener('scroll', fit)
    events.removeEventListener('change', availability)
    window.removeEventListener('online', refresh)
    if (!document.querySelector('#top .neighbors')) end()
    placeTip.disconnect()
    view.dispose()
  }
}
