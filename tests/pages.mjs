#!/usr/bin/env node
// Browser checks for the portfolio's pages and showcase layer (src/showcase.mjs, src/showcase.css).
// Run npm run build, then npm run preview in another terminal. The local
// Worker serves both the pages and /api/hill, which the home and Studio pages read.
//
//   BASE=http://127.0.0.1:8787 node tests/pages.mjs                  Chrome channel "chrome", --enable-gpu
//   ENGINE=webkit BASE=http://127.0.0.1:8787 node tests/pages.mjs    installed WebKit, as in lab/webkit.mjs
//
// Safety: BASE must be loopback. Only same-origin GET and HEAD requests leave the browser; everything
// else is aborted. No external link is clicked. mailto links are checked by attribute only.

import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { after, describe, it } from 'node:test'

const BASE = new URL(process.env.BASE ?? 'http://127.0.0.1:8787')
if (!['127.0.0.1', 'localhost', '[::1]'].includes(BASE.hostname)) {
  throw new Error(`BASE must be a loopback address, got ${BASE.origin}`)
}

const ENGINE = process.env.ENGINE ?? 'chrome'
const browser =
  ENGINE === 'webkit'
    ? await webkit.launch()
    : await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
after(() => browser.close())

const DESKTOP = { width: 1440, height: 900, touch: false }
const PHONE = { width: 390, height: 844, touch: true }
const LANDSCAPE = { width: 844, height: 390, touch: true }
const label = (vp) => `${vp.width}x${vp.height} ${vp.touch ? 'touch' : 'mouse'}`

const EMAIL = 'hi@nikocruz.com'
const STUDIO = '/playground/little-guy-studio'
const LETTERS = '/playground/grass-letters'
const NAV = ['/projects', '/playground', '/about', '/contact']

const PAGES = [
  { path: '/', title: /Niko Cruz/, active: null },
  { path: '/projects', title: /Niko Cruz/, active: '/projects' },
  { path: '/playground', title: /Niko Cruz|Playground/, active: '/playground' },
  { path: '/about', title: /Niko Cruz/, active: '/about' },
  { path: '/contact', title: /Niko Cruz/, active: '/contact' },
  { path: '/projects/little-guy-studio', title: /Niko Cruz|Little Guy Studio/, active: '/projects' },
  { path: '/projects/nikocruz', title: /Niko Cruz/, active: '/projects' },
  { path: '/projects/performance-coach', title: /Performance Coach · Niko Cruz/, active: '/projects' },
  { path: STUDIO, title: /Little Guy Studio · Playground/, active: '/playground' },
  { path: LETTERS, title: /Grass Letters · Playground/, active: '/playground' },
]

// ---------- Harness ----------

const press = (locator, vp) => (vp.touch ? locator.tap() : locator.click())
const pathOf = async (page) => new URL(page.url()).pathname
const dialogOpen = (page) => page.evaluate(() => document.querySelector('dialog.showcase')?.open === true)
const lightboxOpen = (page) =>
  page.evaluate(() => document.querySelector('dialog.showcase-lightbox')?.open === true)
const focusInDialog = (page) => page.evaluate(() => !!document.activeElement?.closest('dialog.showcase'))
const closedTo = (page, path) => async () => !(await dialogOpen(page)) && (await pathOf(page)) === path
const clean = (errors) => assert.deepEqual(errors, [], 'client runtime errors')

async function until(check, label, timeout = 6000) {
  const end = Date.now() + timeout
  let value
  do {
    value = await check()
    if (value) return value
    await new Promise((resolve) => setTimeout(resolve, 60))
  } while (Date.now() < end)
  assert.fail(`timed out waiting for ${label} (last value: ${JSON.stringify(value)})`)
}

async function open(page, path) {
  await page.goto(BASE.origin + path, { waitUntil: 'load' })
  // JS-off pages cannot evaluate; there is nothing to wait for then.
  await page.evaluate(() => document.fonts?.ready).catch(() => {})
}

async function allowSameOriginOnly(route) {
  const request = route.request()
  const url = new URL(request.url())
  if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue()
  const local = url.origin === BASE.origin && ['GET', 'HEAD'].includes(request.method())
  return local ? route.continue() : route.abort()
}

// Surfaces runtime errors from the site. Blocked third-party requests are expected and ignored.
function watchErrors(page) {
  const errors = []
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() !== 'error') return
    const source = message.location().url
    const blocked = /ERR_FAILED|ERR_ABORTED/.test(message.text())
    if (source ? source.startsWith(BASE.origin) : !blocked) errors.push(`console: ${message.text()}`)
  })
  page.on('response', (response) => {
    const url = new URL(response.url())
    if (url.origin === BASE.origin && response.status() >= 400 && url.pathname !== '/favicon.ico') {
      errors.push(`HTTP ${response.status()} ${url.pathname}`)
    }
  })
  page.on('requestfailed', (request) => {
    if (
      /ERR_ABORTED|cancelled|canceled|Frame was detached|interrupted/i.test(request.failure()?.errorText)
    )
      return
    if (request.url().startsWith(BASE.origin)) errors.push(`request failed: ${request.url()}`)
  })
  return errors
}

async function session(vp = DESKTOP, { reduced = false, js = true, init = [] } = {}) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    isMobile: vp.touch,
    hasTouch: vp.touch,
    deviceScaleFactor: vp.touch ? 2 : 1,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
    javaScriptEnabled: js,
  })
  await context.route(/.*/, allowSameOriginOnly)
  for (const script of init) await context.addInitScript(script)
  const page = await context.newPage()
  page.setDefaultTimeout(8500)
  const errors = watchErrors(page)
  return { page, errors, close: () => context.close() }
}

// Init scripts run in the page, so each one is self-contained.
function stubClipboardOk() {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text) => (window.copied = text) },
  })
}
function stubClipboardDenied() {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: async () => {
        throw new DOMException('Blocked', 'NotAllowedError')
      },
    },
  })
}
function removeWebGL() {
  try {
    delete window.WebGL2RenderingContext
  } catch {}
  try {
    delete window.WebGLRenderingContext
  } catch {}
  HTMLCanvasElement.prototype.getContext = () => null
}

// ---------- Shared checks ----------

async function checkPage(page, spec) {
  assert.equal(new URL(page.url()).pathname, spec.path)
  assert.match(await page.title(), spec.title, `title on ${spec.path}`)
  const current = await page.$$eval('header a[aria-current="page"]', (els) =>
    els.map((el) => el.getAttribute('href')),
  )
  assert.deepEqual(
    current,
    spec.active ? [spec.active] : [],
    `aria-current=page in header on ${spec.path}`,
  )
  assert.equal(await page.$eval('header a.mark', (el) => el.getAttribute('href')), '/')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(overflow <= 0, `horizontal overflow of ${overflow}px on ${spec.path}`)
}

// Opens the studio from /playground, then closes it three ways (Escape, Close, Back) and checks each
// close: URL, focus, scroll lock, scroll restore and title. Then Back and Forward reopen it once.
async function playgroundCycles(page, vp) {
  await open(page, '/playground')
  const trigger = page.locator(`a[data-experiment="studio"][href="${STUDIO}"]`).first()
  await trigger.scrollIntoViewIfNeeded()
  const y0 = await page.evaluate(() => scrollY)

  const closers = {
    escape: () => page.keyboard.press('Escape'),
    'close button': () => press(page.locator('dialog.showcase .showcase__close'), vp),
    back: () => page.goBack(),
  }
  for (const [name, close] of Object.entries(closers)) {
    await press(trigger, vp)
    await until(() => dialogOpen(page), `${name}: studio opens`)
    assert.equal(await pathOf(page), STUDIO, `${name}: deep link URL`)
    assert.match(await page.title(), /Little Guy Studio · Playground/, `${name}: title while open`)
    assert.equal(
      await page.evaluate(() => document.documentElement.classList.contains('showcase-lock')),
      true,
      `${name}: scroll lock on`,
    )
    await page.mouse.move(30, 18)
    if (!vp.touch || ENGINE !== 'webkit') await page.mouse.wheel(0, 240)
    else
      assert.equal(
        await page.evaluate(() => getComputedStyle(document.documentElement).overflow),
        'hidden',
      )
    await page.waitForTimeout(100)
    const yLocked = await page.evaluate(() => scrollY)
    assert.equal(yLocked, y0, `${name}: page scroll is locked while open`)

    await close()
    await until(closedTo(page, '/playground'), `${name}: closes to /playground`)
    await until(
      () => page.evaluate(() => !document.documentElement.classList.contains('showcase-lock')),
      `${name}: scroll lock released`,
    )
    await until(
      () => trigger.evaluate((el) => el === document.activeElement),
      `${name}: focus returns to trigger`,
    )
    const y = await page.evaluate(() => scrollY)
    assert.ok(Math.abs(y - y0) <= 2, `${name}: scroll restored to ${y0}, got ${y}`)
    assert.doesNotMatch(await page.title(), /Little Guy Studio/, `${name}: title restored`)
  }

  // Back then Forward reopens the deep link; Escape closes it again.
  await press(trigger, vp)
  await until(() => dialogOpen(page), 'open before Back/Forward')
  await page.goBack()
  await until(async () => !(await dialogOpen(page)), 'Back closes the modal')
  await page.goForward()
  await until(() => dialogOpen(page), 'Forward reopens the modal')
  assert.equal(await pathOf(page), STUDIO, 'Forward restores the deep link URL')
  await page.keyboard.press('Escape')
  await until(closedTo(page, '/playground'), 'Escape after Forward closes to /playground')
  assert.equal(await page.evaluate(() => document.querySelectorAll('dialog.showcase').length), 1)
}

// Sidebar on a collection page: each jump lands under the sticky header on its own section, without
// opening the modal, and marks its link aria-current=location with an underline.
async function sidebarJumps(page, vp, path) {
  await open(page, path)
  const hashes = await page.$$eval('[data-index] a[href^="#"]', (els) =>
    els.map((a) => a.getAttribute('href')),
  )
  assert.ok(hashes.length >= 2, `${path} needs a sidebar with two or more jump links`)
  const links = hashes.map((hash) => page.locator(`[data-index] a[href="${hash}"]`).first())
  const isCurrent = (link) => link.getAttribute('aria-current').then((value) => value === 'location')

  for (const [i, link] of links.entries()) {
    const hash = hashes[i]
    await link.scrollIntoViewIfNeeded()
    await press(link, vp)
    await until(() => page.evaluate((h) => location.hash === h, hash), `${path} jumps to ${hash}`)
    await page.waitForFunction(
      (h) => {
        const delta =
          document.querySelector(h).getBoundingClientRect().top -
          parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--showcase-clearance'))
        return (
          Math.abs(delta) < 2 ||
          (delta > 0 && innerHeight + scrollY >= document.documentElement.scrollHeight - 1)
        )
      },
      hash,
      { timeout: 3500 },
    )
    await page.waitForTimeout(150)
    const m = await page.evaluate((h) => {
      const target = document.getElementById(h.slice(1))
      const header = document.querySelector('header')
      const sticky = /sticky|fixed/.test(getComputedStyle(header).position)
      return {
        edge: sticky ? header.getBoundingClientRect().bottom : 0,
        top: target.getBoundingClientRect().top,
        windows:
          (target.matches('[data-window]') ? 1 : 0) + target.querySelectorAll('[data-window]').length,
        inModal: target.closest('dialog') !== null,
        modalOpen: document.querySelector('dialog.showcase')?.open === true,
      }
    }, hash)
    assert.equal(m.windows, 1, `${hash} should hold exactly one [data-window]`)
    assert.equal(m.inModal, false, `${hash} must be a page section, not the modal`)
    assert.equal(m.modalOpen, false, `${hash} must not open the experiment modal`)
    assert.ok(m.top >= m.edge - 1, `${hash} starts at ${m.top}, under the sticky header at ${m.edge}`)
    if (i < links.length - 1) {
      // The last section may be clamped by the end of the page, so only the others have a clearance bound.
      assert.ok(
        m.top - m.edge <= 60,
        `${hash} lands ${Math.round(m.top - m.edge)}px below the clearance line`,
      )
    }
    await until(() => isCurrent(link), `${hash} marked aria-current=location`)
    assert.match(await link.evaluate((el) => getComputedStyle(el).textDecorationLine), /underline/)
  }

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await until(() => isCurrent(links[0]), `${path}: first link current at the top`)
  await page.evaluate(() =>
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
  )
  await until(() => isCurrent(links.at(-1)), `${path}: last link current at the bottom`)
}

// ---------- Tests ----------

for (const vp of [DESKTOP, PHONE]) {
  describe(`pages at ${label(vp)}`, () => {
    for (const spec of PAGES) {
      it(`${spec.path}: title, active nav, no overflow, survives reload`, async () => {
        const s = await session(vp)
        try {
          await open(s.page, spec.path)
          await checkPage(s.page, spec)
          await s.page.reload({ waitUntil: 'load' })
          await checkPage(s.page, spec)
          if (spec.path === STUDIO) {
            await s.page.locator('[data-start-with]').first().waitFor()
            assert.equal(await s.page.locator('[data-start-with]').count(), 6)
          }
          clean(s.errors)
        } finally {
          await s.close()
        }
      })
    }

    it('Back, reload and a copied project address agree after following a different card', async () => {
      const s = await session(vp)
      try {
        const { page } = s
        await open(page, '/projects#home')
        const title = page.locator('#studio h2 a')
        await press(title, vp)
        await page.waitForURL('**/projects/little-guy-studio')
        await page.goBack()
        await until(() => title.evaluate(a => a === document.activeElement), 'focus returns to Studio')
        const shared = new URL(page.url())
        assert.equal(shared.hash, '#studio')
        const inView = () => title.evaluate(a => {
          const box = a.getBoundingClientRect()
          return box.top >= document.querySelector('header').getBoundingClientRect().bottom && box.bottom <= innerHeight
        })
        await page.reload()
        await until(inView, 'Studio title after reload')
        await open(page, '/about')
        await open(page, shared.pathname + shared.hash)
        await until(inView, 'Studio title after opening a shared link')
        clean(s.errors)
      } finally {
        await s.close()
      }
    })

    it('header is a real sticky bar that stays on top while the page scrolls', async () => {
      const s = await session(vp)
      try {
        await open(s.page, '/projects')
        const position = await s.page.$eval('header', (el) => getComputedStyle(el).position)
        assert.ok(['sticky', 'fixed'].includes(position), `header position is ${position}`)
        await s.page.evaluate(() => window.scrollTo({ top: 1200, behavior: 'instant' }))
        assert.ok((await s.page.evaluate(() => scrollY)) > 0, 'the page must be tall enough to scroll')
        assert.equal(await s.page.$eval('header', (el) => el.getBoundingClientRect().top), 0)
        clean(s.errors)
      } finally {
        await s.close()
      }
    })

    it('nav links reach each route, and the logo returns to /', async () => {
      const s = await session(vp)
      try {
        const { page } = s
        await open(page, '/')
        for (const path of NAV) {
          await press(page.locator(`header a[href="${path}"]`), vp)
          await until(() => pathOf(page).then((p) => p === path), `nav to ${path}`)
          const current = await page.$$eval('header a[aria-current="page"]', (els) =>
            els.map((el) => el.getAttribute('href')),
          )
          assert.deepEqual(current, [path], `aria-current on ${path}`)
        }
        await press(page.locator('header a.mark'), vp)
        await until(() => pathOf(page).then((p) => p === '/'), 'logo returns to /')
        clean(s.errors)
      } finally {
        await s.close()
      }
    })

    it('project headings recover focus on Back and experiment headings on Escape', async () => {
      const s = await session(vp)
      const { page } = s
      try {
        await open(page, '/projects')
        for (const [id, slug] of [['studio','little-guy-studio'], ['home','nikocruz'], ['coach','performance-coach']]) {
          const heading = page.locator('#' + id + ' h2 a')
          const path = '/projects/' + slug
          assert.equal(await heading.getAttribute('href'), path)
          await press(heading, vp)
          await page.waitForURL(url => url.pathname === path)
          await page.goBack()
          await until(() => heading.evaluate(a => a === document.activeElement), 'Back returns to ' + id)
        }
        await open(page, '/playground')
        for (const id of ['letters', 'studio']) {
          const heading = page.locator('#' + id + ' h2 a')
          await press(heading, vp)
          await until(() => dialogOpen(page), 'experiment from heading')
          await page.keyboard.press('Escape')
          await until(closedTo(page, '/playground'), 'experiment returns')
          await until(() => heading.evaluate(a => a === document.activeElement), 'focus returns to heading')
        }
        clean(s.errors)
      } finally {
        await s.close()
      }
    })

    it('/projects sidebar: jumps, underline, clearance, scroll follows', async () => {
      const s = await session(vp)
      try {
        await sidebarJumps(s.page, vp, '/projects')
        clean(s.errors)
      } finally {
        await s.close()
      }
    })

    it('/playground sidebar: jumps, underline, clearance, scroll follows', async () => {
      const s = await session(vp)
      try {
        await sidebarJumps(s.page, vp, '/playground')
        clean(s.errors)
      } finally {
        await s.close()
      }
    })

    it('studio modal: Escape, Close and Back each close to /playground with focus and scroll restored; Back then Forward reopens', async () => {
      const s = await session(vp)
      try {
        await playgroundCycles(s.page, vp)
        clean(s.errors)
      } finally {
        await s.close()
      }
    })

    for (const key of [STUDIO, LETTERS]) {
      it(`direct ${key} opens the modal, keeps the page inert, and Escape closes to /playground`, async () => {
        const s = await session(vp)
        try {
          const { page } = s
          await open(page, key)
          await until(() => dialogOpen(page), `${key} opens on load`)
          // The header is covered by the modal, and focus cannot reach it.
          const covered = await page.evaluate(() => {
            const r = document.querySelector('header').getBoundingClientRect()
            return !!document
              .elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
              ?.closest('dialog.showcase')
          })
          assert.ok(covered, 'the header is not covered by the modal')
          if (!vp.touch) {
            for (let i = 0; i < 20; i++) {
              await page.keyboard.press('Tab')
              assert.ok(await focusInDialog(page), `Tab ${i + 1} escaped the modal to the inert page`)
            }
          }
          await page.keyboard.press('Escape')
          await until(closedTo(page, '/playground'), `${key} closes to the collection`)
          assert.deepEqual(
            await page.$$eval('header a[aria-current="page"]', (els) =>
              els.map((el) => el.getAttribute('href')),
            ),
            ['/playground'],
          )
          clean(s.errors)
        } finally {
          await s.close()
        }
      })
    }

    it('zoom lightbox opens from a process still and closes by Escape or outside click', async () => {
      const s = await session(vp)
      try {
        const { page } = s
        await open(page, '/projects')
        const zoom = page.locator('button[data-zoom]').first()
        await zoom.scrollIntoViewIfNeeded()
        await press(zoom, vp)
        await until(() => lightboxOpen(page), 'lightbox opens')
        await until(
          () =>
            page.evaluate(() => {
              const img = document.querySelector('.showcase-lightbox__img')
              return img.complete && img.naturalWidth > 0
            }),
          'zoomed still loads',
          10000,
        )
        const close = page.locator('.showcase-lightbox__close')
        await close.evaluate(el => el.blur())
        await until(() => close.evaluate(el => el === document.activeElement), 'viewer recovers focus when it falls to the body')
        const detail = page.locator('.showcase-lightbox__img')
        const fit = await detail.evaluate(el => el.offsetWidth)
        await page.keyboard.press('Tab')
        const magnify = page.getByRole('button', { name: 'Zoom in', exact: true })
        assert.ok(await magnify.evaluate(el => el === document.activeElement))
        await magnify.evaluate(el => el.blur())
        await until(() => magnify.evaluate(el => el === document.activeElement), 'viewer keeps the last active button')
        await page.keyboard.press('Enter')
        assert.ok(await detail.evaluate(el => el.offsetWidth) >= fit * 2 - 1)
        await page.keyboard.press('Tab')
        assert.ok(await page.locator('.showcase-lightbox__viewport').evaluate(el => el === document.activeElement))
        await page.keyboard.press('Shift+Tab')
        await page.keyboard.press('Enter')
        assert.equal(await detail.evaluate(el => el.offsetWidth), fit)
        await page.keyboard.press('Shift+Tab')
        assert.ok(await page.locator('.showcase-lightbox__close').evaluate(el => el === document.activeElement))
        await page.keyboard.press('Escape')
        await until(async () => !(await lightboxOpen(page)), 'Escape closes the lightbox')
        await until(
          () => zoom.evaluate((el) => el === document.activeElement),
          'focus returns to the zoom button',
        )

        await press(zoom, vp)
        await until(() => lightboxOpen(page), 'lightbox reopens')
        if (vp.touch) await page.touchscreen.tap(4, 4)
        else await page.mouse.click(4, 4)
        await until(async () => !(await lightboxOpen(page)), 'outside click closes the lightbox')
        clean(s.errors)
      } finally {
        await s.close()
      }
    })
  })
}

function recordPageChange() {
  window.addEventListener('pagereveal', async ({ viewTransition }) => {
    if (!viewTransition) {
      window.pageChange = { animated: false }
      return
    }
    await viewTransition.ready
    const effects = document.getAnimations().map((animation) => animation.effect)
    const line = effects.find((effect) => effect.pseudoElement === '::view-transition-group(section-line)')
    const positions = line?.getKeyframes().map((frame) => frame.transform)
    const result = {
      animated: effects.some((effect) => effect.pseudoElement === '::view-transition-new(root)'),
      moved: positions?.[0] !== positions?.at(-1),
      headerTop: document.querySelector('.main-head').getBoundingClientRect().top,
    }
    await viewTransition.finished
    window.pageChange = result
  })
}

describe('page transitions', () => {
  it('keeps the phone navigation in place while the Ask controls initialize', async () => {
    const { page, errors, close } = await session(PHONE)
    const scripts = Promise.withResolvers()
    try {
      await page.route('**/*', async (route) => {
        if (route.request().resourceType() === 'script') await scripts.promise
        await route.fallback()
      })
      await page.goto(BASE.origin + '/projects', { waitUntil: 'commit' })
      await page.locator('.page-tools[inert] #ask-niko').waitFor()
      await page.evaluate(() => document.fonts.load('14px Body'))
      const bounds = () => page.locator('.main-head nav a, #ask-niko').evaluateAll((elements) =>
        elements.map((el) => el.getBoundingClientRect().x),
      )
      const before = await bounds()
      scripts.resolve()
      await page.locator('.page-tools:not([inert]) #ask-niko').waitFor()
      assert.deepEqual(await bounds(), before)
      assert.equal(before.length, 5)
      await page.locator('#ask-niko').tap()
      await page.locator('#visitor-chat textarea').waitFor()
      clean(errors)
    } finally {
      scripts.resolve()
      await close()
    }
  })

  for (const vp of [DESKTOP, PHONE]) {
    it(`${label(vp)}: navigation moves the underline and respects keyboard, pause and reduced motion`, async () => {
      const { page, errors, close } = await session(vp, { init: [recordPageChange] })
      try {
        await open(page, '/about')
        const navigate = async (path, keyboard = false) => {
          const link = page.locator(`.main-head a[href="${path}"]`)
          if (keyboard) await link.press('Enter')
          else await press(link, vp)
          await page.waitForURL((url) => url.pathname === path)
          await page.waitForFunction(() => window.pageChange)
          return page.evaluate(() => window.pageChange)
        }
        assert.deepEqual(await navigate('/projects'), { animated: true, moved: true, headerTop: 0 })
        assert.deepEqual(await navigate('/playground', true), { animated: false })
        await page.emulateMedia({ reducedMotion: 'reduce' })
        assert.deepEqual(await navigate('/contact'), { animated: false })
        await page.emulateMedia({ reducedMotion: 'no-preference' })
        await press(page.locator('#wind'), vp)
        assert.deepEqual(await navigate('/about'), { animated: false })
        clean(errors)
      } finally {
        await close()
      }
    })
  }
})

describe('keyboard', () => {
  it('Enter opens the studio, focus stays in the modal, Escape and Enter on Close return to the trigger', async () => {
    const s = await session(DESKTOP)
    try {
      const { page } = s
      await open(page, '/playground')
      const trigger = page.locator(`a[data-experiment="studio"][href="${STUDIO}"]`).first()
      await trigger.focus()
      await page.keyboard.press('Enter')
      await until(() => dialogOpen(page), 'Enter opens the studio')
      assert.match(await page.evaluate(() => document.activeElement?.className ?? ''), /showcase__close/)
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press('Tab')
        assert.ok(await focusInDialog(page), `Tab ${i + 1} left the modal`)
      }
      await page.keyboard.press('Shift+Tab')
      assert.ok(await focusInDialog(page), 'Shift+Tab left the modal')
      await page.keyboard.press('Escape')
      await until(closedTo(page, '/playground'), 'Escape closes to /playground')
      await until(
        () => trigger.evaluate((el) => el === document.activeElement),
        'focus returns to trigger',
      )

      await page.keyboard.press('Enter')
      await until(() => dialogOpen(page), 'Enter reopens the studio')
      await page.keyboard.press('Tab') // Close is the first focusable element
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Enter')
      await until(closedTo(page, '/playground'), 'Enter on Close closes to /playground')
      clean(s.errors)
    } finally {
      await s.close()
    }
  })
})

describe('experiments and iframes', () => {
  it('grass-letters iframe loads /letters; Escape pressed inside the frame closes the modal', async () => {
    const s = await session(DESKTOP)
    try {
      const { page } = s
      await open(page, '/playground')
      await press(page.locator(`a[data-experiment="letters"][href="${LETTERS}"]`).first(), DESKTOP)
      await until(() => dialogOpen(page), 'grass letters opens')
      assert.equal(await pathOf(page), LETTERS)
      const frame = page.locator('dialog.showcase iframe.showcase__frame')
      await frame.waitFor({ state: 'attached' })
      assert.equal(await frame.getAttribute('src'), '/letters')
      await until(
        () =>
          page.evaluate(
            () =>
              document
                .querySelector('iframe.showcase__frame')
                ?.contentDocument?.querySelector('#art.live') !== null &&
              document
                .querySelector('iframe.showcase__frame')
                ?.contentDocument?.URL?.endsWith('/letters'),
          ),
        'letters frame loads',
        10000,
      )
      await page.evaluate(() => document.querySelector('iframe.showcase__frame').contentWindow.focus())
      await page.keyboard.press('Escape')
      await until(closedTo(page, '/playground'), 'Escape inside the frame closes to /playground')
      clean(s.errors)
    } finally {
      await s.close()
    }
  })

  for (const vp of [DESKTOP, PHONE]) {
    it(`${label(vp)}: home hero opens the studio and it mounts a canvas; Escape returns home`, async () => {
      const s = await session(vp)
      try {
        const { page } = s
        await open(page, '/')
        await page.waitForSelector('#art.live', { timeout: 20000 })
        await press(page.locator("a[data-experiment='studio']").first(), vp)
        await until(() => dialogOpen(page), 'studio opens from home')
        assert.equal(await pathOf(page), STUDIO)
        await until(
          () => page.evaluate(() => !!document.querySelector('dialog.showcase[open] .studio canvas')),
          'studio canvas mounts',
          20000,
        )
        assert.doesNotMatch(await page.locator('dialog.showcase').innerText(), /did not load/)
        await page.keyboard.press('Escape')
        await until(closedTo(page, '/'), 'Escape returns home')
        clean(s.errors)
      } finally {
        await s.close()
      }
    })
  }

  it('case page studio trigger opens the studio and Escape returns to the case', async () => {
    const s = await session(DESKTOP)
    try {
      const { page } = s
      const CASE = '/projects/little-guy-studio'
      await open(page, CASE)
      await press(page.locator("a[data-experiment='studio']").first(), DESKTOP)
      await until(() => dialogOpen(page), 'studio opens from the case')
      await until(
        () => page.evaluate(() => !!document.querySelector('dialog.showcase[open] .studio canvas')),
        'studio canvas mounts',
        20000,
      )
      await page.keyboard.press('Escape')
      await until(closedTo(page, CASE), 'Escape returns to the case')
      clean(s.errors)
    } finally {
      await s.close()
    }
  })

  it('rotation: short landscape keeps the header, no overflow, and a full-viewport modal', async () => {
    const s = await session(PHONE)
    try {
      const { page } = s
      for (const path of ['/', '/projects', '/playground', '/about', '/contact']) {
        await open(page, path)
        await page.setViewportSize({ width: LANDSCAPE.width, height: LANDSCAPE.height })
        await until(() => page.evaluate(() => innerWidth === 844), `${path} rotated`)
        const r = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - innerWidth,
          top: document.querySelector('header').getBoundingClientRect().top,
        }))
        assert.ok(r.overflow <= 0, `${path} overflows by ${r.overflow}px in landscape`)
        assert.equal(r.top, 0, `${path} header is not at the top in landscape`)
      }

      await open(page, '/playground')
      await press(page.locator(`a[data-experiment="studio"][href="${STUDIO}"]`).first(), LANDSCAPE)
      await until(() => dialogOpen(page), 'studio opens in landscape')
      await page.evaluate(() =>
        Promise.all(
          document
            .querySelector('.showcase__panel')
            .getAnimations()
            .map((a) => a.finished),
        ),
      )
      const fit = await page.evaluate(() => {
        const r = document.querySelector('dialog.showcase .showcase__panel').getBoundingClientRect()
        return { w: r.width, h: r.height, vw: innerWidth, vh: innerHeight }
      })
      assert.ok(
        Math.abs(fit.w - fit.vw) <= 1 && Math.abs(fit.h - fit.vh) <= 1,
        `modal is ${fit.w}x${fit.h}`,
      )
      await page.keyboard.press('Escape')
      await until(closedTo(page, '/playground'), 'landscape modal closes')

      await page.setViewportSize({ width: PHONE.width, height: PHONE.height })
      await until(() => page.evaluate(() => innerWidth === 390), 'rotated back to portrait')
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0)
      clean(s.errors)
    } finally {
      await s.close()
    }
  })
})

describe('reduced motion', () => {
  it('skips the panel FLIP and the backdrop fade; standard motion keeps both', async () => {
    const motion = async (reduced) => {
      const s = await session(DESKTOP, { reduced })
      try {
        await open(s.page, '/playground')
        await s.page.locator(`a[data-experiment="studio"][href="${STUDIO}"]`).first().click()
        await until(() => dialogOpen(s.page), 'studio opens')
        const result = await s.page.evaluate(() => ({
          panel: document.querySelector('dialog.showcase .showcase__panel').getAnimations().length,
          backdrop: getComputedStyle(document.querySelector('dialog.showcase'), '::backdrop')
            .transitionDuration,
        }))
        clean(s.errors)
        return result
      } finally {
        await s.close()
      }
    }
    assert.deepEqual(await motion(true), { panel: 0, backdrop: '0s' })
    const standard = await motion(false)
    assert.equal(standard.backdrop, '0.2s')
    // Timing-sensitive: the 220 ms FLIP must still be running when the probe reads it.
    assert.ok(standard.panel > 0, 'the FLIP runs when motion is allowed')
  })
})

describe('no WebGL', () => {
  it('home without WebGL: no live canvas, static copy and the copy button still work, no runtime errors', async () => {
    const s = await session(DESKTOP, { init: [removeWebGL] })
    try {
      const { page } = s
      await open(page, '/')
      await page.locator('.occupation').waitFor({ state: 'visible' })
      await page.waitForTimeout(1500) // let the page's own scripts run
      assert.equal(await page.locator('#art.live').count(), 0)
      assert.equal(await page.locator('.occupation').isVisible(), true)
      assert.equal(await page.locator('.address a').isVisible(), true)
      assert.equal(await page.locator('#copy').isVisible(), true)
      clean(s.errors)
    } finally {
      await s.close()
    }
  })
})

describe('contact copy and mail link', () => {
  for (const vp of [DESKTOP, PHONE]) {
    it(`${label(vp)}: copy succeeds, reports it, and the message clears`, async () => {
      const s = await session(vp, { init: [stubClipboardOk] })
      try {
        const { page } = s
        await open(page, '/contact')
        const copy = page.locator('#copy')
        await copy.waitFor({ state: 'visible' })
        assert.equal((await page.locator('.address a').textContent()).trim(), EMAIL)
        await press(copy, vp)
        await until(
          () =>
            page
              .locator('#copy-result')
              .textContent()
              .then((t) => t === 'Email address copied.'),
          'success message',
        )
        assert.equal(await page.evaluate(() => window.copied), EMAIL)
        assert.equal(await copy.evaluate((el) => el.classList.contains('copied')), true)
        await until(
          () =>
            page
              .locator('#copy-result')
              .textContent()
              .then((t) => t === ''),
          'message clears',
          4000,
        )
        clean(s.errors)
      } finally {
        await s.close()
      }
    })
  }

  it('copy failure selects the address and says to use the device copy command', async () => {
    const s = await session(DESKTOP, { init: [stubClipboardDenied] })
    try {
      const { page } = s
      await open(page, '/contact')
      await press(page.locator('#copy'), DESKTOP)
      await until(
        () =>
          page
            .locator('#copy-result')
            .textContent()
            .then((t) => t === 'Email address selected. Use your device’s copy command.'),
        'failure message',
      )
      assert.equal(await page.evaluate(() => getSelection().toString().trim()), EMAIL)
      assert.equal(await page.locator('#copy span').first().textContent(), 'Selected')
      clean(s.errors)
    } finally {
      await s.close()
    }
  })

  it('JavaScript off: the copy button stays hidden and the mailto link still works as an href', async () => {
    const s = await session(DESKTOP, { js: false })
    try {
      const { page } = s
      await open(page, '/contact')
      assert.equal(await page.locator('#copy').isHidden(), true)
      const link = page.locator('.address a')
      assert.equal(await link.isVisible(), true)
      assert.equal(await link.getAttribute('href'), `mailto:${EMAIL}`)
      // Not clicked: mailto is an external hand-off. The href is the check.
      clean(s.errors)
    } finally {
      await s.close()
    }
  })
})
