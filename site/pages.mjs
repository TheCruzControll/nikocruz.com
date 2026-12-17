import { tsImport } from 'tsx/esm/api'
import { projects } from '../src/owner/cards.mjs'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { files } from './routes.mjs'
import { stories } from './stories.mjs'

const fragment = (key) => readFileSync('site/' + key + '.html', 'utf8')
const names = {
  404: 'Page not found',
  index: 'Software engineer',
  projects: 'Projects',
  playground: 'Playground',
  about: 'About',
  contact: 'Contact',
  letters: 'Grass Letters',
  'projects/little-guy-studio': 'Little Guy Studio',
  'projects/nikocruz': 'Making nikocruz.com',
  'projects/performance-coach': 'Performance Coach',
  'playground/grass-letters': 'Grass Letters',
  'playground/little-guy-studio': 'Little Guy Studio',
}
const description =
  'I’m Niko Cruz, a software engineer at Postman, previously at Meta and Blend. I build interfaces and interactive 3D scenes for the web.'
const hobbies = 'Outside work, I run and train Muay Thai.'
const bio = `${description} ${hobbies}`
const pages = {
  404: [
    'Page not found.',
    'I couldn’t find that page. You can head back to the hill or visit the Playground.',
  ],
  playground: [
    'My experimental canvas.',
    'I use code to play with light, color and movement. Some days I’m chasing the afternoon light on the East Bay hills. Other days I’m trying to make a little guy look shy.',
  ],
  projects: [
    'A few things I’ve built.',
    'I kept the sketches, the versions I scrapped and the decisions that shaped the final pieces.',
  ],
  about: [
    'Hi, I’m Niko.',
    `I’m a software engineer at Postman, previously at Meta and Blend. I build interfaces and interactive 3D scenes for the web. ${hobbies}`,
  ],
  contact: [
    'Say hello.',
    'Have a project in mind or a question about something I made? I’d love to hear from you.',
  ],
  'projects/little-guy-studio': [
    'Little Guy Studio',
    'I made a tiny version of myself for this site. Then I wanted to see who you’d put next to me.',
  ],
  'projects/nikocruz': [
    'Making nikocruz.com',
    'I grew up in Union City, California. I wanted the first thing you see here to feel like the East Bay hills.',
  ],
  'projects/performance-coach': [
    'Performance Coach',
    'I built a training log that can answer a question my spreadsheets couldn’t. How much should I change when my legs are tired?',
  ],
}
const index = ['projects', 'playground', 'about', 'contact']
const expand = `<span class="expand"><svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6m0 6 7-7"/></svg></span>`
function still(key, alt, priority = false) {
  const url = `/work/${key}.webp`
  const image = readFileSync('public' + url)
  // These stills are simple lossy WebP. The VP8 key frame stores its 14-bit dimensions after the sync code.
  if (image.toString('ascii', 12, 16) !== 'VP8 ' || image.readUIntBE(23, 3) !== 0x9d012a)
    throw Error(`Export ${key} as a non-animated, opaque WebP`)
  const width = image.readUInt16LE(26) & 0x3fff
  const height = image.readUInt16LE(28) & 0x3fff
  const thumb = `/work/small/${key}.webp`
  const sources = existsSync('public' + thumb)
    ? `srcset="${thumb} 688w, ${url} ${width}w" sizes="auto, (max-width: 760px) 92vw, 62vw"`
    : ''
  return `<img width="${width}" height="${height}" style="--image-ratio:${width}/${height}" src="${url}" alt="${alt}" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'} ${sources}>`
}
function shot(key, alt, extra = '') {
  return `<button data-window data-zoom ${extra} aria-label="Enlarge image of ${alt}">${still(key, alt)}${expand}</button>`
}
function play(key, priority = false) {
  const p = projects[key]
  return `<a data-window aria-label="Open ${p.name} full screen" data-experiment="${key}" href="/playground/${p.link}">${still(p.image, p.alt, priority)}${key === 'studio' ? '<span class="open-studio">Open Studio ↗</span>' : expand}</a>`
}
const studioLink = `<a class="text-link" href="/playground/little-guy-studio" data-experiment="studio">Try it <span aria-hidden="true">↗</span></a>`
function card(key, lab = false, list = false) {
  const p = projects[key]
  const target = lab ? `href="/playground/${p.link}" data-experiment="${key}"` : `href="/projects/${p.case}"`
  const preview = p.link ? play(key, list && key === 'studio') : shot(p.image, p.alt)
  const details = `<div class="under"><div><h2><a ${target}>${p.name}</a></h2><p>${p.hint}</p></div>
  ${lab ? '' : `<div class="related">${key === 'coach' ? coachLink : key === 'studio' ? studioLink : ''}<a class="text-link" href="/projects/${p.case}">Read case study <span aria-hidden="true">→</span></a></div>`}</div>`
  return `<section id="${key}" tabindex="-1" class="example-work">${list ? details + preview : preview + details}</section>`
}
const later = 'Curious about an earlier project? Ask me about Boris, my Discord card game, or Dungeon Masters, a shooter I built on my own.'
function selection(lab) {
  const keys = lab ? ['studio', 'letters'] : ['studio', 'home', 'coach']
  return `<div class="collection grid"><aside data-index aria-label="${lab ? 'Experiments' : 'Projects'}">${keys.map((k) => `<a href="#${k}">${projects[k].name}</a>`).join('')}</aside><div class="items">${keys.map((k) => card(k, lab, true)).join('')}${lab ? '' : `<p class="endnote">${later}</p>`}</div></div>`
}
function intro(route) {
  const [title, description] = pages[route]
  const sub = route === '404'
    ? description.replace('Playground', '<a class="hill-link" href="/playground">Playground</a>')
    : description
  return `<div class="opening grid"><div class="lead"><span class="eyebrow">${route === '404' ? '404' : names[route.split('/')[0]]}</span><h1>${title}</h1><p>${sub}</p>
 ${route === 'about' ? `<p>On the <a class="hill-link" href="/">homepage</a>, I’m the one in denim. Boh Boh the calico and Yuzu the tabby are my cats.</p><a class="text-link" href="/contact">Say hello →</a>` : ''}

 ${route === '404' ? '<a class="text-link" href="/">Back to the hill →</a>' : ''}</div><div aria-hidden="true" class="crop"></div></div>`
}
const coachLink = '<a class="text-link" href="https://github.com/TheCruzControll/performance-coach#performance-coach">Read the project on GitHub ↗</a>'
function story(key) {
  const pic = projects[key]
  return `<article class="case"><div class="finished">${pic.link ? play(key, true) : shot(pic.image, pic.alt)}
 <div class="under">${key === 'coach' ? coachLink : key === 'studio' ? studioLink : '<a class="text-link" href="/">Visit the homepage →</a>'}</div></div>
 ${(stories[key] || []).map(([title, body, figures, mode], i) => `<section class="chapter grid" id="chapter-${i + 1}"><div class="note"><h2>${title}</h2><p>${body}</p></div><div class="plates ${mode || ''}">${figures.map(([file, alt, caption]) => `<figure>${shot(file, alt)}<figcaption>${caption}</figcaption></figure>`).join('')}</div></section>`).join('')}
 <div class="outro">${key === 'coach' ? coachLink : key === 'studio' ? studioLink : '<a class="text-link" href="/playground/grass-letters" data-experiment="letters">Play with Grass Letters ↗</a>'}<a class="text-link" href="/projects">All projects →</a></div></article>`
}
function main(path) {
  const contact = fragment('contact')
  if (path === 'index')
    return (
      fragment('hero') +
      `<div class="home-body">
 <section class="grid home-bio" id="introduction" tabindex="-1"><h2>About</h2><p>${bio.replace('Postman', '<a href="https://www.postman.com/">Postman</a>')}</p></section>
 <section class="picks"><h2>Selected projects</h2><div class="pairing">${card('studio')}${card('home')}${card('coach')}</div><p class="endnote">${later}</p></section></div>` +
      contact
    )
  if (path === 'letters') return fragment('letters')
  if (path === 'contact')
    return contact
      .replace(
        '<h2 id="hello" class="salute">Say hello</h2>',
        `<span class="eyebrow">Contact</span><h1 id="hello">Say hello.</h1><p class="contact-intro">${pages.contact[1]}</p>`,
      )
      .replace('href="#top"', 'href="#main"')
  if (path === 'about' || path === '404') return intro(path)
  if (path.includes('projects/'))
    return intro(path) + story(Object.keys(projects).find(key => path === 'projects/' + projects[key].case))
  const lab = path.startsWith('playground')
  return intro(lab ? 'playground' : 'projects') + selection(lab)
}
for (const file of files) {
  const path = file.slice(0, -5)
  const section = path.split('/')[0]
  const frame = section === 'letters'
  const url = 'https://nikocruz.com/' + (path === 'index' ? '' : path)
  const title = path === 'index' ? 'Niko Cruz — Software engineer' : names[path] + ' · Niko Cruz'
  const summary = pages[path]?.[1] || description
  const links = index.map((key) => {
    const current = key === section
    const line = current ? '<span class="section-line" aria-hidden="true"></span>' : ''
    return `<a href="/${key}"${current ? ' aria-current="page"' : ''}>${names[key]}${line}</a>`
  })
  const nav = `<header class="main-head"><a class="mark" aria-label="Niko Cruz, home" href="/"><img src="/bloom.svg" width="44" height="44" alt=""><span>Niko Cruz</span></a>
 <nav aria-label="Main">${links.join('')}</nav>
 ${['index', 'contact'].includes(section) ? fragment('wind') : ''}</header>`
  // Opt in before external styles load so a fast Back can capture both pages.
  const transition = frame ? '' : '<style>@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style>'
  const content = `<!doctype html>
<html lang="en" class="${frame ? '' : 'sans'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>${transition}
<meta name="theme-color" content="#f8f8f4"><meta name="description" content="${summary}">
${path === '404' ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`}<link rel="icon" href="/bloom.svg" type="image/svg+xml">
<meta property="og:title" content="${title}"><meta property="og:type" content="website"><meta property="og:url" content="${url}">
<meta property="og:description" content="${summary}"><meta property="og:image" content="https://nikocruz.com/art/share.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="/src/assets/meadow-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/src/style.css">
${frame ? '<meta name="robots" content="noindex">' : '<link rel="stylesheet" href="/src/hills.css"><link rel="stylesheet" href="/src/guys/meet.css"><link rel="stylesheet" href="/src/pages.css">'}
</head>
<body class="page-${section}" data-base-title="Playground · Niko Cruz">
${frame ? '' : (section === 'index' ? '<a href="#introduction" class="skip">Skip to About</a>' : '<a href="#main" class="skip">Skip to content</a>') + nav}
<main id="main" tabindex="-1">${main(path)}</main>
<script type="module" src="/src/${frame ? 'letters-page' : 'site'}.ts"></script>
</body></html>`
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
}

writeFileSync('edit.html', fragment('edit'))

// Render the shadcn controls once. The browser loads only static markup and
// each feature's existing handlers, with the chat still split out on demand.
const { templates } = await tsImport('./ui.tsx', import.meta.url)
mkdirSync('site/generated', { recursive: true })
for (const [name, html] of Object.entries(templates)) {
  writeFileSync('site/generated/' + name + '.html', html)
}
