import { familiarLine } from './interests.mjs'
import greeting from '../../site/generated/greeting.html?raw'
import { roster } from './roster.mjs'
import { view } from '../edition.mjs'
import { introduction, lines as defaults, speak, storyLinks } from './talk.mjs'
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
  Mitzi: 'Mitzi',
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
  layer.className = 'neighbors portfolio-ui'
  layer.innerHTML = greeting
  home.append(layer)
  const speech = layer.querySelector('.speech'),
    close = layer.querySelector('.dismiss')
  const action = layer.querySelector('.speak'),
    link = layer.querySelector('.story-link'),
    hint = action.querySelector('.hint span')
  const line = () => (link.hidden ? action : link).querySelector('.line')

  const pages = new Map()
  const mobile = matchMedia('(pointer:coarse)')
  // Each page load starts a new welcome, even in a returning visitor's tab.
  let waitingForNiko = !view.editing && titles.has('Fashion')
  const awaitingWelcome = (a) => waitingForNiko && a.name === 'Fashion'
  let showing = null,
    pinned = null,
    timer,
    mode = mobile.matches ? 'Tap' : 'Click',
    recall
  let requested = new URLSearchParams(location.search).get('meet') === 'guest'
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
      // Leave room for a neighbor's ears below the welcome bubble.
      const copy = document.querySelector('.hills-copy')
      const floor = copy.offsetTop + copy.offsetHeight + 7
      for (const other of people.values()) {
        const b = other.box
        if (!b || other.name === showing || other.name === 'Runner') continue
        if (Math.abs(b.x - px - w / 2) < (w + b.width) / 2 + 5 && b.y > y)
          py = Math.max(floor, Math.min(py, b.y - h - 9))
      }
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
      const origin = layer.getBoundingClientRect()
      const props = [...layer.querySelectorAll('[data-prop]')].map(el => {
        const b = el.getBoundingClientRect()
        return { x: b.left - origin.left, y: b.top - origin.top, w: b.width, h: b.height }
      })
      const blocked = (left, top) =>
        left < edge ||
        left + w > width - edge ||
        top < safe ||
        top + h > height - 6 ||
        (top < floor && left < speechEdge && top + h > copy.offsetTop) ||
        props.some(b => b.w && left < b.x+b.w+4 && left+w+4 > b.x && top < b.y+b.h+4 && top+h+4 > b.y) ||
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
        const options = []
        for (const top of [mid, y + high * .32 - 22, y + high * .32 - h + 22, y + high - h]) {
          options.push([x + span / 2 + 22, top, 'left'], [x - span / 2 - w - 22, top, 'right'])
        }
        for (const offset of [w / 2, 24, w - 24]) {
          const left=clamp(x-offset, edge, width-w-edge)
          options.push([left,y-h-20,'below'],[left,y+high+20,'above'])
        }
        let choice = options.find(([left, top]) => !blocked(left, top))
        if (!choice) {
          const left = clamp(x - w * 0.45, edge, width - w - edge)
          const nearby = actors.filter(
            (a) =>
              a.name !== 'Runner' && Math.abs(a.box.x - left - w / 2) < (w + a.box.width) / 2 + 7,
          )
          const clear = Math.min(y, ...nearby.map((a) => a.box.y)) - h - 20
          choice = [left, Math.max(safe, clear), 'below']
          if (blocked(choice[0],choice[1])) {
            const gaps = [edge,width-w-edge,speechEdge+6,left,...props.flatMap(b=>[b.x-w-6,b.x+b.w+6])]
            const rows = [safe,floor,...actors.map(a=>a.box.y-h-8),...props.flatMap(b=>[b.y-h-7,b.y+b.h+7])]
            const free = gaps.flatMap(l=>rows.map(t=>[l,t,'below'])).filter(([l,t])=>!blocked(l,t))
            const distance = ([l,t])=>Math.hypot(x-l-w/2,y-t-h)
            choice = free.sort((a,b)=>distance(a)-distance(b))[0] ?? [left,Math.max(floor,clear),'below']
          }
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
  // Authored stories always repeat. Only visiting characters use the
  // changing greeting based on social encounters below.
  function script(a) {
    const original = lines[a.name]
    if (a.name === 'Fashion' && original === defaults.Fashion)
      return introduction(mode === 'Enter' ? 'Choose' : mode)
    return original
  }
  const quirks = {
    Imitate: 'I copy my neighbors.',
    Daydream: 'I get lost in thought.',
    'Chase butterflies': 'I chase butterflies.',
    'Sit halfway': 'I take a seat halfway through a walk.',
  }
  function cue() {
    const a = people.get(showing)
    if (!a) return
    const story = script(a)
    const more = part(showing) + 1 < story?.length
    const destination = !more && storyLinks.get(story)
    action.hidden = !!destination
    link.hidden = !destination
    if (destination) {
      link.href = destination.href
      link.querySelector('.hint span').textContent = destination.label
      return
    }
    link.removeAttribute('href')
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
    const reading = document.activeElement === action
    cue()
    let words
    if (a.guest) {
      const { recipe, expires } = a.guest
      const greeting = a.rig.modern ? familiarLine(a.traits, a.visits) : quirks[recipe.quirk]
      words = ['I’m ' + recipe.name + '!', greeting]
      if (a.guest.mine) words.push(remaining(expires) + '.')
    } else words = script(a)[part(name)]
    speak(line(), words, !paused)
    if (reading && !link.hidden) link.focus({ preventScroll: true })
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
    if (showing === 'Fashion') waitingForNiko = false
    pages.delete(showing)
    pinned = waitingForNiko ? 'Fashion' : null
    if (focus) origin?.focus({ preventScroll: true })
    show(pinned)
  }
  function next(e) {
    const a = people.get(showing)
    if (!a) return
    if (e.detail === 0) mode = 'Enter'
    if (showing === 'Fashion') waitingForNiko = false
    clearTimeout(timer)
    pinned = showing
    if (action.classList.contains('open-maker')) {
      openStudio(action, a.guest?.mine ? a.guest.recipe : null)
    } else if (part(showing) + 1 < script(a)?.length) {
      if (!part(showing)) a.visits = (a.visits || 0) + 1
      pages.set(showing, part(showing) + 1)
      show(showing, true)
    } else dismiss(!e.detail)
  }
  function finishLine() {
    for (const anim of line().getAnimations({ subtree: true })) anim.finish()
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
    if (showing && !layer.contains(e.target) && !(waitingForNiko && showing === 'Fashion')) dismiss()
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
      if (name === 'Fashion') waitingForNiko = false
      pinned = name
      if (guest) a.visits = (a.visits || 0) + 1
      show(name, !!guest)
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
    hush(actor) {
      clearTimeout(timer)
      if (actor?.name === 'Fashion') waitingForNiko = false
      pinned = waitingForNiko ? 'Fashion' : null
      show(pinned)
    },
    detach,
    position,
    welcome,
    // Hovering over a neighbor may temporarily replace the bubble.
    // Keep the host at his mark until the visitor engages him directly.
    awaitingWelcome,
    holds: (a) => a.name === showing || a.name === pinned || awaitingWelcome(a),
    ready(fn) {
      recall = fn
      if (waitingForNiko && !requested) show((pinned = 'Fashion'))
    },
  }
}
