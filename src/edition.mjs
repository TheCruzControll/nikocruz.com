import toolsMarkup from '../site/generated/tools.html?raw'
import { watchOwner } from './owner/edit-link.mjs'

// The public page receives a single immutable release. Only the same-origin editor
// parent provides a working draft, and it is never written to guest Studio storage.
/** @typedef {{landscape?:Record<string,any>,flowers?:{kind:number,x:number,depth:number,size?:number}[]}} Edition */
/** @type {{doc:Edition, editing:boolean, visiting?:boolean, point:null|((x:number,y:number)=>{x:number,depth:number}), refresh:null|((doc:Edition)=>void),audition:object|null}} */
export const view = { doc: {}, editing: false, refresh: null, point: null, audition: null }
export function startEdition() {
  let editor
  if (
    window !== parent &&
    window.frameElement?.id === 'artboard' &&
    parent.location.pathname === '/edit'
  )
    editor = parent.nikoEditor
  const release = document.getElementById('edition')
  const header = document.querySelector('.main-head')
  if (!editor && window === parent && header) {
    header.insertAdjacentHTML('beforeend', toolsMarkup)
    const tools = header.querySelector('.page-tools')
    if (!document.body.classList.contains('page-404')) watchOwner(tools)
    const link = tools.querySelector('#ask-niko')
    const chat = () => import('./visit/chat.mjs')
    const prepare = () => chat().catch(() => {})
    for (const type of ['pointerenter', 'focus', 'pointerdown'])
      link.addEventListener(type, prepare, { once: true })
    link.onclick = async () => {
      link.disabled = true
      link.setAttribute('aria-busy', 'true')
      try {
        ;(await chat()).openChat(link, view)
      } catch {
        link.title = 'Could not open. Try again.'
      } finally {
        link.removeAttribute('aria-busy')
        link.disabled = false
      }
    }
  }
  if (!editor && !release) return
  const fields = []
  const all = (s) => Array.from(document.querySelectorAll(s))
  const page = location.pathname.replace(/^\//, '').replaceAll('/', '-') || 'home'
  const field = (el, id, label, kind = 'text') => {
    if (!el) return
    const url = kind === 'url'
    const base = url ? el.getAttribute('href') : el.textContent.trim()
    const original = el.cloneNode(true)
    if (editor) el.dataset.copy = id
    fields.push({
      id,
      label,
      base,
      kind,
      el,
      update(value) {
        if (url) {
          el.setAttribute('href', value || base)
          return
        }
        if (value === undefined) {
          if (el.dataset.changed)
            el.replaceChildren(...Array.from(original.childNodes, (n) => n.cloneNode(true)))
          delete el.dataset.changed
        } else if (value !== el.textContent) {
          el.textContent = value
          el.dataset.changed = 'true'
        }
        if (id === 'email') el.href = 'mailto:' + (value ?? base)
        if (id === 'role')
          el.parentElement.setAttribute('aria-label', (value ?? base) + ', scatter seeds')
      },
    })
  }
  const one = (s, ...args) => field(document.querySelector(s), ...args)
  one('#title', 'name', 'Name')
  one('.occupation span', 'role', 'Occupation')
  one('.mark span', 'logo', 'Site name')
  one('.home-bio h2', 'bioTitle', 'About heading')
  one('.home-bio p', 'bio', 'Short bio', 'area')
  one('.picks > h2', 'projectsTitle', 'Projects heading')
  one('.endnote', 'endnote', 'Projects note', 'area')
  one('#hello', 'salute', 'Contact heading')
  one('.address a', 'email', 'Contact email', 'email')
  one('.contact-intro', 'contactText', 'Introduction', 'area')
  one('.lead h1', page + '.headline', 'Heading')
  all('.lead p').forEach((el, i) =>
    field(el, page + '.intro' + i, i ? 'More about me' : 'Introduction', 'area'),
  )
  all('.chapter').forEach((section, i) => {
    const id = page + '.chapter' + i
    field(section.querySelector('h2'), id + '.title', 'Section ' + (i + 1))
    field(section.querySelector('p'), id + '.body', 'Paragraph ' + (i + 1), 'area')
    section
      .querySelectorAll('figcaption')
      .forEach((el, j) =>
        field(el, id + '.caption' + j, 'Caption ' + (i + 1) + '.' + (j + 1), 'area'),
      )
  })
  all('.lead a, .note a, .home-bio a, .outro a, #contact footer a[href^=https]').forEach(
    (el, i) => {
      if (!el.dataset.experiment)
        field(el, page + '.link' + i + '.url', 'Link · ' + el.textContent, 'url')
    },
  )
  const container = document.querySelector('.pairing,.items')
  const aside = document.querySelector('[data-index]')
  const collection = page.startsWith('playground') ? 'playground' : 'projects'
  const templates = new Map(all('.example-work').map((el) => [el.id, el.cloneNode(true)]))
  const css = document.createElement('style')
  document.head.append(css)
  let lastList
  function renderCards(doc) {
    if (!container) return
    const rows = doc.lists[collection]
    if (JSON.stringify(rows) === lastList) return
    lastList = JSON.stringify(rows)
    container.querySelectorAll('.example-work').forEach((el) => el.remove())
    aside?.replaceChildren()
    for (const item of rows || Array.from(templates.keys(), (id) => ({ id }))) {
      if (item.hidden) continue
      const node = templates.get(item.id)?.cloneNode(true) || document.createElement('section')
      if (!node.id) {
        node.id = item.id
        node.className = 'example-work'
        node.tabIndex = -1
        node.innerHTML =
          '<a data-window><img loading="lazy" width="1200" height="800" alt=""></a><div class="under"><div><h2><a></a></h2><p></p></div><div class="related"><a class="text-link">Visit ↗</a></div></div>'
      }
      const heading = node.querySelector('h2 a')
      if (item.title) heading.textContent = item.title
      if (item.description != null) node.querySelector('p').textContent = item.description
      const title = heading.textContent
      const image = node.querySelector('img')
      if (item.image) {
        image.removeAttribute('srcset')
        image.src = /^[a-z]+$/.test(item.image)
          ? '/work/' + item.image + '.webp'
          : '/api/pictures/' + item.image
        image.style.objectFit = 'cover'
      }
      if (item.alt || item.image) image.alt = item.alt || title
      if (item.link) {
        heading.removeAttribute('data-experiment')
        heading.href = item.link
        const open = node.querySelector('[data-window]')
        const anchor = document.createElement('a')
        anchor.setAttribute('data-window', '')
        anchor.href = item.link
        anchor.setAttribute('aria-label', 'Visit ' + title)
        anchor.append(image)
        open.replaceWith(anchor)
        node.querySelectorAll('.related a').forEach((a, i) => {
          if (i) {
            a.remove()
            return
          }
          a.removeAttribute('data-experiment')
          a.href = item.link
          a.textContent = 'Visit ↗'
        })
      }
      if (aside) {
        const a = document.createElement('a')
        a.href = '#' + item.id
        a.textContent = title
        aside.append(a)
      }
      container.insertBefore(node, container.querySelector('.endnote'))
    }
  }
  function apply(doc, editing = false) {
    const before = view.doc
    view.doc = doc
    view.editing = editing
    for (const f of fields) if (before.text?.[f.id] !== doc.text[f.id]) f.update(doc.text[f.id])
    renderCards(doc)
    for (const el of all('.picks,#introduction,#contact,.main-head nav a')) {
      const id = el.matches('a')
        ? el.pathname.slice(1).replace(/^contact$/, 'contact-page')
        : el.id || 'picks'
      el.hidden = doc.hidden.includes(id) && !(page === 'contact' && id === 'contact')
    }
    const settings = doc.landscape
    const { paper, ink, sky, haze, font, typeSize } = settings
    const style = document.documentElement.style
    style.setProperty('--paper', paper || '')
    style.setProperty('--ink', ink || '')
    style.setProperty('--hills-sky', sky || '')
    const family =
      font === 'Serif' ? 'Pasture, Georgia, serif' : font === 'Sans' ? 'Body, sans-serif' : ''
    css.textContent =
      (family ? 'main h1,main h2,main .occupation{font-family:' + family + '!important}' : '') +
      (typeSize ? 'main h1,main h2{zoom:' + typeSize / 100 + '}' : '') +
      (haze
        ? '#art canvas{filter:contrast(' +
          (1 - haze / 180) +
          ') brightness(' +
          (1 + haze / 300) +
          ')}'
        : '') +
      (editing
        ? '[data-guy]{touch-action:none;cursor:move!important}.speech{visibility:hidden!important} [data-copy]:hover,.example-work:hover{outline:2px solid #ef6326;outline-offset:4px;cursor:pointer} [data-guy][data-focus]{outline:2px dashed #ee6421!important;outline-offset:4px;border-radius:38%} #top #art{cursor:crosshair}'
        : '')
    view.refresh?.(before)
  }
  if (editor) editor.connect({ apply, fields, view, collection, document })
  else apply(JSON.parse(release.textContent))
}
