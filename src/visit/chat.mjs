import './chat.css'
import { interpret, validIntent } from './guide.mjs'
import { passage } from './reading.mjs'
import { reply } from './replies.mjs'
import { roster } from '../guys/roster.mjs'
import { starter, names } from '../guys/kit.mjs'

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
        size: 1.3,
      })
  } else if (key === 'birds' || key === 'butterflies') env[key] = 3
  else if (key === 'breeze' || key === 'still') env.wind = key === 'still' ? 0 : 210
  else {
    const actor = roster(doc).find((a) => a.id === target || a.role === target)
    if (!actor) return
    const spec = (doc.residents[actor.id] ??= {})
    if (outfit[key]) {
      spec.look ??= starter(names.indexOf(actor.role))
      spec.look.color = outfit[key]
      return actor.name + ' in ' + key
    }
    if (key === 'faster' || key === 'slower') {
      spec.speed = key === 'faster' ? 180 : 55
      return actor.name + ' at ' + spec.speed + '% speed'
    }
    if ((key === 'wave' || key === 'dance') && !['Boh Boh', 'Yuzu'].includes(actor.role)) {
      spec.sequence = [key === 'wave' ? 'wave' : 'groove']
      return actor.name + (key === 'wave' ? ' waving' : ' dancing')
    }
    return
  }
  return explain[key]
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
export function openChat(button, view) {
  const base = structuredClone({ landscape: {}, flowers: [], residents: {}, ...view.doc })
  const history = []
  const hill = !!document.querySelector('#art')
  const container = document.createElement('section')
  const style = document.createElement('style')
  style.id = 'visit-styles'
  document.head.append(style)
  container.id = 'visitor-chat'
  container.setAttribute('aria-label', 'Portfolio guide')
  button.setAttribute('aria-controls', container.id)
  container.innerHTML = `<div class="ask-head"><img src="/bloom.svg" alt="" width="25" height="25"><strong>Ask about Niko</strong><button class="ask-close" aria-label="Close chat">×</button></div>
    <div class="ask-scroll">
      <p class="intro">Curious about Niko’s work? You can also change the look of this page. It resets when you reload.</p>
      <div class="ideas"></div>
      <div class="conversation" role="log" aria-live="polite" aria-relevant="additions"></div>
    </div>
    <div class="visit-actions" hidden><button>Undo</button><button>Reset page</button></div>
    <form><input type="text" placeholder="Ask or change something…" aria-label="Your question or change" maxlength="260" autocomplete="off" required><button aria-label="Send question">↑</button></form>
    <label class="online"><input type="checkbox"> Ask AI for help with more questions</label>
    <small hidden>Unmatched questions go to OpenAI or Anthropic. Avoid personal details.</small>`
  document.body.append(container)
  const $ = (selector) => container.querySelector(selector)
  const input = $('form input'),
    send = $('form button'),
    actions = $('.visit-actions'),
    log = $('.conversation'),
    scroll = $('.ask-scroll')
  const online = $('.online input')
  let last = 'none',
    pending,
    context = ''
  online.onchange = () => ($('small').hidden = !online.checked)
  function toggle(open) {
    container.hidden = !open
    button.setAttribute('aria-expanded', String(open))
    if (open) input.focus({ preventScroll: true })
    else {
      pending?.abort()
      button.focus({ preventScroll: true })
    }
  }
  function say(text, from = 'guide', source, url) {
    const line = document.createElement('p')
    line.className = from
    line.textContent = text
    if (url) {
      const a = document.createElement('a')
      a.textContent = source + ' ↗'
      a.href = url
      line.append(a)
    }
    log.append(line)
    if (log.childElementCount > 40) log.firstChild.remove()
    scroll.scrollTop = scroll.scrollHeight
  }
  function reset(all) {
    pending?.abort()
    const doc = all ? base : history.pop()
    if (all) history.length = 0
    if (doc) paint(view, structuredClone(doc))
    actions.hidden = !history.length
    say(all ? 'Back to Niko’s version.' : doc ? 'Undone.' : 'There’s nothing to undo yet.')
  }
  actions.firstElementChild.onclick = () => reset(false)
  actions.lastElementChild.onclick = () => reset(true)
  async function ask(text) {
    if (pending || !text) return
    input.value = ''
    $('.ideas').hidden = true
    say(text, 'question')
    const match = interpret(text, last)
    if (match.refuse)
      return say(
        'I can only share public information and make temporary visual changes.',
        'guide',
        'Contact Niko',
        '/contact',
      )
    if (match.target !== 'none') last = match.target
    const card = Object.values(base.lists || {})
      .flat()
      .find(
        (row) => !row.hidden && row.title && text.toLowerCase().includes(row.title.toLowerCase()),
      )
    if (card?.description && !match.changes.length)
      return say(card.description, 'guide', card.title, card.link || '/projects')
    if (!match.changes.length) {
      const article = passage(text, base, context)
      if (article) {
        context = article[2].includes('studio') ? 'studio' : 'home'
        return say(article[0], 'guide', article[1], article[2])
      }
      if (match.topic === 'studio') context = 'studio'
      if (match.topic === 'design') context = 'home'
      if (
        context &&
        /^(what about|how did|tell me more|why|how was|more|and how)/i.test(text) &&
        match.topic === 'unknown'
      ) {
        const item = passage(
          context === 'studio' ? 'Why make the studio?' : 'East Bay',
          base,
          context,
        )
        if (item) return say(item[0], 'guide', item[1], item[2])
      }
    }
    const controller = (pending = new AbortController())
    send.textContent = '■'
    send.setAttribute('aria-label', 'Stop')
    let intent = match
    try {
      if (online.checked && match.topic === 'unknown' && !match.changes.length) {
        try {
          const { signal } = controller
          const info = await (await fetch('/api/hill', { signal })).json()
          if (info.providers?.length) {
            const res = await fetch('/api/ask', {
              method: 'POST',
              signal,
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ prompt: text }),
            })
            if (res.ok) {
              const result = await res.json()
              if (validIntent(result)) intent = result
            }
          }
        } catch {
          /* The local guide still works when inference is unavailable. */
        }
      }
      if (controller.signal.aborted) return
      const { target, topic, changes } = intent
      if (target !== 'none') last = target
      if (changes.includes('reset') || changes.includes('undo'))
        return reset(changes.includes('reset'))
      if (!changes.length) {
        const [answer, source, href] = reply(topic, base)
        return say(answer, 'guide', source, href)
      }
      const applied = []
      const previous = structuredClone(view.doc)
      const doc = structuredClone({ landscape: {}, flowers: [], residents: {}, ...view.doc })
      for (const key of new Set(changes)) {
        if (controller.signal.aborted) break
        const label = applyChange(doc, target, key, hill)
        if (!label) continue
        if (!applied.length) {
          history.push({ landscape: {}, flowers: [], residents: {}, ...previous })
          if (history.length > 15) history.shift()
          actions.hidden = false
        }
        applied.push(label)
        paint(view, structuredClone(doc))
        if (changes.length > 1) await new Promise((resolve) => setTimeout(resolve, 240))
      }
      if (applied.length) say(applied.join(' · ') + '. Only on this page.')
      else if (!controller.signal.aborted)
        say(
          'Try a sunset or larger type. Character changes work on the hill.',
          'guide',
          'Visit the hill',
          '/',
        )
    } finally {
      pending = null
      send.textContent = '↑'
      send.setAttribute('aria-label', 'Send question')
    }
  }
  for (const example of [
    'Where has Niko worked?',
    hill ? 'Who are the cats?' : 'What is Little Guy Studio?',
    hill ? 'Make it sunset' : 'Try a lavender sky',
    hill ? 'Make the DJ wave' : 'Use serif type',
  ]) {
    const chip = document.createElement('button')
    chip.textContent = example
    chip.onclick = () => ask(example)
    $('.ideas').append(chip)
  }
  send.onclick = (e) => {
    if (pending) {
      e.preventDefault()
      pending.abort()
    }
  }
  $('form').onsubmit = (e) => {
    e.preventDefault()
    ask(input.value.trim())
  }
  button.onclick = () => toggle(container.hidden)
  $('.ask-close').onclick = () => toggle(false)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !container.hidden) toggle(false)
  })
  document.addEventListener('showcase', (e) => {
    if (e.detail) {
      container.hidden = true
      button.setAttribute('aria-expanded', 'false')
    }
  })
  toggle(true)
}
