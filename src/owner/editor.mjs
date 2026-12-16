import { request, signIn } from './api.mjs'
import { workspace } from './workspace.mjs'
import { $, icon, button, notify, ask, showError } from './ui.mjs'
import { cast, hill } from './inspect.mjs'
import { pages, versions, operations } from './panels.mjs'
import { roster } from '../guys/roster.mjs'

const ticket = new URLSearchParams(location.hash.slice(1)).get('setup')
if (location.hash) history.replaceState(null, '', '/edit')
const entry = $('#entry'),
  desk = $('#desk'),
  frame = $('#artboard'),
  panel = $('#panel'),
  route = $('#route')
const key = $('#passkey')
const compact = matchMedia('(max-width:760px)')
async function boot() {
  try {
    const remote = await request('state')
    entry.hidden = true
    desk.hidden = false
    start(remote)
  } catch (e) {
    if (e.status !== 401) {
      $('#hint').textContent = 'The studio is unavailable. Reload to try again.'
      key.hidden = false
      key.textContent = 'Try again'
      key.onclick = () => location.reload()
      return
    }
    const setup = !!ticket || e.local
    $('#hint').textContent = setup
      ? 'Create a passkey to open your portfolio editor.'
      : 'Use your passkey to edit nikocruz.com.'
    key.hidden = false
    key.textContent = setup ? 'Create a passkey' : 'Sign in with a passkey'
    key.onclick = async () => {
      key.disabled = true
      try {
        await signIn(setup, ticket)
        await boot()
      } catch (err) {
        $('#hint').textContent =
          err.status === 403 && setup
            ? 'This setup link has expired or was used. Sign in with your passkey.'
            : err.status === 429
              ? 'Wait a minute and try again.'
              : 'Sign-in didn’t finish. Try your passkey again.'
        if (setup && err.status === 403) {
          key.textContent = 'Sign in'
          key.onclick = () => location.reload()
        }
      } finally {
        key.disabled = false
      }
    }
  }
}
function start(remote) {
  const requested = new URLSearchParams(location.search).get('page')
  // Only the editor's own page choices can become iframe destinations.
  if ([...route.options].some((option) => option.value === requested)) route.value = requested
  const s = {
    remote,
    device: compact.matches ? 'phone' : 'desktop',
    editing: true,
    api: null,
    tab: route.value === '/' ? 'Cast' : 'Pages',
    actor: 'Fashion',
    part: 'Place',
    land: 'Light',
    wardrobe: 'Tops',
    content: 'Copy',
    flowerKind: 'Red',
  }
  const tools = ['Cast', 'Hill', 'Pages', 'History', 'Settings']
  const status = $('#saved')
  function note(text, { undo, redo }) {
    status.textContent = text
    status.classList.toggle('warn', !['Saved', 'Saving…'].includes(text))
    status.tabIndex = status.classList.contains('warn') ? 0 : -1
    $('#undo').disabled = !undo || !s.editing
    $('#redo').disabled = !redo || !s.editing
  }
  async function conflict() {
    try {
      const latest = await request('state')
      const keep = await ask(
        'A newer draft exists',
        'Keep your edits to replace that draft, or load the latest version. Undo can recover either one.',
        'Keep mine',
        undefined,
        'Load latest',
      )
      s.remote = latest
      book.resolve(latest, keep)
    } catch (e) {
      showError(e)
    }
  }
  const book = workspace(
    remote,
    (doc, rebuild) => {
      if (s.api && JSON.stringify(roster(doc)) !== JSON.stringify(roster(s.api.view.doc))) {
        navigate()
        return
      }
      s.api?.apply(structuredClone(doc), s.editing)
      if (rebuild) render(true)
    },
    note,
    conflict,
  )
  status.onclick = () => {
    if (book.conflicting) conflict()
    else if (status.textContent === 'Sign in again') location.reload()
    else book.flush().catch(showError)
  }
  status.onkeydown = (e) => {
    if (e.key === 'Enter') status.click()
  }
  function validate() {
    const bad = panel.querySelector('[aria-invalid=true]')
    if (!bad) return true
    bad.focus()
    notify('Finish this field first.')
    return false
  }
  async function commit(action, body) {
    if (!validate()) return
    desk.inert = true
    try {
      s.remote = await book.commit(action, body)
      if (action === 'publish')
        notify('Published. Visitors will see this version on their next page load.')
      if (s.tab === 'History') render(true)
    } catch (e) {
      if (e.status === 409 && !book.conflicting) await conflict()
      else if (!book.conflicting) showError(e)
    } finally {
      desk.inert = false
    }
  }
  $('#publish').onclick = async () => {
    if (!validate()) return
    const label = await ask(
      'Publish your changes?',
      'This replaces the public version. You can restore it from History.',
      'Publish',
      'Hillside · ' + new Date().toLocaleDateString(),
    )
    if (label) await commit('publish', { label: typeof label === 'string' ? label : 'Changes' })
  }
  function switchTab(tab) {
    s.tab = tab
    if (['Cast', 'Hill'].includes(tab) && route.value !== '/') {
      route.value = '/'
      navigate()
    } else render()
  }
  function mark() {
    const doc = s.api?.document
    if (!doc) return
    for (const btn of doc.querySelectorAll('[data-guy]'))
      btn.toggleAttribute(
        'data-focus',
        s.editing && s.tab === 'Cast' && btn.dataset.guy === s.actor,
      )
  }
  const zoom = button(
    $('#canvas'),
    'Close-up',
    () => {
      s.zoom = !s.zoom
      resize()
    },
    'zoom',
  )
  function render(keep = false) {
    if (!s.editing) return
    if (s.api) s.api.view.audition = null
    const y = panel.scrollTop
    const focus = document.activeElement
    const label = panel.contains(focus) ? focus.getAttribute('aria-label') || focus.textContent : ''
    for (const el of $('nav').children) el.setAttribute('aria-pressed', String(s.tab === el.title))
    panel.replaceChildren()
    if (s.tab === 'Cast') cast(panel, s, book, render)
    if (s.tab === 'Hill') hill(panel, s, book, render)
    if (s.tab === 'Pages') pages(panel, s, book, render)
    if (s.tab === 'History') versions(panel, s, book, render, commit)
    if (s.tab === 'Settings') operations(panel, s, book, render).catch(showError)
    if (label)
      Array.from(panel.querySelectorAll('button,input,select'))
        .find((el) => (el.getAttribute('aria-label') || el.textContent) === label)
        ?.focus({ preventScroll: true })
    panel.scrollTop = keep ? y : 0
    mark()
    resize()
    $('#tip').textContent =
      s.tab === 'Cast'
        ? 'Drag a resident to place them on the hill'
        : s.tab === 'Hill' && s.land === 'Flowers'
          ? 'Tap the grass to plant a flower'
          : 'Select text or a project to edit it'
  }
  for (const name of tools) {
    const b = button($('nav'), '', () => switchTab(name))
    b.innerHTML = icon(name) + '<span>' + name + '</span>'
    b.title = name
    b.setAttribute('aria-label', name)
  }
  for (const el of document.querySelectorAll('[data-icon]')) {
    el.innerHTML = icon(el.dataset.icon)
    el.title = el.getAttribute('aria-label')
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = $('#canvas')
    const phone = s.device === 'phone'
    const width = phone ? 390 : 1440,
      height = phone ? 844 : 900
    const scale = Math.min(
      (w - (compact.matches ? 16 : 48)) / width,
      (h - (compact.matches ? 12 : 66)) / height,
      1.2,
    )
    const focus =
      s.editing && s.tab === 'Cast' && s.api?.document.querySelector('[data-guy][data-focus]')
    const box = focus?.getBoundingClientRect?.()
    const zooming = s.zoom && box?.height > 0
    $('#caption').hidden = !!zooming
    zoom.hidden = !box
    zoom.textContent = zooming ? 'Full hill' : 'Close-up'
    const factor = zooming ? Math.max(scale, Math.min(3, (h * 0.57) / box.height)) : scale
    const shift = zooming
      ? 'translate(' +
        (width / 2 - box.left - box.width / 2) +
        'px,' +
        (height / 2 - box.top - box.height / 2) +
        'px)'
      : ''
    Object.assign(frame.style, {
      width: width + 'px',
      height: height + 'px',
      transform: 'translate(-50%,-50%) scale(' + factor + ') ' + shift,
    })
    $('#size').textContent = width + ' × ' + height + ' · ' + Math.round(factor * 100) + '%'
    for (const key of ['desktop', 'phone'])
      $('#' + key).setAttribute('aria-pressed', String(s.device === key))
  }
  new ResizeObserver(resize).observe($('#canvas'))
  function navigate() {
    s.api = null
    $('.brand').href = route.value
    frame.src = route.value
    resize()
  }
  function mode(value) {
    if (s.editing === value || !validate()) return
    s.editing = value
    desk.classList.toggle('preview', !value)
    $('#edit').setAttribute('aria-pressed', String(value))
    $('#preview').setAttribute('aria-pressed', String(!value))
    $('#tip').textContent = value ? '' : 'Preview · Play here without changing your draft'
    navigate()
    book.flush().catch(() => {})
  }
  $('#edit').onclick = () => mode(true)
  $('#preview').onclick = () => mode(false)
  for (const key of ['desktop', 'phone'])
    $('#' + key).onclick = () => {
      s.device = key
      resize()
      render(true)
    }
  route.onchange = () => {
    if (route.value !== '/') s.tab = 'Pages'
    else s.tab = 'Cast'
    s.content = 'Copy'
    navigate()
  }
  $('#undo').onclick = () => book.step(true)
  $('#redo').onclick = () => book.step(false)
  function shortcuts(e) {
    if (!s.editing || e.target.closest('input,textarea,select')) return
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      book.step(!e.shiftKey)
    }
  }
  document.addEventListener('keydown', shortcuts)
  window.nikoEditor = {
    connect(api) {
      if (api.document !== frame.contentDocument) return
      s.api = api
      api.apply(structuredClone(book.doc), s.editing)
      const doc = api.document
      doc.addEventListener('keydown', shortcuts)
      doc.getElementById('art')?.addEventListener('castready', () => {
        mark()
        resize()
      })
      const observer = new MutationObserver(mark)
      observer.observe(doc.querySelector('#top') || doc.body, { subtree: true, childList: true })
      doc.addEventListener(
        'click',
        (e) => {
          const el = e.target
          const link = el.closest('a')
          if (!s.editing) {
            if (
              link &&
              !link.hasAttribute('data-experiment') &&
              !link.getAttribute('href').startsWith('#')
            ) {
              e.preventDefault()
              if (
                link.origin === location.origin &&
                [...route.options].some((o) => o.value === link.pathname)
              ) {
                route.value = link.pathname
                route.onchange()
              } else notify('External links stay closed in preview.')
            }
            return
          }
          e.preventDefault()
          e.stopImmediatePropagation()
          const resident = el.closest('[data-guy]')?.dataset.guy
          const field = el.closest('[data-copy]')?.dataset.copy
          const card = el.closest('.example-work')
          if (roster(book.doc).some((c) => c.id === resident)) {
            s.actor = resident
            s.adding = false
            switchTab('Cast')
          } else if (field) {
            s.content = 'Copy'
            switchTab('Pages')
            const input = panel.querySelector('[data-field="' + field + '"]')
            input?.focus()
            input?.select()
          } else if (card) {
            s.content = 'Cards'
            s.card = card.id
            switchTab('Pages')
          } else if (link && link.closest('nav') && link.origin === location.origin) {
            route.value = link.pathname
            route.onchange()
          } else if (el.closest('#top')) {
            if (s.tab === 'Hill' && s.land === 'Flowers' && api.view.point) {
              if (book.doc.flowers.length >= 32) return notify('You can place up to 32 flowers.')
              const at = api.view.point(e.clientX, e.clientY)
              book.change(
                (d) =>
                  d.flowers.push({
                    ...at,
                    kind: ['Red', 'Gold', 'Coral', 'Peach', 'Orange', 'Cream', 'Yellow'].indexOf(
                      s.flowerKind,
                    ),
                    size: 1,
                  }),
                '',
                true,
              )
            } else switchTab('Hill')
          }
        },
        true,
      )
      if (s.editing) {
        let drag
        doc.addEventListener(
          'pointerdown',
          (e) => {
            const target = e.target.closest('[data-guy]')
            if (!target && !e.target.closest('#art')) return
            e.stopImmediatePropagation()
            if (
              !target ||
              !roster(book.doc).some((c) => c.id === target.dataset.guy) ||
              !api.view.point
            )
              return
            const id = target.dataset.guy
            if (s.actor !== id || s.tab !== 'Cast') {
              s.actor = id
              switchTab('Cast')
            }
            target.setPointerCapture(e.pointerId)
            const bounds = target.getBoundingClientRect()
            drag = {
              id,
              dx: bounds.left + bounds.width / 2 - e.clientX,
              dy: bounds.bottom - e.clientY,
              x: e.clientX,
              y: e.clientY,
              group: crypto.randomUUID(),
            }
          },
          true,
        )
        doc.addEventListener(
          'pointermove',
          (e) => {
            if (!drag) return
            e.stopImmediatePropagation()
            if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 3) return
            const p = api.view.point(e.clientX + drag.dx, e.clientY + drag.dy)
            const xy = { x: Math.round(p.x * 1000) / 10, depth: Math.round(p.depth * 1000) / 10 }
            book.change(
              (d) => Object.assign(((d.residents[drag.id] ??= {})[s.device] ??= {}), xy),
              drag.group,
            )
            for (const f of panel.querySelectorAll('[data-axis]')) {
              if (xy[f.dataset.axis] === undefined) continue
              f.value = xy[f.dataset.axis]
              f.closest('.range').querySelector('span').textContent = f.value + '%'
            }
          },
          true,
        )
        for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
          doc.addEventListener(
            event,
            (e) => {
              if (drag || e.target.closest?.('#art')) e.stopImmediatePropagation()
              if (drag) {
                drag = null
                render(true)
              }
            },
            true,
          )
      }
      render()
    },
  }
  book.resume()
  navigate()
}
boot()
