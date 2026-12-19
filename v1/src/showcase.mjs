// Showcase layer: experiment windows, the zoom lightbox and the project sidebar.
// Exports setup() (call once after the DOM is ready) and openStudio(originElement).

const PLAYGROUND = '/playground'
const HOME_MEET = '/?meet=guest'
const LETTERS_SRC = '/letters'
const EASE = 'cubic-bezier(.23,1,.32,1)'
const OPEN_MS = 220
const CLOSE_MS = 200

const EXPERIMENTS = {
  studio: { title: 'Little Guy Studio', path: '/playground/little-guy-studio' },
  letters: { title: 'Grass Letters', path: '/playground/grass-letters' },
}
const KEY_BY_PATH = Object.fromEntries(Object.entries(EXPERIMENTS).map(([key, { path }]) => [path, key]))

let booted = false
let stage = null // experiment <dialog>, built on first open
let lightbox = null // zoom <dialog>, built on first use
let lightboxTrigger = null // element that opened the lightbox
let active = null // session of the experiment currently open
let inFlight = null // { anim, finish } while a close animation runs
let guestPending = false // home() chose the hillside: announce the guest on close
let returning = null
let baseTitle = 'Playground'
let sessionSeq = 0
let lockPadding = ''
let clearance = 96 // px below the sticky header that section targets clear
let groups = [] // sidebar groups: [{ link, el }, ...]
let scrollFrame = 0
const modals = new Set()

const report = (error) => console.error('[showcase]', error)

function callSafely(fn) {
  if (typeof fn !== 'function') return
  try {
    const result = fn()
    if (result && typeof result.catch === 'function') result.catch(report)
  } catch (error) {
    report(error)
  }
}

const skipMotion = () => document.documentElement.matches('[data-keyboard], [data-paused]')

function keyFromPath(pathname) {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  return KEY_BY_PATH[clean] ?? null
}

// The Playground trigger for an experiment, used to return focus after closing.
function previewFor(key) {
  return document.querySelector(`[data-experiment="${key}"]`)
}

// Transform that maps the panel's current box onto `from` (transform-origin: 0 0).
function boxTransform(to, from) {
  const scale = Math.min(from.width / to.width, from.height / to.height)
  const dx = from.left - to.left + (from.width - to.width * scale) / 2
  const dy = from.top - to.top + (from.height - to.height * scale) / 2
  return `translate(${dx}px, ${dy}px) scale(${scale})`
}

function returnToTrigger(node, destination) {
  const { transform, opacity } = getComputedStyle(node)
  for (const animation of node.getAnimations()) animation.cancel()
  const end = boxTransform(node.getBoundingClientRect(), destination)
  node.closest('dialog').setAttribute('data-closing', '')
  return node.animate([{ transform, opacity }, { transform: end, opacity: 0 }], {
    duration: CLOSE_MS,
    easing: EASE,
    fill: 'forwards',
  })
}

function restoreScroll(y) {
  if (typeof y === 'number') window.scrollTo({ top: y, behavior: 'instant' })
}

// Scroll lock without layout shift: keep the scrollbar gutter as padding.
function lockScroll(on) {
  const root = document.documentElement
  if (on) {
    const gutter = window.innerWidth - root.clientWidth
    lockPadding = root.style.paddingRight
    if (gutter > 0) {
      const current = parseFloat(getComputedStyle(root).paddingRight) || 0
      root.style.paddingRight = `${current + gutter}px`
    }
    root.classList.add('showcase-lock')
  } else {
    root.classList.remove('showcase-lock')
    root.style.paddingRight = lockPadding
  }
}

// Tracks open modals; lock and the 'showcase' signal change only on the first open and last close.
function track(el, open) {
  const was = modals.size > 0
  if (open) modals.add(el)
  else modals.delete(el)
  const is = modals.size > 0
  if (was !== is) {
    lockScroll(is)
    document.dispatchEvent(new CustomEvent('showcase', { detail: is }))
  }
}

// ---------- Experiment stage (native dialog) ----------

function ensureStage() {
  if (stage) return stage
  stage = document.createElement('dialog')
  stage.className = 'showcase'
  stage.innerHTML = `
    <div class="showcase__panel">
      <header class="showcase__bar">
        <img class="showcase__mark" src="/bloom.svg" alt="" width="20" height="20">
        <span class="showcase__name"></span>
        <button type="button" class="showcase__close" aria-label="Close"><span aria-hidden="true">×</span></button>
      </header>
      <div class="showcase__body" data-showcase-host></div>
    </div>`
  stage.querySelector('.showcase__close').addEventListener('click', () => closeExperiment())
  stage.addEventListener('cancel', (event) => {
    event.preventDefault() // Escape and the Android back gesture route through closeExperiment
    closeExperiment()
  })
  stage.addEventListener('close', () => {
    // Closed by the platform (e.g. a form method=dialog): finish our bookkeeping.
    if (active && !stage.open) closeExperiment({ animate: false })
  })
  document.body.append(stage)
  return stage
}

function openExperiment(key, { origin = null, trigger = null, push = true, resume = null } = {}) {
  const meta = EXPERIMENTS[key]
  if (!meta) return false
  if (active) {
    if (active.key === key) return true
    closeExperiment({ navigate: false, animate: false })
  }
  completeInFlight()

  const originPath = location.pathname
  if (!keyFromPath(originPath)) baseTitle = document.title

  const dialog = ensureStage()
  dialog.removeAttribute('data-closing')
  const prevState = history.state
  const prevUrl = originPath + location.search + location.hash
  const underScroll = window.scrollY
  // A back/forward landing on an entry we pushed means the previous entry is the origin.
  const fromEntry = !push && prevState?.showcaseOrigin === true
  const pushed = push ? originPath !== meta.path : fromEntry

  if (push && pushed) {
    // Remember where the page was, so Back restores scroll; then add the deep-link entry.
    history.replaceState({ ...prevState, scrollY: underScroll }, '')
    history.pushState({ showcase: key, showcaseOrigin: true, scrollY: underScroll }, '', meta.path)
  }

  const session = {
    key,
    resume,
    meta,
    origin,
    trigger,
    pushed,
    originPath: push ? originPath : null,
    prevState,
    prevUrl,
    token: ++sessionSeq,
    closed: false,
    finished: false,
    dispose: null,
    frame: null,
    frameCleanup: null,
    onMessage: null,
  }
  active = session

  dialog.querySelector('.showcase__name').textContent = meta.title
  dialog.setAttribute('aria-label', meta.title)
  document.title = `${meta.title} · Playground`

  const host = dialog.querySelector('[data-showcase-host]')
  host.replaceChildren()
  if (!dialog.open) dialog.showModal() // focus lands on the Close button immediately
  track(dialog, true)

  const from = origin?.isConnected ? origin.getBoundingClientRect() : null
  if (from?.width && !skipMotion()) {
    const panel = dialog.querySelector('.showcase__panel')
    const to = panel.getBoundingClientRect()
    panel.animate([{ transform: boxTransform(to, from), opacity: 0 }, { transform: 'none', opacity: 1 }], {
      duration: OPEN_MS,
      easing: EASE,
    })
  }

  mountBody(session, host)
  return true
}

function closeExperiment({ navigate = true, animate = true } = {}) {
  const session = active
  if (!session) return
  active = null
  session.closed = true
  if (session.pushed && !guestPending) returning = session

  if (navigate) {
    if (session.pushed)
      history.back() // returns to the origin path and hash
    else history.replaceState(history.state, '', PLAYGROUND)
  }

  const finish = () => finishClose(session)
  const from = animate && session.origin?.isConnected ? session.origin.getBoundingClientRect() : null
  if (from?.width && !skipMotion()) {
    const panel = stage.querySelector('.showcase__panel')
    const anim = returnToTrigger(panel, from)
    inFlight = { anim, finish }
    anim.onfinish = () => {
      if (inFlight?.anim === anim) {
        inFlight = null
        finish()
      }
    }
    return
  }
  finish()
}

// Finish a close that is still animating, so a new open never waits on it.
function completeInFlight() {
  const pending = inFlight
  if (!pending) return
  inFlight = null
  pending.anim.cancel()
  pending.finish()
}

function finishClose(session, { focus = true } = {}) {
  if (session.finished) return
  session.finished = true
  session.closed = true

  const dispose = session.dispose
  session.dispose = null
  callSafely(dispose)
  session.frameCleanup?.()
  session.frameCleanup = null
  if (session.onMessage) window.removeEventListener('message', session.onMessage)
  session.frame?.remove()

  stage.querySelector('[data-showcase-host]').replaceChildren()
  stage
    .querySelector('.showcase__panel')
    .getAnimations()
    .forEach((anim) => anim.cancel())
  if (stage.open) stage.close()
  track(stage, false)
  document.title = baseTitle

  if (focus) {
    const target = session.trigger?.isConnected ? session.trigger : previewFor(session.key)
    if (!session.pushed && !guestPending)
      target?.scrollIntoView({ block: 'center', behavior: 'instant' })
    target?.focus({ preventScroll: true })
  }
  if (guestPending) {
    guestPending = false
    document.dispatchEvent(new Event('showGuest'))
  }
}

function mountBody(session, host) {
  if (session.key === 'letters') mountLetters(session, host)
  else mountStudio(session, host)
}

function mountLetters(session, host) {
  const frame = document.createElement('iframe')
  frame.className = 'showcase__frame'
  frame.title = session.meta.title
  frame.src = LETTERS_SRC // same origin, so its keys and messages reach us
  frame.addEventListener('load', () => watchFrame(session, frame))
  session.frame = frame
  session.onMessage = (event) => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow) return
    if (event.data?.type === 'showcase:escape' && active === session) closeExperiment()
  }
  window.addEventListener('message', session.onMessage)
  host.append(frame)
}

// Escape pressed inside the iframe never reaches the parent dialog, so listen in the frame.
// If the letters page calls preventDefault on Escape, it keeps the key for itself.
const tabbables = (root) =>
  [
    ...root.querySelectorAll(
      'button:enabled, a[href], input:enabled, select:enabled, textarea:enabled, summary, [tabindex="0"], iframe',
    ),
  ].filter(
    (el) =>
      el.getClientRects().length &&
      el.tabIndex !== -1 &&
      el.ownerDocument.defaultView.getComputedStyle(el).visibility === 'visible',
  )
function cycle(event) {
  if (event.key !== 'Tab') return
  const dialog = lightbox?.open ? lightbox : active && stage.open ? stage : null
  if (!dialog) return
  const controls = tabbables(dialog)
  const frame = dialog.querySelector('iframe')
  if (frame && document.activeElement === controls[0] && frame.contentDocument?.body) {
    const items = tabbables(frame.contentDocument)
    event.preventDefault()
    items.at(event.shiftKey ? -1 : 0)?.focus()
    return
  }
  const at = controls.indexOf(document.activeElement)
  event.preventDefault()
  controls[(at + (event.shiftKey ? -1 : 1) + controls.length) % controls.length]?.focus()
}
function watchFrame(session, frame) {
  session.frameCleanup?.()
  session.frameCleanup = null
  const win = frame.contentWindow
  if (!win || session.closed) return
  const onKey = (event) => {
    if (event.key === 'Tab') {
      const list = tabbables(win.document)
      const i = list.indexOf(win.document.activeElement) + (event.shiftKey ? -1 : 1)
      event.preventDefault()
      ;(list[i] || stage.querySelector('.showcase__close')).focus()
    }
    if (event.key !== 'Escape' || event.defaultPrevented) return
    event.preventDefault()
    if (active === session) closeExperiment()
  }
  win.addEventListener('keydown', onKey)
  session.frameCleanup = () => win.removeEventListener('keydown', onKey)
}

// Start fetching on intent, while the hill is still visible. WebGL is
// allocated only once the visitor actually opens the Studio.
let studioModule
function loadStudio() {
  return (studioModule ??= import('./guys/studio.mjs').catch((error) => {
    studioModule = undefined
    throw error
  }))
}
function prepareStudio(event) {
  if (studioModule || !event.target.closest?.('[data-experiment="studio"], .open-maker')) return
  loadStudio().catch(() => {}) // mountStudio retries and displays errors
}

async function mountStudio(session, host) {
  const status = document.createElement('p')
  status.className = 'showcase__status'
  status.setAttribute('role', 'status')
  status.textContent = 'Loading the studio…'
  status.setAttribute('aria-busy', 'true')
  host.append(status)

  try {
    const { mount } = await loadStudio()
    if (session.closed) return // closed while the module loaded: never mount
    status.remove()
    const api = {
      resume: session.resume,
      close: () => {
        if (active === session) closeExperiment()
      },
      home: () => goHome(session),
    }
    const dispose = await mount(host, api)
    if (session.closed) {
      callSafely(dispose) // closed during mount: dispose straight away
      return
    }
    session.dispose = typeof dispose === 'function' ? dispose : null
  } catch (error) {
    requestAnimationFrame(() => {
      if (session.closed || !host.isConnected) return
      report(error)
      status.removeAttribute('aria-busy')
      status.textContent = 'The studio did not load. Reload the page to try again.'
      host.replaceChildren(status)
    })
  }
}

// Studio's "home": back to the hillside with the guest spotlighted, without keeping the modal entry.
function goHome(session) {
  if (active !== session) return
  if (session.originPath === '/') {
    guestPending = true
    closeExperiment() // Back pops the modal entry; showGuest fires once the stage is closed
    return
  }
  active = null
  session.closed = true
  guestPending = false
  if (session.pushed) {
    history.replaceState(session.prevState, '', session.prevUrl) // drop the modal entry
    finishClose(session, { focus: false })
    location.assign(HOME_MEET)
  } else {
    finishClose(session, { focus: false })
    location.replace(HOME_MEET)
  }
}

// ---------- Zoom lightbox ----------

function sizeImage(dialog, enlarge, point) {
  const image = dialog.querySelector('img')
  const viewport = image.parentElement
  const from = image.getBoundingClientRect()
  for (const animation of image.getAnimations()) animation.cancel()
  const width = image.offsetWidth
  dialog.toggleAttribute('data-enlarged', enlarge)
  dialog.querySelector('.showcase-lightbox__zoom').textContent = enlarge ? 'Fit image' : 'Zoom in'
  image.style.width = enlarge ? Math.max(width * 2, image.naturalWidth) + 'px' : ''
  viewport.tabIndex = enlarge ? 0 : -1
  if (enlarge) {
    const x = point ? (point.clientX - from.left) / from.width : 0.5
    const y = point ? (point.clientY - from.top) / from.height : 0.5
    viewport.scrollLeft = x * image.offsetWidth - viewport.clientWidth / 2
    viewport.scrollTop = y * image.offsetHeight - viewport.clientHeight / 2
  }
  if (!skipMotion() && dialog.open && from.width && from.height) {
    const transform = boxTransform(image.getBoundingClientRect(), from)
    image.animate([{ transform }, { transform: 'none' }], { duration: 190, easing: EASE })
  }
}

function ensureLightbox() {
  if (lightbox) return lightbox
  lightbox = document.createElement('dialog')
  lightbox.className = 'showcase-lightbox'
  lightbox.innerHTML = `
    <button type="button" class="showcase-lightbox__close" aria-label="Close"><span aria-hidden="true">×</span></button>
    <button type="button" class="showcase-lightbox__zoom">Zoom in</button>
    <figure class="showcase-lightbox__figure">
      <div class="showcase-lightbox__viewport" role="region" aria-label="Image detail" tabindex="-1">
        <img class="showcase-lightbox__img" alt="">
      </div>
      <figcaption class="showcase-lightbox__caption"></figcaption>
    </figure>`
  lightbox.setAttribute('aria-label', 'Image viewer')
  const toggle = point => sizeImage(lightbox, !lightbox.hasAttribute('data-enlarged'), point)
  lightbox.querySelector('.showcase-lightbox__zoom').onclick = () => toggle()
  lightbox.querySelector('img').onclick = toggle
  const leave = () => {
    if (history.state?.media != null) history.back()
    else lightbox.close()
  }
  lightbox.addEventListener('cancel', (e) => {
    e.preventDefault()
    leave()
  })
  const close = lightbox.querySelector('.showcase-lightbox__close')
  close.addEventListener('click', leave)
  lightbox.addEventListener('focusout', event => {
    if (event.relatedTarget) return
    const previous = event.target
    requestAnimationFrame(() => {
      if (!lightbox.open || lightbox.hasAttribute('data-closing') || document.activeElement !== document.body) return
      const target = previous.tabIndex >= 0 && previous.isConnected ? previous : close
      target.focus({ preventScroll: true })
    })
  })
  lightbox.addEventListener('click', (event) => {
    if (event.target === lightbox || event.target.matches('.showcase-lightbox__figure')) leave()
  })
  lightbox.addEventListener('close', () => {
    track(lightbox, false)
    if (lightboxTrigger?.isConnected) lightboxTrigger.focus({ preventScroll: true })
    lightboxTrigger = null
  })
  document.body.append(lightbox)
  return lightbox
}

function openLightbox(zoom, push = true) {
  const img = zoom.querySelector('img')
  if (!img) return
  const dialog = ensureLightbox()
  const alt = img.alt || ''
  const caption = zoom.dataset.zoomCaption ?? alt

  const out = dialog.querySelector('.showcase-lightbox__img')
  if (dialog.hasAttribute('data-enlarged')) sizeImage(dialog, false)
  dialog.removeAttribute('data-closing')
  for (const animation of out.getAnimations()) animation.cancel()
  out.style.aspectRatio = img.style.getPropertyValue('--image-ratio')
  out.src = zoom.dataset.zoomSrc || img.src
  out.alt = alt
  const cap = dialog.querySelector('.showcase-lightbox__caption')
  cap.textContent = caption
  cap.hidden = !caption

  if (push) {
    const media = [...document.querySelectorAll('[data-zoom]')].indexOf(zoom)
    history.replaceState({ ...history.state, scrollY: window.scrollY }, '')
    history.pushState({ media, scrollY: window.scrollY }, '')
  }
  lightboxTrigger = zoom
  if (!dialog.open) dialog.showModal()
  dialog.querySelector('.showcase-lightbox__close').focus({ preventScroll: true })
  track(dialog, true)
  const from = img.getBoundingClientRect()
  if (push && !skipMotion()) {
    const start = boxTransform(out.getBoundingClientRect(), from)
    out.animate(
      [
        { transform: start, transformOrigin: '0 0' },
        { transform: 'none', transformOrigin: '0 0' },
      ],
      { duration: OPEN_MS, easing: EASE },
    )
  }
}

// ---------- Deep links, history and input ----------

function restoreProjectLink() {
  const { projectLink, ...state } = history.state ?? {}
  if (!projectLink) return
  history.replaceState(state, '')
  const card = document.getElementById(projectLink.card)
  const link = card?.querySelectorAll('a')[projectLink.index]
  if (!link || link.href !== projectLink.href) return
  requestAnimationFrame(() => {
    const current = document.activeElement
    if (current !== document.body && current !== link && !current?.matches('.example-work:target')) return
    restoreScroll(projectLink.scrollY)
    link.focus({ preventScroll: true })
  })
}

function onClick(event) {
  if (event.defaultPrevented || event.button !== 0) return
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return // new tab keeps native behavior
  if (!(event.target instanceof Element)) return
  if (event.detail === 0) document.documentElement.setAttribute('data-keyboard', '')

  const zoom = event.target.closest('[data-zoom]')
  if (zoom) {
    event.preventDefault()
    openLightbox(zoom)
    return
  }

  const link = event.target.closest('a')
  if (!link) return
  if (!link.hasAttribute('data-experiment')) {
    const card = link.closest('.example-work')
    if (card?.id && link.origin === location.origin && link.pathname !== location.pathname && !link.target) {
      const projectLink = {
        card: card.id,
        index: [...card.querySelectorAll('a')].indexOf(link),
        href: link.href,
        scrollY: window.scrollY,
      }
      const resume = new URL(location.href)
      if (document.querySelector('.example-work:target')) resume.hash = card.id
      history.replaceState({ ...history.state, projectLink }, '', resume)
    }
    return
  }
  const meta = EXPERIMENTS[link.dataset.experiment]
  if (!meta || new URL(link.href, location.href).pathname !== meta.path) return
  event.preventDefault()
  openExperiment(link.dataset.experiment, {
    origin: link.closest('[data-window]') ?? link,
    trigger: link,
    push: true,
  })
}

function onPopState(event) {
  if (event.state?.media != null) {
    const zoom = document.querySelectorAll('[data-zoom]')[event.state.media]
    if (zoom) openLightbox(zoom, false)
    return
  }
  if (lightbox?.open) {
    const out = lightbox.querySelector('img')
    if (!lightboxTrigger || skipMotion()) lightbox.close()
    else {
      if (lightbox.hasAttribute('data-enlarged')) sizeImage(lightbox, false)
      const anim = returnToTrigger(out, lightboxTrigger.querySelector('img').getBoundingClientRect())
      anim.onfinish = () => {
        if (history.state?.media == null) lightbox.close()
      }
    }
    return
  }
  const key = keyFromPath(location.pathname)
  if (active && active.key === key) return
  if (active) closeExperiment({ navigate: false, animate: true })
  const back = returning
  returning = null
  if (key) openExperiment(key, { push: false })
  if (!key && back) {
    // Fragment navigation applies native focus and scrolling after popstate.
    requestAnimationFrame(() => {
      if (active || back.token !== sessionSeq || lightbox?.open) return
      restoreScroll(event.state?.scrollY)
      if (back.finished && back.trigger?.isConnected) back.trigger.focus({ preventScroll: true })
    })
  }
}

// ---------- Project sidebar (scroll state) ----------

function setupSidebar() {
  const found = []
  for (const index of document.querySelectorAll('[data-index]')) {
    const items = []
    for (const link of index.querySelectorAll('a[href^="#"]')) {
      const el = document.getElementById(link.getAttribute('href').slice(1))
      if (el) items.push({ link, el })
    }
    if (items.length > 1) found.push(items) // a single item needs no sidebar
  }
  groups = found
  if (!groups.length) return

  window.addEventListener('scroll', scheduleCurrent, { passive: true })
  const sync = () => {
    measureClearance()
    scheduleCurrent()
  }
  const header = document.querySelector('.main-head')
  if (header) new ResizeObserver(sync).observe(header)
  window.addEventListener('resize', sync)
  window.addEventListener('load', sync, { once: true })
  sync()
}

function measureClearance() {
  const header = document.querySelector('.main-head')
  if (!header || !/sticky|fixed/.test(getComputedStyle(header).position)) return
  clearance = header.getBoundingClientRect().height + 24
  document.documentElement.style.setProperty('--showcase-clearance', `${clearance}px`)
}

function scheduleCurrent() {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(updateCurrent)
}

// The section whose top is nearest above the clearance line is current.
function updateCurrent() {
  scrollFrame = 0
  const line = clearance + 2
  const atEnd =
    window.scrollY > 0 &&
    window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
  for (const items of groups) {
    let current = items[0]
    if (atEnd) {
      current = items.at(-1)
    } else {
      let best = -Infinity
      for (const item of items) {
        const top = item.el.getBoundingClientRect().top
        if (top <= line && top > best) {
          best = top
          current = item
        }
      }
    }
    for (const item of items) {
      if (item === current) item.link.setAttribute('aria-current', 'location')
      else item.link.removeAttribute('aria-current')
    }
  }
}

// ---------- Public API ----------

export function setup() {
  if (booted) return
  booted = true

  const key = keyFromPath(location.pathname)
  baseTitle = key ? document.body?.dataset.baseTitle || 'Playground' : document.title

  document.addEventListener('focusin', prepareStudio)
  document.addEventListener('pointerover', prepareStudio)
  document.addEventListener('click', onClick) // delegated: dynamically added triggers work
  document.addEventListener('keydown', function closeOnUnhandledEscape(event) {
    if (event.key === 'Escape' && active && stage.open && !event.defaultPrevented && !event.isComposing) {
      event.preventDefault()
      closeExperiment()
    }
  })
  document.addEventListener('keydown', cycle)
  window.addEventListener('popstate', onPopState)
  window.addEventListener('pageshow', restoreProjectLink)

  setupSidebar()

  // Direct load of a deep link: open full viewport at once, no motion, no history entry.
  if (key) openExperiment(key, { push: false })
}

// Opens Little Guy Studio in this tab from a hero or owner button.
export function openStudio(originElement = null, resume = null) {
  const origin = originElement?.closest?.('[data-window]') ?? originElement
  return openExperiment('studio', { origin, trigger: originElement, push: true, resume })
}
