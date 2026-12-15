import { chromium, webkit } from 'playwright-core'
import { starter, choices, demo } from '../src/guys/kit.mjs'
import { decide } from '../src/guys/behavior.mjs'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const base = new URL(process.env.BASE || 'http://127.0.0.1:8787')
if (!['localhost', '127.0.0.1'].includes(base.hostname)) throw Error('Local fixtures only')
const wk = process.env.ENGINE === 'webkit'
const browser = wk
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const out = process.env.OUT || 'planning/launch/qa'
mkdirSync(out, { recursive: true })
const errors = [],
  attempts = [],
  submissions = []
let mode = 'ready'
const snapshot = (p, n) =>
  p.screenshot({ path: out + '/' + (wk ? 'webkit-' : '') + n + '.jpg', quality: 94, scale: 'css' })
const ui = '/playground/little-guy-studio'
const patch = Object.fromEntries(
  choices.map((k) => [k, { ...demo, energy: 10, bravery: 50, sociability: 70 }[k]]),
)
async function open(width, height, route, settings = {}) {
  const ctx = await browser.newContext({
    baseURL: base.origin,
    viewport: { width, height },
    hasTouch: width < 800,
    isMobile: width < 800,
    ignoreHTTPSErrors: true,
    serviceWorkers: 'block',
    ...settings,
  })
  await ctx.route('**/*', async (r) => {
    const req = r.request(),
      url = new URL(req.url())
    if (url.origin !== base.origin) return r.abort()
    if (url.pathname === '/api/hill' && req.method() === 'GET') {
      const now = Date.now(),
        full = mode === 'full',
        offline = mode === 'offline'
      const guests = full
        ? [5, 6, 4].map((i, n) => ({
            id: 'test' + i,
            recipe: { ...starter(i), head: ['Yuzu', 'Boh Boh', 'Muay Thai'][n] },
            mine: false,
            expires: now + 7_200_000,
          }))
        : []
      return r.fulfill(
        offline
          ? { status: 503, json: { error: 'unavailable' } }
          : {
              json: {
                cap: 3,
                ttl: 86400000,
                next: full ? guests[0].expires : null,
                guests,
                now,
                providers: mode === 'unavailable' ? [] : ['openai', 'anthropic'],
              },
            },
      )
    }
    if (req.method() === 'POST' && url.pathname === '/api/describe') {
      attempts.push(req.postDataJSON().provider)
      if (mode === 'limited')
        return r.fulfill({ status: 429, headers: { 'Retry-After': '35' }, json: { error: 'limit' } })
      if (mode === 'busy') return r.fulfill({ status: 503, json: { error: 'unavailable' } })
      if (mode === 'slow') await new Promise((resolve) => setTimeout(resolve, 730))
      return r.fulfill({ json: { patch } }).catch(() => {})
    }
    if (req.method() !== 'GET' || url.pathname.startsWith('/api/')) {
      submissions.push(url.pathname)
      return r.abort()
    }
    return r.continue()
  })
  const p = await ctx.newPage()
  p.setDefaultTimeout(7000)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(route)
  await p.waitForSelector(route === ui ? '.studio canvas[data-ready]' : '[data-guy=Fashion]')
  await p.waitForTimeout(480)
  return p
}
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('little-guy-draft')))
const tab = (p, n) => p.locator('[data-tab="' + n + '"]').click()
const wait = (p, s, txt) =>
  p.waitForFunction(([s, t]) => document.querySelector(s)?.textContent.includes(t), [s, txt])
try {
  for (const high of [false, true]) {
    const r = { ...starter(0), curiosity: 85, energy: high ? 95 : 10, bravery: high ? 95 : 10 }
    assert.equal(decide(r, 'butterfly'), high ? 'jump' : 'watch')
    assert.equal(decide(r, 'bird'), high ? 'follow' : 'duck')
  }
  const p = await open(1350, 850, ui)
  await tab(p, 3)
  await p.fill('textarea', 'A sleepy DJ in a denim jacket')
  for (const provider of ['OpenAI', 'Anthropic']) {
    await p.selectOption('[name=provider]', provider)
    await p.click('[data-ai]')
    await wait(p, '[data-suggestion]', 'Closest match')
    assert.equal((await stored(p)).head, 'DJ')
    assert.equal((await stored(p)).outfit, 'Fashion')
    await tab(p, 0)
    await p.click('[data-part=outfit][data-pick=Runner]')
    assert.equal((await stored(p)).outfit, 'Runner')
    await p.click('[data-undo]')
    assert.equal((await stored(p)).outfit, 'Fashion')
    await p.click('[data-redo]')
    assert.equal((await stored(p)).outfit, 'Runner')
    await tab(p, 3)
  }
  assert.deepEqual(attempts, ['openai', 'anthropic'])
  for (mode of ['limited', 'busy']) {
    await p.click('[data-ai]')
    await p.waitForSelector('.feedback:visible')
    if (mode === 'limited') assert.match(await p.innerText('.feedback'), /35/)
    assert.equal((await stored(p)).outfit, 'Runner')
  }
  mode = 'slow'
  await p.click('[data-ai]')
  await wait(p, '[data-ai]', 'Cancel')
  await p.click('[data-ai]')
  await tab(p, 0)
  await p.click('[data-part=head][data-pick=Yuzu]')
  await tab(p, 3)
  await p.click('[data-ai]')
  await tab(p, 0)
  await p.click('[data-part=outfit][data-pick=Tech]')
  await p.waitForTimeout(980)
  assert.equal((await stored(p)).head, 'Yuzu')
  assert.equal((await stored(p)).outfit, 'Tech')
  mode = 'unavailable'
  await p.reload()
  await tab(p, 3)
  await p.fill('textarea', 'Sleepy DJ')
  assert.ok(await p.isDisabled('[data-ai]'))
  await p.click('[data-demo]')
  assert.equal((await stored(p)).head, 'DJ')
  await tab(p, 0)
  await p.waitForTimeout(500)
  await snapshot(p, 'suggestion')
  await tab(p, 1)
  const b = await p.locator('.studio canvas').boundingBox()
  const x = b.x + b.width * 0.57,
    y = b.y + b.height * 0.29
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + 50, y - 60, { steps: 10 })
  await p.mouse.up()
  assert.ok((await stored(p)).headSize > 100)
  await p.click('[data-undo]')
  assert.equal((await stored(p)).headSize, 100)
  await p.context().close()
  console.log(
    'Passed two personalities, both simulated providers, manual changes, cancellation, stale response, unavailable, 429, undo/redo and shape controls',
  )
  mode = 'offline'
  const f = await open(390, 844, ui)
  await wait(f, '.hill-info', 'offline')
  await f.click('[data-part=head][data-pick=Tech]')
  assert.ok(await f.isDisabled('[data-share]'))
  await snapshot(f, 'offline390')
  mode = 'full'
  await f.click('[data-retry]')
  await wait(f, '.hill-info', 'full')
  assert.ok(
    (await f.isDisabled('[data-share]')) &&
      (await f.isDisabled('[data-private]')) &&
      (await f.isDisabled('[data-shuffle]')),
  )
  await snapshot(f, 'full390')
  mode = 'ready'
  await f.click('[data-retry]')
  await f.waitForSelector('[data-private]:enabled')
  assert.equal((await stored(f)).head, 'Tech')
  await f.context().close()
  mode = 'full'
  for (const [w, h] of [
    [1440, 900],
    [390, 844],
    [320, 568],
    [844, 390],
  ]) {
    const a = await open(w, h, '/')
    assert.equal(await a.locator('[data-guy=Guest]').count(), 3)
    await snapshot(a, w === 1440 ? 'capacity' : 'capacity' + w)
    await a.click('.dismiss')
    const role = a.locator('.occupation')
    const b = await role.boundingBox()
    for (let i = 0; i < 12; i++) await a.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.5)
    assert.equal(+(await a.getAttribute('#art', 'data-flowers')), 10)
    assert.ok(Number((await a.textContent('#growth')).match(/(\d+) planted this visit/)[1]) >= 24)
    await a.waitForTimeout(1400)
    await snapshot(a, 'planted' + w)
    if (w === 390 && !wk) {
      const c = await a.context().newCDPSession(a)
      const send = (type, y) =>
        c.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 199, y }] : [] })
      await send('touchStart', 764)
      for (let j = 0; j < 10; j++) {
        await send('touchMove', 745 - 20 * j)
        await a.waitForTimeout(24)
      }
      await send('touchEnd')
      await a.waitForTimeout(570)
      assert.ok(await a.evaluate(() => scrollY > 110))
    }
    await a.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }))
    await a.waitForSelector('.clearing.live')
    await a.waitForTimeout(450)
    assert.ok(
      await a.evaluate(() =>
        [...document.querySelectorAll('#contact a,#copy')].every((el) => {
          const r = el.getBoundingClientRect()
          return el.contains(document.elementFromPoint(r.x + r.width * 0.5, r.y + r.height * 0.5))
        }),
      ),
    )
    await a.context().close()
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(submissions, [])
  console.log(
    'Passed offline draft, lock and retry, full cast, repeat role presses, contact hit tests, no sharing triggered.',
  )
} finally {
  await browser.close()
}
