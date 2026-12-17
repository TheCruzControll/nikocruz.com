import { startEdition } from './edition.mjs'

import './ui.css'
import './hints'
import './showcase.css'
import { setup } from './showcase.mjs'
import { kineticType } from './kinetic'
import { changes, meadowAccess, plantBorder, seeds } from './garden'
startEdition()
const select = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!

const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  ?.saveData
const live = !saveData && 'WebGL2RenderingContext' in window
function contactPage(clearing: HTMLElement) {
  changes.addEventListener('plant', () => {
    if (seeds.at(-1)?.source === 'border') clearing.classList.add('brushed')
  })
  const wave = kineticType(select<HTMLAnchorElement>('.address a'))
  if (live) {
    const canvas = select<HTMLCanvasElement>('#border')
    const keyHint = select('.field-key')
    // Tab order must not depend on WebGL setup, scrolling speed or the network.
    meadowAccess(canvas, true)
    function plantByKey() {
      if (canvas.tabIndex !== 0) return
      const color = plantBorder()
      keyHint.textContent = color[0].toUpperCase() + color.slice(1) + ' bloom · Enter for more'
    }
    canvas.onblur = () => {
      keyHint.textContent = 'Press Enter to grow flowers'
    }
    canvas.onkeydown = (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      if (!event.repeat) plantByKey()
    }
    canvas.onclick = (event) => {
      if (!event.detail) plantByKey()
    }
    // Anticipate navigation without loading a second scene on every visit.
    // A keyboard focus, a hover, or an approaching viewport can win the race.
    const contact = select('nav a[href="/contact"]')
    const intent = new AbortController()
    function prepare() {
      if (intent.signal.aborted) return
      intent.abort()
      observer.disconnect()
      clearing.classList.add('prepared')
      import('./clearing')
        .then(({ mount }) => mount(clearing))
        .catch(() => {
          clearing.classList.remove('live')
          meadowAccess(canvas, false)
        })
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        // On tall phones the margin alone can reach Contact at page load.
        // Let that first screen finish before building a second WebGL context.
        if (scrollY > 0 || entry.boundingClientRect.top < innerHeight) prepare()
        else
          window.addEventListener('scroll', prepare, {
            once: true,
            passive: true,
            signal: intent.signal,
          })
      },
      { rootMargin: '440px' },
    )
    for (const event of ['pointerenter', 'focus', 'pointerdown'])
      contact.addEventListener(event, prepare, { signal: intent.signal, passive: true })
    clearing.addEventListener('focusin', prepare, { signal: intent.signal })
    observer.observe(clearing)
  } else {
    clearing.classList.add('prepared')
  }
  const copy = select<HTMLButtonElement>('#copy')
  const status = select('#copy span')
  const copyResult = select('#copy-result')
  let reset = 0
  copy.hidden = false
  copy.onclick = async (event) => {
    const address = select('.address a')
    try {
      await navigator.clipboard.writeText(address.textContent!.trim())
      status.textContent = 'Copied!'
      copyResult.classList.add('sr')
      copyResult.textContent = 'Email address copied.'
      if (event.detail) {
        wave(1)
        changes.dispatchEvent(new Event('copy'))
      }
    } catch {
      const range = document.createRange()
      range.selectNodeContents(address)
      const selection = window.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
      status.textContent = 'Selected'
      copyResult.classList.remove('sr')
      copyResult.textContent = 'Email address selected. Use your device’s copy command.'
    }
    copy.classList.add('copied')
    clearTimeout(reset)
    reset = window.setTimeout(() => {
      status.textContent = 'Copy'
      copyResult.classList.add('sr')
      copyResult.textContent = ''
      copy.classList.remove('copied')
    }, copyResult.classList.contains('sr') ? 2100 : 5100)
  }
}
const clearing = select('.clearing')
if (clearing) contactPage(clearing)
const host = select('#art')
if (host && live) {
  // Fetch both in parallel so the grass can respond while the models load.
  const hill = import('./valley').then(({ mount }) => mount(host))
  Promise.all([hill, import('./guys/scene.mjs')])
    .then(([addResidents, { meet }]) => addResidents(meet))
    .catch(() => host.classList.add('no-cast'))
}
setup()
