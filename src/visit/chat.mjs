import chatMarkup from '../../site/generated/chat.html?raw'
import questionMarkup from '../../site/generated/question.html?raw'
import guideMarkup from '../../site/generated/guide.html?raw'
import './chat.css'
import { interpret, propActions } from './guide.mjs'
import { canAnswer, followUps, validReply } from './conversation.mjs'
import { publishedProject } from './reading.mjs'
import { answers, reply } from './replies.mjs'
import { roster } from '../guys/roster.mjs'
import { residentLook } from '../guys/kit.mjs'

const skies = {
  sunset: ['#ffce99', '#fc9776', '#79442c', 115, '#a37e38'],
  night: ['#172036', '#374b79', '#fcf9f3', 48, '#456169'],
  day: ['#f8f8f4', '#d0e9ef', '#161714', 100, '#789847'],
  pink: ['#ffebec', '#ffb3cf', '#4d252c', 103, '#97954a'],
  blue: ['#dae9fc', '#96cbea', '#172744', 108, '#5c9947'],
  lavender: ['#eee6fe', '#bdacef', '#332052', 90, '#67825d'],
}
const outfit = { red: 'Chili', green: 'Moss', orange: 'Citrus', purple: 'Plum' }
const explain = {
  sunset: 'Golden hour',
  night: 'Moonlight',
  day: 'Daylight',
  pink: 'A rosy sky',
  blue: 'Blue skies',
  lavender: 'Lavender light',
  flowers: 'More flowers',
  breeze: 'A stronger breeze',
  still: 'Still air',
  meadow: 'Longer grass',
  birds: 'Swallows',
  butterflies: 'Butterflies',
  serif: 'Serif type',
  sans: 'Sans serif type',
  larger: 'Larger type',
  smaller: 'Smaller type',
}
function applyChange(doc, target, key, hill) {
  const env = doc.landscape
  if (skies[key]) {
    ;[env.paper, env.sky, env.ink, env.sun, env.grass] = skies[key]
    env.haze = key === 'sunset' ? 20 : 0
  } else if (key === 'serif' || key === 'sans') env.font = key === 'serif' ? 'Serif' : 'Sans'
  else if (key === 'larger' || key === 'smaller') env.typeSize = key === 'larger' ? 117 : 85
  else if (!hill) return
  else if (key === 'meadow') Object.assign(env, { height: 148, grass: '#52974e', density: 100 })
  else if (key === 'flowers') {
    env.flowers = 100
    for (let i = 0; i < 14 && doc.flowers.length < 32; i++)
      doc.flowers.push({
        kind: i % 7,
        x: 0.04 + 0.07 * i,
        depth: 0.23 + ((i * 0.17) % 0.62),
      })
  } else if (key === 'birds' || key === 'butterflies') env[key] = 3
  else if (key === 'breeze' || key === 'still') env.wind = key === 'still' ? 0 : 210
  else {
    const actor = roster(doc).find((a) => a.id === target || a.role === target)
    if (!actor) return
    const spec = (doc.residents[actor.id] ??= {})
    if (outfit[key]) {
      spec.look ??= residentLook(actor.role)
      spec.look.color = outfit[key]
      return actor.name + ' in ' + key
    }
    if (key === 'faster' || key === 'slower') {
      spec.speed = key === 'faster' ? 180 : 55
      return actor.name + ' at ' + spec.speed + '% speed'
    }
    if ((key === 'wave' || key === 'dance') && !['Boh Boh', 'Yuzu', 'Mitzi'].includes(actor.role)) {
      spec.sequence = [key === 'wave' ? 'wave' : 'groove']
      return actor.name + (key === 'wave' ? ' waving' : ' dancing')
    }
    return
  }
  return explain[key]
}
function visitProp(view, key, target) {
  if (!view.encounters?.visit) return { error: 'Try that on the hill once the neighbors arrive.' }
  if (target === 'none' || key === 'playRecord' || key === 'stopRecord')
    return view.encounters.visit(key)
  const cast = roster(view.doc)
  const person = cast.find((a) => a.id === target) || cast.find((a) => a.role === target)
  if (!person) return { error: target + ' isn’t on the hill.' }
  return view.encounters.visit(key, person.id)
}
function paint(view, doc) {
  const { paper, sky, ink, typeSize, font } = doc.landscape
  const root = document.documentElement.style
  root.setProperty('--paper', paper || '')
  root.setProperty('--hills-sky', sky || '')
  root.setProperty('--ink', ink || '')
  const style = document.getElementById('visit-styles')
  style.textContent =
    'main h1,main h2,main .occupation{' +
    (font === 'Serif'
      ? 'font-family:Pasture,serif!important;'
      : font === 'Sans'
        ? 'font-family:Body,sans-serif!important;'
        : '') +
    (typeSize ? 'zoom:' + typeSize / 100 : '') +
    '}' +
    (doc.landscape.haze
      ? '#art canvas{filter:contrast(' +
        (1 - doc.landscape.haze / 180) +
        ') brightness(' +
        (1 + doc.landscape.haze / 300) +
        ')}'
      : '')
  const old = view.doc
  view.doc = doc
  view.visiting = true
  view.refresh?.(old)
}
// Only build-time UI markup passes through this template. Visitor text and
// published answers are assigned to text nodes below.
function template(markup) {
  const t = document.createElement('template')
  t.innerHTML = markup
  return t.content.firstElementChild
}
// Desktop keeps the page interactive. On a phone the conversation becomes
// its own screen, with a same-document history entry for the Back gesture.
function navigation(button, container, input, onClose) {
  const narrow = matchMedia('(max-width: 959px)')
  const root = document.documentElement
  const back = container.querySelector('.ask-close')
  const page = document.querySelectorAll('body > :is(.skip, .main-head, main)')
  const viewport = window.visualViewport
  const entry = () => history.state?.visitorChat === performance.timeOrigin
  let savedY,
    pushed = false,
    returningToAsk = false

  function fitKeyboard() {
    if (!viewport || root.dataset.chat !== 'full' || viewport.scale !== 1) return
    container.style.height = viewport.height + 'px'
    container.style.top = viewport.offsetTop + 'px'
  }
  function layout() {
    const full = !container.hidden && narrow.matches
    if (container.hidden) delete root.dataset.chat
    else root.dataset.chat = full ? 'full' : 'side'
    back.setAttribute('aria-label', full ? 'Back to page' : 'Close chat')
    if (full && savedY === undefined) {
      savedY = window.scrollY
      for (const el of page) el.inert = true
      if (!entry()) history.pushState({ ...history.state, visitorChat: performance.timeOrigin }, '')
      pushed = true
      back.focus({ preventScroll: true })
      requestAnimationFrame(() => {
        if (root.dataset.chat === 'full' && document.activeElement === document.body)
          back.focus({ preventScroll: true })
      })
      fitKeyboard()
    } else if (!full && savedY !== undefined) {
      for (const el of page) el.inert = false
      container.style.removeProperty('height')
      container.style.removeProperty('top')
      window.scrollTo({ top: savedY, behavior: 'instant' })
      savedY = undefined
    }
  }
  function open() {
    returningToAsk = false
    container.inert = false
    container.hidden = false
    button.setAttribute('aria-expanded', 'true')
    layout()
    if (!narrow.matches) input.focus({ preventScroll: true })
  }
  function close(restoreFocus = true) {
    if (container.hidden) return
    onClose()
    container.inert = true
    container.hidden = true
    button.setAttribute('aria-expanded', 'false')
    layout()
    returningToAsk = pushed && restoreFocus
    if (restoreFocus) button.focus({ preventScroll: true })
    if (pushed && entry()) history.back()
    pushed = false
  }
  window.addEventListener('popstate', () => {
    if (entry() && container.hidden) open()
    else if (!entry() && pushed) close()
    if (returningToAsk && !entry()) {
      returningToAsk = false
      requestAnimationFrame(() => {
        if (container.hidden && (document.activeElement === document.body || document.activeElement?.matches(':target')))
          button.focus({ preventScroll: true })
      })
    }
  })
  viewport?.addEventListener('resize', fitKeyboard)
  viewport?.addEventListener('scroll', fitKeyboard)
  narrow.addEventListener('change', layout)
  button.onclick = () => (container.hidden ? open() : close())
  back.onclick = container.querySelector('.view-page').onclick = () => close()
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing) close()
  })
  document.addEventListener('showcase', (e) => {
    if (e.detail) close(false)
  })
  open()
}

export function openChat(button, view) {
  const base = structuredClone({ landscape: {}, flowers: [], residents: {}, ...view.doc })
  const edits = []
  const hill = !!document.querySelector('#art')
  const shell = template(chatMarkup)
  const container = shell.querySelector('#visitor-chat')
  const entries = { guide: template(guideMarkup), question: template(questionMarkup) }
  const style = document.createElement('style')
  style.id = 'visit-styles'
  document.head.append(style)
  button.setAttribute('aria-controls', container.id)
  document.body.append(shell)
  const $ = (selector) => container.querySelector(selector)
  const input = $('textarea'),
    send = $('form button'),
    actions = $('.visit-actions'),
    log = $('.conversation'),
    scroll = $('.ask-scroll')
  const suggestions = $('.follow-ups')
  const clear = $('.ask-clear')
  const status = $('.ask-status')
  const latest = $('.latest')
  let last = 'none',
    previousProp = '',
    pending,
    context = ''
  let following = true,
    lastTop = 0
  function bottom() {
    following = true
    scroll.scrollTop = scroll.scrollHeight
    lastTop = scroll.scrollTop
    latest.hidden = true
  }
  scroll.onscroll = () => {
    if (!scroll.clientHeight) return
    // A footer appearing or a keyboard opening can shrink the viewport
    // before ResizeObserver runs. Only an upward scroll opts out of following.
    if (scroll.scrollTop < lastTop) following = false
    if (scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 36) following = true
    lastTop = scroll.scrollTop
    latest.hidden = following
  }
  latest.onclick = () => {
    bottom()
    scroll.focus({ preventScroll: true })
  }
  new ResizeObserver(() => {
    if (following) bottom()
  }).observe(scroll)
  function composer() {
    send.disabled = !pending && !input.value.trim()
    input.style.height = 'auto'
    input.style.height = input.scrollHeight + 2 + 'px'
  }
  input.oninput = composer
  input.onkeydown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault()
      if (!pending) input.form.requestSubmit()
    }
  }
  function arrive(element) {
    const root = document.documentElement
    if (root.hasAttribute('data-paused') || (!following && element !== log.lastElementChild)) return
    const start = root.hasAttribute('data-keyboard') ? {} : { transform: 'translateY(6px)' }
    element.animate([{ opacity: 0, ...start }, { opacity: 1, transform: 'none' }], {
      duration: 170,
      easing: getComputedStyle(root).getPropertyValue('--ease-out').trim(),
    })
  }
  function say(text, from = 'guide', source, url) {
    suggestions.hidden = true
    clear.hidden = false
    const line = entries[from].cloneNode(true)
    line.querySelector('p').textContent = text
    const a = line.querySelector('a')
    if (url) {
      a.querySelector('span').textContent = source
      a.href = url
      a.hidden = false
    } else a?.remove()
    log.append(line)
    arrive(line)
    if (log.childElementCount > 40) log.firstChild.remove()
    if (following || from === 'question') bottom()
  }
  function askFromButton(text, topic) {
    const draft = input.value
    input.focus({ preventScroll: true })
    ask(text, topic)
    if (draft && draft !== text) {
      input.value = draft
      composer()
    }
  }
  function suggest(topic, previous) {
    suggestions.replaceChildren()
    for (const id of followUps(topic, previous)) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = answers[id].question
      button.onclick = () => askFromButton(button.textContent)
      suggestions.append(button)
    }
    suggestions.hidden = false
    arrive(suggestions)
    if (following) bottom()
  }
  function idle() {
    pending = null
    for (const button of log.querySelectorAll('.ask-retry')) button.disabled = false
    if (document.activeElement === send) input.focus({ preventScroll: true })
    delete send.dataset.busy
    send.setAttribute('aria-label', 'Send question')
    status.textContent = ''
    composer()
  }
  function retryButton(question, topic, fallbackAnswer) {
    const text = question.querySelector('p').textContent
    const retry = document.createElement('button')
    retry.type = 'button'
    retry.className = 'ask-retry'
    retry.innerHTML = fallbackAnswer ? '<span>Retry with AI</span>' : 'Stopped · <span>Retry</span>'
    retry.onclick = () => {
      if (pending) return
      question.remove()
      fallbackAnswer?.remove()
      askFromButton(text, topic)
    }
    return retry
  }
  function cancel(restore = false) {
    if (!pending) return
    const { controller, topic } = pending
    controller.abort()
    if (restore) {
      const question = log.lastElementChild
      question.querySelector('[data-slot=bubble]').append(retryButton(question, topic))
      if (!input.value) {
        input.value = question.querySelector('p').textContent
        input.select()
      }
      if (following) bottom()
    }
    idle()
  }
  clear.onclick = () => {
    cancel()
    status.textContent = ''
    log.replaceChildren()
    clear.hidden = suggestions.hidden = true
    $('.ideas').hidden = false
    input.value = context = previousProp = ''
    last = 'none'
    composer()
    following = true
    latest.hidden = true
    scroll.scrollTop = lastTop = 0
    arrive($('.ideas'))
    input.focus({ preventScroll: true })
  }
  function reset(all) {
    cancel()
    status.textContent = ''
    const entries = all ? edits.splice(0).reverse() : edits.splice(-1)
    for (const entry of entries) {
      for (const undo of entry.reverse.slice().reverse()) undo()
      previousProp = entry.previousProp
    }
    if (all) previousProp = ''
    if (all || entries.length) paint(view, structuredClone(all ? base : entries[0].doc))
    actions.hidden = !edits.length
    say(all ? 'Back to Niko’s version.' : entries.length ? 'Undone.' : 'There’s nothing to undo yet.')
  }
  actions.firstElementChild.onclick = () => reset(false)
  actions.lastElementChild.onclick = () => reset(true)
  async function ask(text, previous = context) {
    if (pending || !text) return
    if (document.activeElement === send || document.activeElement === document.body)
      input.focus({ preventScroll: true })
    status.textContent = ''
    input.value = ''
    composer()
    $('.ideas').hidden = true
    say(text, 'question')
    const match = interpret(text, last, previousProp, previous)
    if (match.refuse) {
      context = ''
      if (match.reason) say(match.reason)
      else say('I can only share public information or change this page temporarily.', 'guide', 'Contact Niko', '/contact')
      return suggest('unknown')
    }
    if (match.target !== 'none') last = match.target
    if (!match.changes.length) {
      const card = publishedProject(text, base)
      if (card) {
        context = ''
        return say(card[0], 'guide', card[1], card[2])
      }
    }
    const controller = new AbortController()
    pending = { controller, topic: previous }
    send.disabled = false
    send.dataset.busy = 'true'
    for (const button of log.querySelectorAll('.ask-retry')) button.disabled = true
    send.setAttribute('aria-label', 'Stop')
    try {
      let response
      let interrupted = false
      let fallback = ''
      const useAI = canAnswer(text, match, previous)
      if (useAI) {
        try {
          status.textContent = 'Looking that up…'
          bottom()
          const { signal } = controller
          const info = await (await fetch('/api/hill', { signal })).json()
          if (info.providers?.length && !signal.aborted) {
            const res = await fetch('/api/ask', {
              method: 'POST',
              signal,
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ prompt: text, previous: previous || undefined }),
            })
            if (res.ok) {
              const data = await res.json()
              if (validReply(data, answers)) response = data
            } else if (res.status === 429) {
              fallback = 'AI limit reached'
              const seconds = Number(res.headers.get('Retry-After'))
              if (seconds > 0 && seconds <= 86400) {
                const minutes = Math.ceil(seconds / 60)
                fallback += ' · Try again in ' + (minutes < 60 ? minutes + ' min' : Math.ceil(minutes / 60) + ' hr')
              }
            }
            if (!response && !fallback) fallback = 'AI unavailable'
          }
        } catch {
          interrupted = true
          fallback = 'Connection interrupted'
        }
      }
      if (controller.signal.aborted) return
      const { target, changes } = match
      if (changes.includes('reset') || changes.includes('undo'))
        return reset(changes.includes('reset'))
      if (!changes.length) {
        const topic = response?.topic ?? match.topic
        context = ['unknown', 'help', 'tools', 'sources', 'contact'].includes(topic) ? '' : topic
        const [answer, source, href] = reply(topic, base)
        const message = topic === 'unknown' && answer === 'I don’t know.'
          ? 'I don’t know that from Niko’s public notes. I can tell you about his work, projects or interests.'
          : response?.answer ?? answer
        say(message, 'guide', source, href)
        if (useAI && !response) {
          const label = document.createElement('small')
          label.className = 'from-notes'
          label.textContent = fallback ? fallback + ' · From Niko’s notes' : 'From Niko’s notes'
          const answerLine = log.lastElementChild
          answerLine.querySelector('p').after(label)
          if (interrupted) {
            const button = retryButton(answerLine.previousElementSibling, previous, answerLine)
            answerLine.querySelector('[data-slot=bubble]').append(button)
          }
        }
        return suggest(topic, previous)
      }
      const applied = [], issues = []
      const doc = structuredClone({ landscape: {}, flowers: [], residents: {}, ...view.doc })
      const entry = { doc: structuredClone(doc), previousProp, reverse: [] }
      for (const key of new Set(changes)) {
        if (controller.signal.aborted) break
        const prop = propActions.has(key) ? visitProp(view, key, target) : null
        if (prop?.error) {
          issues.push(prop.error)
          continue
        }
        const label = prop ? prop.label : applyChange(doc, target, key, hill)
        if (!label) continue
        if (!applied.length) {
          edits.push(entry)
          if (edits.length > 15) edits.shift()
          actions.hidden = false
          if (following) bottom()
        }
        applied.push(label)
        if (prop) {
          entry.reverse.push(prop.undo)
          previousProp = key.endsWith('Record') ? 'record' : key
        } else paint(view, structuredClone(doc))
      }
      if (applied.length || issues.length)
        say([applied.length ? applied.join(' · ') + '. Only on this page.' : '', ...issues].filter(Boolean).join(' '))
      else if (!controller.signal.aborted)
        say(
          'Try a sunset or larger type. Character changes work on the hill.',
          'guide',
          'Visit the hill',
          '/',
        )
    } finally {
      if (pending?.controller === controller) idle()
    }
  }
  for (const chip of container.querySelectorAll('.ideas button')) {
    const scope = chip.dataset.scene
    if (scope && scope !== (hill ? 'hill' : 'page')) chip.remove()
    else
      chip.onclick = () => askFromButton(chip.textContent.trim())
  }
  send.onclick = (e) => {
    if (pending) {
      e.preventDefault()
      cancel(true)
      input.focus({ preventScroll: true })
    }
  }
  $('form').onsubmit = (e) => {
    e.preventDefault()
    const text = input.value.trim()
    const question = log.lastElementChild
    const retry = question?.matches('.question') && question.querySelector('.ask-retry')
    if (retry && text === question.querySelector('p').textContent) retry.click()
    else ask(text)
  }
  navigation(button, container, input, () => cancel(true))
}
