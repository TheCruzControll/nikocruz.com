import './studio.css'
import { catalog, options, colors, ranges, defaults, traits, starter, demo } from './kit.mjs'
import {
  draft,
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
} from './client.mjs'
import { viewer } from './viewer.mjs'

const pick = (items) => items[Math.floor(Math.random() * items.length)]
const label = (key) =>
  ({
    cheeks: 'Cheek width',
    headSize: 'Head size',
    stature: 'Body length',
    eyes: 'Eye spacing',
    hat: 'Headwear',
    fit: 'Accessory fit',
    prop: 'Carry',
    tilt: 'Head tilt',
    detail: 'Face detail',
    shoes: 'Footwear',
    quirk: 'Little habit',
    hair: 'Hair color',
  })[key] || key.charAt(0).toUpperCase() + key.slice(1)
const select = (key, list = options[key], title = label(key)) =>
  `<label>${title}<select name="${key}">${list.map((s) => `<option>${s}</option>`).join('')}</select></label>`
const slider = (k) =>
  `<label class="scale">${label(k)}<input name="${k}" min="${ranges[k][0]}" max="${ranges[k][1]}" type="range"><output data-output="${k}"></output></label>`
const tray = (key, i) =>
  `<div class="tray ${key}"><h3>${label(key)} <span data-label="${key}"></span></h3><div>${catalog.map((row) => `<button data-part="${key}" data-pick="${row[0]}" title="${row[i]}" aria-label="${label(key)} · ${row[i]}"><img alt="" src="/cast/${row[0].replaceAll(' ', '')}.webp"></button>`).join('')}</div></div>`
const icon = (d) =>
  `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><path d="${d}"/></svg>`
const reset = icon('M4 4v6h6 M4 10a8.3 8.3 0 1 1 .7 6')
const undo = icon('M9 4 3 10l6 6 M3 10h11q7 0 7 6v4')
const shuffle = icon('M3 6h3c4 0 8 12 12 12h3M18 15l3 3-3 3M3 18h3q2 0 4-3M14 9q2-3 4-3h3M18 3l3 3-3 3')
const tabs = ['Look', 'Shape', 'Personality', 'AI prompt']
const example = 'A sleepy DJ in a denim jacket who sits down to watch butterflies.'
const layout = `<div class="studio">
  <div class="sculpt">
    <div class="surface">
      <div class="segments"><button data-finish="color" aria-pressed="true">Color</button><button data-finish="clay" aria-pressed="false">Clay</button></div>
      <button data-size aria-pressed="false">${icon('M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5')}<span>Hill size</span></button>
    </div>
    <div class="turntable">
      <canvas tabindex="0" aria-label="3D character. Drag or use the arrow keys to turn."></canvas>
      <img hidden class="portrait" alt="Starter portrait"><p class="load-note">Setting up the studio…</p>
      <img hidden class="visitor" src="/visitor.svg" alt="">
    </div>
    <div class="rotate">
      <button aria-label="Turn left" data-turn="-1">${icon('M15 5 8 12l7 7')}</button>
      <span>Drag to turn</span>
      <button aria-label="Turn right" data-turn="1">${icon('m9 5 7 7-7 7')}</button>
    </div>
  </div>
  <div class="workbench">
    <div class="actions">
      <h2>Meet <span data-name></span></h2>
      <button data-undo aria-label="Undo" title="Undo">${undo}</button>
      <button data-redo aria-label="Redo" title="Redo">${undo}</button>
      <button data-reset aria-label="Reset to the first starter" title="Reset">${reset}</button>
      <button data-shuffle>${shuffle}Shuffle</button>
    </div>
    <div class="panels">
      <div class="tabstrip">${tabs.map((t, i) => `<button data-tab="${i}" aria-pressed="${!i}">${t}</button>`).join('')}</div>
      <div class="parts">
        <section data-panel="0">
          <div class="pair">${select('starter', ['Plain', ...catalog.map((row) => row[1]), 'Custom'], 'Start with')}${select('name')}</div>
          ${tray('head', 1)}${tray('outfit', 2)}
          <div class="dye"><h3>Color</h3>${Object.entries(colors)
            .map(
              ([value, ink]) =>
                `<button data-part="color" data-pick="${value}" aria-label="${value}" title="${value}" style="--swatch:${ink || 'conic-gradient(#fc7243,#ffd66a,#84b05b,#82a3c7,#fc7243)'}"></button>`,
            )
            .join('')}</div>
          <div class="pair">${select('body')}${select('pose')}</div>
          <details><summary>Accessories &amp; footwear</summary><div class="pair">${select('hat')}${select('prop')}${select('shoes')}${select('detail')}</div>${slider('fit')}<p>Seated outfits wear your shoes when they stand up.</p></details>
        </section>
        <section data-panel="1" hidden>
          <h3>Shape the silhouette</h3>
          <p>Drag the head up or out. Pull the body taller, or use the sliders below.</p>
          ${['headSize', 'cheeks', 'stature', 'tilt'].map(slider).join('')}
          <div class="pair">${select('expression')}${select('hair')}</div>
          ${['eyes', 'glance'].map(slider).join('')}
        </section>
        <section data-panel="2" hidden>
          <div class="pair">${select('quirk')}${select('event', ['Butterfly', 'Swallow'], 'Encounter')}</div>
          <div class="replay"><button data-replay>${reset} Replay</button><span role="status" data-reaction></span></div>
          ${traits.map(slider).join('')}
          <p>Try the same encounter again after changing a trait. On the hill, energy and recent events matter too.</p>
        </section>
        <section data-panel="3" hidden>
          <label>Describe your little guy<textarea rows="4" maxlength="220" placeholder="${example}" autocomplete="off"></textarea></label>
          <div class="pair">${select('provider', ['OpenAI', 'Anthropic'], 'Send to')}<button class="go" data-ai>Make a draft</button></div>
          <p data-ai-note></p><p data-suggestion role="status"></p>
          <p>Only the prompt goes to your chosen provider. Leave personal details out. I keep the resulting outfit and traits on this device. Sharing is a separate step.</p>
          <h3>Try a local example</h3>
          <button class="example" data-demo>“${example}”</button>
        </section>
      </div>
    </div>
    <section class="hand" hidden>
      <button data-back>← Back to editing</button>
      <h3></h3><p></p><p class="privacy"></p>
    </section>
    <div class="release">
      <p class="hill-info" role="status"></p>
      <p class="feedback" role="alert" hidden></p>
      <div class="release-row">
        <button data-private><b>Add to the hill</b><small>Private tryout</small></button>
        <button data-share class="go">Leave a little guy behind</button>
        <button data-confirm class="go" hidden>Let loose</button>
      </div>
      <div class="admin"><button data-remove hidden>Remove mine</button><button data-retry hidden>Check again</button><button data-restore hidden>Load shared look</button></div>
    </div>
  </div>
</div>`
const same = (a, b) => Object.keys(defaults).every((k) => a[k] === b[k])
export function mount(host, { home }) {
  host.innerHTML = layout
  const $ = (s) => host.querySelector(s)
  const all = (s) => host.querySelectorAll(s)
  const mine = () => guestList().find((g) => g.mine)
  let r = draft(),
    snapshot = null,
    tab = 0,
    promptRequest,
    busy = false,
    closed = false,
    decision = '',
    small = false,
    confirmedOwner
  const prev = [],
    next = []
  const status = (text = '') => {
    $('.feedback').textContent = text
    $('.feedback').hidden = !text
  }
  const full = () => hill.guests.length >= hill.cap && !owner()
  const locked = () => !hill.ready || full() || busy
  const readyAI = () =>
    hill.online && !hill.paused && hill.providers.includes($('[name=provider]').value.toLowerCase())
  const noShare = () => locked() || !hill.online || hill.paused
  const view = viewer($('.sculpt'), (patch, gesture) => edit({ ...r, ...patch }, gesture))
  function paint() {
    $('[data-name]').textContent = r.name
    for (const el of all('select,input')) {
      if (el.name in r) el.value = r[el.name]
      if (el.type === 'range') $('[data-output="' + el.name + '"]').textContent = el.value
    }
    for (const el of all('[data-part]')) {
      const { part, pick } = el.dataset
      el.setAttribute('aria-pressed', String(r[part] === pick))
      if (r[part] === pick && part !== 'color') $('[data-label="' + part + '"]').textContent = el.title
    }
    const starterAt = catalog.findIndex((_, i) => same(r, starter(i)))
    $('[name=starter]').selectedIndex =
      starterAt >= 0 ? starterAt + 1 : same(r, plain()) ? 0 : catalog.length + 1
    view.update(r)
    availability()
  }
  function plain() {
    return { ...defaults, hat: 'None', prop: 'None', color: 'Cloud', name: 'Lou' }
  }
  function cancel() {
    if (promptRequest && !closed) $('[data-suggestion]').textContent = ''
    promptRequest?.abort()
    promptRequest = null
    if (!closed) $('[data-ai]').textContent = 'Make a draft'
  }
  function edit(value, group) {
    if (locked() || same(value, r)) return
    cancel()
    if (!group || group !== snapshot) {
      prev.push(r)
      if (prev.length > 48) prev.shift()
      next.length = 0
    }
    snapshot = group
    r = value
    remember()
  }
  function remember() {
    status(saveDraft(r) ? '' : 'Storage is unavailable. Your draft stays on this page.')
    $('[data-suggestion]').textContent = ''
    paint()
  }
  function undo(from, to) {
    if (locked() || !from.length) return
    cancel()
    to.push(r)
    r = from.pop()
    snapshot = null
    remember()
  }
  function show(i) {
    tab = i
    for (const el of all('[data-tab]')) el.setAttribute('aria-pressed', String(+el.dataset.tab === i))
    for (const el of all('[data-panel]')) el.hidden = +el.dataset.panel !== i
    $('.parts').scrollTop = 0
    $('.rotate span').textContent = i === 1 && !small ? 'Drag to shape' : 'Drag to turn'
    view.shape(i === 1)
    view.stop()
  }
  function availability() {
    if (closed) return
    const own = owner(),
      guest = mine(),
      blocked = locked()
    if (decision && !busy && confirmedOwner !== own?.id) {
      decisionPage('')
      status('Your place on the hill changed. Check it before confirming again.')
      return
    }
    const remainingTime = own ? remaining(own.expires) : ''
    const date = hill.next
      ? new Date(hill.next).toLocaleString(undefined, {
          weekday: 'short',
          hour: 'numeric',
          minute: '2-digit',
        })
      : ''
    const message = !hill.ready
      ? 'Checking for room…'
      : full()
        ? 'The hill is full. Next spot opens ' + date + '. Your draft is safe.'
        : !hill.online
          ? 'Sharing is offline. Your private draft stays here.'
          : hill.paused
            ? 'Sharing is paused. You can still edit your draft.'
            : decision === 'share'
              ? own
                ? 'Public update · ' + remainingTime
                : 'Visible to everyone after release'
              : guest?.private && own
                ? 'Private tryout · Shared guest has ' + remainingTime
                : own
                  ? 'Shared · ' + remainingTime
                  : guest
                    ? 'Private to this visit'
                    : hill.cap - hill.guests.length === 1
                      ? 'One shared spot left'
                      : hill.cap - hill.guests.length + ' shared spots open'
    $('.hill-info').textContent = message
    $('[data-remove]').hidden = !guest || !!decision
    $('[data-remove]').disabled = busy || (!!own && (!hill.online || hill.paused))
    $('[data-restore]').hidden = !own || same(own.recipe, r) || !!decision
    $('[data-restore]').disabled = busy
    $('[data-retry]').hidden = busy || !!decision || (!full() && hill.online && !hill.paused)
    $('[data-private]').disabled = blocked
    $('[data-share]').disabled = noShare()
    $('[data-share]').textContent = own ? 'Update shared guest' : 'Leave a little guy behind'
    $('[data-confirm]').disabled = decision === 'remove' ? busy : noShare()
    for (const el of all('input,select,[data-part],[data-reset],[data-shuffle],[data-demo]'))
      el.disabled = blocked
    $('[data-undo]').disabled = blocked || !prev.length
    $('[data-redo]').disabled = blocked || !next.length
    $('[data-back]').disabled = busy
    $('textarea').disabled = blocked
    $('[data-ai]').disabled = !promptRequest && (blocked || !readyAI() || !$('textarea').value.trim())
    $('[data-ai-note]').textContent = readyAI()
      ? 'Choose from the studio parts. Up to 3 requests per network daily, subject to the shared limit.'
      : 'This provider is unavailable. Try the local example or build by hand.'
    if (full()) cancel()
  }
  function decisionPage(which) {
    confirmedOwner = owner()?.id
    decision = which
    cancel()
    status()
    $('.hand').hidden = !which
    $('.actions').hidden = $('.panels').hidden = !!which
    $('[data-private]').hidden = $('[data-share]').hidden = !!which
    $('[data-confirm]').hidden = !which
    if (which) {
      const own = owner(),
        hrs = Math.round(hill.ttl / 3600000)
      const removing = which === 'remove'
      $('.hand h3').textContent = removing
        ? 'Take your little guy home?'
        : own
          ? 'Update your guest?'
          : 'Leave a little guy behind'
      $('.hand p').textContent = removing
        ? 'This removes your character from the hill, including any private tryout. Your draft will stay here.'
        : own
          ? 'Everyone will see the changes to ' + r.name + '. Your departure time stays the same.'
          : 'Anyone visiting this site will be able to meet ' +
            r.name +
            ' on the hill for ' +
            hrs +
            (hrs === 1 ? ' hour.' : ' hours.')
      $('.privacy').textContent = removing
        ? ''
        : 'You can edit or remove your guest in this browser. Clearing site data will also clear your access. Only the selected name, look and personality are shared.'
      $('[data-confirm]').textContent = removing ? 'Remove from hill' : own ? 'Save changes' : 'Let loose'
      $('[data-back]').focus({ preventScroll: true })
    } else $('[data-share]').focus({ preventScroll: true })
    availability()
  }
  for (const b of all('[data-tab]')) b.onclick = () => show(+b.dataset.tab)
  for (const b of all('[data-part]')) b.onclick = () => edit({ ...r, [b.dataset.part]: b.dataset.pick })
  for (const el of all('select,input')) {
    if (el.name === 'event') {
      el.onchange = () => {
        $('[data-reaction]').textContent = ''
      }
      continue
    }
    if (el.name === 'provider') {
      el.onchange = () => {
        cancel()
        availability()
      }
      continue
    }
    if (el.name === 'starter') {
      el.lastElementChild.disabled = true
      el.onchange = () => edit(el.selectedIndex ? starter(el.selectedIndex - 1) : plain())
    } else if (el.type === 'range') {
      el.oninput = () => edit({ ...r, [el.name]: +el.value }, el)
      el.onchange = () => {
        snapshot = null
      }
    } else el.onchange = () => edit({ ...r, [el.name]: el.value })
  }
  for (const b of all('[data-turn]')) b.onclick = () => view.turn((+b.dataset.turn * Math.PI) / 4)
  for (const b of all('[data-finish]'))
    b.onclick = () => {
      view.finish(b.dataset.finish === 'clay')
      for (const item of all('[data-finish]')) item.setAttribute('aria-pressed', String(item === b))
    }
  $('[data-size]').onclick = (e) => {
    small = !small
    e.currentTarget.setAttribute('aria-pressed', String(small))
    $('[data-size] span').textContent = small ? 'Studio size' : 'Hill size'
    view.size(small)
    $('.rotate span').textContent = tab === 1 && !small ? 'Drag to shape' : 'Drag to turn'
  }
  $('[data-undo]').onclick = () => undo(prev, next)
  $('[data-redo]').onclick = () => undo(next, prev)
  $('[data-reset]').onclick = () => edit(starter(0))
  $('[data-shuffle]').onclick = () => {
    const shuffled = starter(Math.floor(Math.random() * catalog.length))
    for (const k of ['name', 'head', 'outfit', 'pose', 'body', 'color', 'quirk'])
      shuffled[k] = pick(options[k])
    for (const k of traits) shuffled[k] = Math.round(Math.random() * 100)
    if (shuffled.head === r.head)
      shuffled.head = options.head[(options.head.indexOf(r.head) + 1) % catalog.length]
    edit(shuffled)
  }
  $('[data-replay]').onclick = () => {
    const txt = view.encounter($('[name=event]').value === 'Butterfly' ? 'butterfly' : 'bird')
    $('[data-reaction]').textContent = txt
  }
  $('[data-demo]').onclick = () => {
    edit({ ...demo })
    $('[data-suggestion]').textContent = 'Local example applied. No request sent.'
  }
  $('textarea').oninput = () => {
    cancel()
    availability()
  }
  $('[data-ai]').onclick = async () => {
    if (promptRequest) {
      cancel()
      availability()
      return
    }
    const ac = (promptRequest = new AbortController())
    $('[data-ai]').textContent = 'Cancel'
    status()
    $('[data-suggestion]').textContent = 'Choosing parts…'
    try {
      const result = await describe(
        $('[name=provider]').value.toLowerCase(),
        $('textarea').value,
        ac.signal,
      )
      if (promptRequest !== ac || closed || locked()) return
      edit({ ...r, ...result })
      const title = (name, i) => catalog.find((c) => c[0] === name)[i]
      $('[data-suggestion]').textContent =
        'Closest match from the collection — ' +
        title(r.head, 1) +
        ' face, ' +
        title(r.outfit, 2) +
        ', ' +
        r.expression.toLowerCase() +
        ' expression. Unlisted details use the closest available parts. You can adjust these in Look and Shape.'
    } catch (e) {
      if (promptRequest === ac && !closed) {
        status(e.message)
        $('[data-suggestion]').textContent = ''
      }
    } finally {
      if (promptRequest === ac && !closed) {
        cancel()
        availability()
      }
    }
  }
  $('[data-retry]').onclick = () => refresh()
  $('[data-restore]').onclick = () => {
    if (owner()) edit(owner().recipe)
  }
  $('[data-private]').onclick = () => {
    try {
      tryPrivate(r)
      home()
    } catch (e) {
      status(e.message)
    }
  }
  $('[data-share]').onclick = () => decisionPage('share')
  $('[data-remove]').onclick = () => decisionPage('remove')
  $('[data-back]').onclick = () => decisionPage('')
  $('[data-confirm]').onclick = async () => {
    if (busy) return
    busy = true
    availability()
    status()
    try {
      if (decision === 'remove') {
        await removeMine()
        if (!closed) {
          decisionPage('')
          status('Removed from the hill. Your draft is here.')
        }
      } else {
        await publish(r)
        if (!closed) home()
      }
    } catch (e) {
      if (!closed) {
        decisionPage('')
        status(e.message)
      }
    } finally {
      busy = false
      availability()
    }
  }
  paint()
  try {
    const settings = JSON.parse(sessionStorage.getItem('studio-view') || '{}')
    if (settings.clay) $('[data-finish=clay]').click()
    if (settings.small) $('[data-size]').click()
    if (settings.provider === 'Anthropic') $('[name=provider]').value = settings.provider
    if (Number.isFinite(settings.angle)) view.turn(settings.angle)
    if (settings.event === 'Swallow') $('[name=event]').value = settings.event
  } catch {}
  events.addEventListener('change', availability)
  const stop = start()
  refresh()
  return () => {
    try {
      const settings = {
        ...view.settings(),
        small,
        provider: $('[name=provider]').value,
        event: $('[name=event]').value,
      }
      sessionStorage.setItem('studio-view', JSON.stringify(settings))
    } catch {}
    closed = true
    events.removeEventListener('change', availability)
    if (!document.querySelector('#top .neighbors')) stop()
    cancel()
    view.dispose()
  }
}
