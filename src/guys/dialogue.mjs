import { roster } from './roster.mjs'
import { view } from '../edition.mjs'
import { lines as defaults, speak } from './talk.mjs'
import { paused, covered } from '../motion'
import { openStudio } from '../showcase.mjs'
import { remaining } from './client.mjs'
const labels = {
  Fashion: 'Niko',
  Runner: 'the runner',
  DJ: 'the DJ',
  'Muay Thai': 'the Muay Thai fighter',
  'Boh Boh': 'Boh Boh',
  Yuzu: 'Yuzu',
  Tech: 'the programmer',
  Guest: 'your character',
}
const clamp = (n, min, max) => Math.max(min, Math.min(n, max))
export function dialogue(people, dimensions) {
  const lines = { ...defaults }
  const titles = new Map()
  for (const { id, role, name } of roster(view.doc)) {
    lines[id] = defaults[role]
    titles.set(id, view.doc.cast ? name : labels[id])
  }
  for (const [id, item] of Object.entries(view.doc.residents || {}))
    if (item.dialogue) lines[id] = item.dialogue.map((s) => [s])
  const home = document.querySelector('#top')
  const layer = document.createElement('div')
  layer.className = 'neighbors'
  layer.innerHTML = `<section id="greeting" class="speech" aria-label="On the hill" hidden>
    <button type="button" class="speak"><span class="line" aria-live="polite" aria-atomic="true"></span><span class="hint"></span></button>
    <button class="dismiss" aria-label="Close message"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8"/></svg></button>
    <svg class="tail" viewBox="0 0 32 24" aria-hidden="true"><path d="M2 0 H31 Q24 15 2 22 Q12 11 2 0Z"/></svg>
  </section>`
  home.append(layer)
  const speech = layer.querySelector('.speech'),
    close = layer.querySelector('.dismiss')
  const action = layer.querySelector('.speak'),
    line = layer.querySelector('.line'),
    hint = layer.querySelector('.hint')

  const pages = new Map()
  const mobile = matchMedia('(pointer:coarse)')
  let showing = null,
    pinned = null,
    timer,
    mode = mobile.matches ? 'Tap' : 'Click',
    recall
  let requested = new URLSearchParams(location.search).get('meet') === 'guest'
  const visited = () => {
    try {
      return sessionStorage.getItem('greeted') === 'yes'
    } catch {
      return false
    }
  }
  const seen = () => {
    try {
      sessionStorage.setItem('greeted', 'yes')
    } catch {}
  }
  function position() {
    const box = people.get(showing)?.box
    if (!box) return
    const { width, height, tall } = dimensions()
    const { x, y, width: span, height: high } = box
    const w = speech.offsetWidth,
      h = speech.offsetHeight
    const safe = document.querySelector('header').offsetHeight + 9
    const edge = 11
    const side = showing === 'Fashion' && !tall
    let px = clamp(x - w * 0.42, edge, width - w - edge)
    let py = y - h - 24
    let tail = 'below'
    if (side) {
      px = x + span * 0.5 + 23
      py = y + high * 0.33 - h * 0.75
      if (height < 411)
        py = Math.max(
          py,
          document.querySelector('.hills-copy').offsetTop +
            document.querySelector('.hills-copy').offsetHeight +
            2,
        )
      tail = 'left'
    } else if (py < safe) {
      if (x > w + span / 2 + 40) {
        px = x - span / 2 - w - 26
        py = y + high * 0.35 - h * 0.62
        tail = 'right'
      } else {
        py = y + high + 22
        tail = 'above'
      }
    }
    px = clamp(px, edge, width - w - edge)
    py = clamp(py, safe, height - h - 6)
    let detached = false
    if (showing !== 'Fashion') {
      const actors = [...people.values()].filter((a) => a.box)
      const copy = document.querySelector('.hills-copy')
      const floor = copy.offsetTop + copy.offsetHeight + 9
      const speechEdge = copy.offsetLeft + copy.querySelector('h1').offsetWidth
      const blocked = (left, top) =>
        left < edge ||
        left + w > width - edge ||
        top < safe ||
        top + h > height - 6 ||
        (top < floor && left < speechEdge && top + h > copy.offsetTop) ||
        actors.some(({ box: b, name }) => {
          return (
            name !== showing &&
            Math.abs(b.x - left - w / 2) < (w + b.width) / 2 + 4 &&
            top < b.y + b.height &&
            top + h + 5 > b.y
          )
        })
      if (blocked(px, py)) {
        const mid = clamp(y + high * 0.33 - h / 2, safe, height - h - 8)
        const options = [
          [x + span / 2 + 22, mid, 'left'],
          [x - span / 2 - w - 22, mid, 'right'],
          [clamp(x - w / 2, edge, width - w - edge), y + high + 20, 'above'],
        ]
        let choice = options.find(([left, top]) => !blocked(left, top))
        if (!choice) {
          const left = clamp(x - w * 0.45, edge, width - w - edge)
          const nearby = actors.filter(
            (a) =>
              a.name !== 'Runner' && Math.abs(a.box.x - left - w / 2) < (w + a.box.width) / 2 + 7,
          )
          const clear = Math.min(y, ...nearby.map((a) => a.box.y)) - h - 20
          choice = [left, Math.max(left < speechEdge ? floor : safe, clear), 'below']
          detached = true
        }
        ;[px, py, tail] = choice
      }
    }
    home.classList.toggle('distant-speaker', detached)
    const sideways = tail === 'left' || tail === 'right'
    speech.style.left = px + 'px'
    speech.style.top = py + 'px'
    speech.dataset.tail = tail
    speech.style.setProperty(
      '--tip',
      clamp(sideways ? y + high * 0.32 - py : x - px, 22, (sideways ? h : w) - 22) + 'px',
    )
  }
  const part = (name) => pages.get(name) || 0
  const quirks = {
    Imitate: 'I copy my neighbors.',
    Daydream: 'I get lost in thought.',
    'Chase butterflies': 'I chase butterflies.',
    'Sit halfway': 'I take a seat halfway through a walk.',
  }
  function cue() {
    const a = people.get(showing)
    if (!a) return
    const more = part(showing) + 1 < lines[showing]?.length
    const make = a.guest?.mine || (showing === 'Fashion' && !more)
    hint.textContent = more
      ? (mode === 'Enter' ? 'Enter' : mode) + ' to continue'
      : make
        ? a.guest
          ? 'Edit or remove'
          : 'Character builder'
        : 'Done'
    action.classList.toggle('open-maker', !!make)
    if (make) action.setAttribute('aria-haspopup', 'dialog')
    else action.removeAttribute('aria-haspopup')
  }
  function show(name, force = false) {
    const a = people.get(name)
    if (!a) name = null
    if (name === showing && !force) return
    const previous = showing
    showing = name
    home.classList.toggle('chatting', !!name)
    home.classList.remove('distant-speaker')
    for (const actor of people.values())
      actor.button.setAttribute('aria-expanded', String(actor === a))
    speech.hidden = !a
    if (!a) return
    if (previous !== name) a.button.after(speech)
    speech.dataset.person = a.guest ? 'Guest' : name
    speech.dataset.page = part(name)
    cue()
    let words
    if (a.guest) {
      const { recipe, expires } = a.guest
      words = ['I’m ' + recipe.name + '!', quirks[recipe.quirk], remaining(expires) + '.']
    } else if (
      !view.doc.residents?.Fashion?.dialogue &&
      name === 'Fashion' &&
      part(name) === 1 &&
      mobile.matches
    ) {
      words = ['Tap a character', 'to learn more about me.']
    } else words = lines[name][part(name)]
    speak(line, words, !paused)
    position()
    if (previous !== name && !paused) {
      speech.classList.remove('arrive')
      void speech.offsetWidth
      speech.classList.add('arrive')
    }
  }
  function preview(name) {
    if (view.editing || covered || people.get(name)?.play) return
    clearTimeout(timer)
    if (name === 'Runner') recall?.()
    show(name)
  }
  function restore() {
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (!covered && !speech.contains(document.activeElement)) show(pinned)
    }, 260)
  }
  function dismiss(focus = false) {
    clearTimeout(timer)
    const origin = people.get(showing)?.button
    seen()
    pages.delete(showing)
    pinned = null
    if (focus) origin?.focus({ preventScroll: true })
    show(null)
  }
  function next(e) {
    clearTimeout(timer)
    pinned = showing
    if (action.classList.contains('open-maker')) {
      seen()
      openStudio(action)
    } else if (part(showing) + 1 < lines[showing]?.length) {
      pages.set(showing, part(showing) + 1)
      show(showing, true)
    } else dismiss(!e.detail)
  }
  function finishLine() {
    for (const anim of line.getAnimations({ subtree: true })) anim.finish()
  }
  action.addEventListener('pointerdown', finishLine)
  action.addEventListener('focus', finishLine)
  action.addEventListener('keydown', (e) => {
    if (e.key === ' ') finishLine()
  })
  action.onclick = next
  speech.addEventListener('pointerenter', () => clearTimeout(timer))
  speech.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'touch') restore()
  })
  speech.addEventListener('focusin', () => clearTimeout(timer))
  speech.addEventListener('focusout', restore)
  close.onclick = (e) => dismiss(!e.detail)
  document.addEventListener('keydown', (e) => {
    if (covered) return
    if (e.key === 'Tab') {
      mode = 'Enter'
      cue()
    }
    if (e.key === 'Escape' && showing) dismiss(speech.contains(document.activeElement))
  })
  document.addEventListener('pointerdown', (e) => {
    if (covered) return
    mode = e.pointerType === 'touch' ? 'Tap' : 'Click'
    if (showing && !layer.contains(e.target)) dismiss()
  })
  function attach(a) {
    const { name, guest } = a
    const el = (a.button = document.createElement('button'))
    el.type = 'button'
    el.dataset.guy = guest ? 'Guest' : name
    el.setAttribute('aria-label', 'Meet ' + (guest ? guest.recipe.name : titles.get(name)))
    el.setAttribute('aria-controls', 'greeting')
    el.setAttribute('aria-expanded', 'false')
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch' && !e.buttons) {
        mode = 'Click'
        preview(name)
      }
    })
    el.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'touch') restore()
    })
    el.addEventListener('focus', () => {
      if (el.matches(':focus-visible')) preview(name)
    })
    el.addEventListener('blur', restore)
    el.onclick = (e) => {
      clearTimeout(timer)
      if (name === showing && name === pinned) {
        next(e)
        return
      }
      if (name !== 'Fashion') seen()
      pinned = name
      show(name)
    }
    layer.append(el)
  }
  function detach(a) {
    if (a.name === pinned) pinned = null
    if (a.name === showing) show(pinned)
    a.button.remove()
  }
  function welcome() {
    if (!requested || covered) return
    const mine = [...people.values()].find((a) => a.guest?.mine)
    if (!mine) return
    requested = false
    if (location.search.includes('meet=guest')) history.replaceState(history.state, '', '/')
    window.scrollTo({ top: 0, behavior: 'instant' })
    pinned = mine.name
    mine.button.focus({ preventScroll: true })
    show(pinned)
  }
  document.addEventListener('showGuest', () => {
    requested = true
    welcome()
  })
  new ResizeObserver(position).observe(speech)
  return {
    attach,
    hush() {
      clearTimeout(timer)
      pinned = null
      show(null)
    },
    detach,
    position,
    welcome,
    holds: (a) => a.name === showing || a.name === pinned,
    ready(fn) {
      recall = fn
      if (people.has('Fashion') && !view.editing && !visited() && !requested)
        show((pinned = 'Fashion'))
    },
  }
}
