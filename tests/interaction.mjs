import { chromium, webkit } from 'playwright-core'
import { starter, choices, skirtExample, models, efforts } from '../src/guys/kit.mjs'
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
  choices.map((k) => [
    k,
    { ...skirtExample, energy: 10, bravery: 50, sociability: 70, curiosity: 90 }[k],
  ]),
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
    if (url.pathname === '/api/owner/session' && req.method() === 'GET')
      return r.fulfill({ json: { remainingMs: 0 } })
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
      attempts.push(req.postDataJSON())
      if (mode === 'limited')
        return r.fulfill({ status: 429, headers: { 'Retry-After': '35' }, json: { error: 'limit' } })
      if (mode === 'busy') return r.fulfill({ status: 503, json: { error: 'unavailable' } })
      if (mode === 'slow') await new Promise((resolve) => setTimeout(resolve, 730))
      return r.fulfill({ json: { patch, substitute: 'none' } }).catch(() => {})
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
  const ask = 'a girl with a skirt and boots'
  const ai = () => p.click('[data-create=ai]')
  const back = () => p.click('[data-back]')
  assert.deepEqual(await p.locator('.studio button:visible').allTextContents(), [
    'Build from premade parts',
    'Create with AI',
  ])
  await ai()
  await p.fill('textarea', ask)
  assert.equal(await p.innerText('[data-menu=model]'), 'GPT-6 Luna')
  assert.equal(await p.innerText('[data-menu=effort]'), 'Low')
  let n = 0
  for (const model of models)
    for (const effort of efforts) {
      await p.click('[data-menu=model]')
      await p.click('[data-model="' + model.id + '"]')
      await p.click('[data-menu=effort]')
      await p.click('[data-effort=' + effort + ']')
      assert.equal(await p.inputValue('textarea'), ask)
      assert.equal(attempts.length, n)
      await p.locator('[data-ai]').evaluate((b) => {
        b.click()
        b.click()
      })
      await p.waitForSelector('[data-save]')
      assert.equal(attempts.length, ++n)
      assert.deepEqual(attempts.at(-1), { model: model.id, effort, prompt: ask })
      const made = await stored(p)
      assert.equal(made.shoes, 'Boots')
      assert.equal(made.bottoms, 'Skirt')
      assert.equal(await p.isChecked('[name=persist]'), false)
      await tab(p, 'shoes')
      await p.click('[data-pick=Trainers]')
      assert.deepEqual(await stored(p), { ...made, shoes: 'Trainers' })
      await p.click('[data-undo]')
      assert.deepEqual(await stored(p), made)
      await p.click('[data-redo]')
      assert.equal((await stored(p)).shoes, 'Trainers')
      await back()
      await ai()
    }
  for (mode of ['limited', 'busy']) {
    await p.click('[data-ai]')
    await wait(p, '[data-message]', mode === 'limited' ? 'again at' : 'couldn’t')
    assert.equal((await stored(p)).shoes, 'Trainers')
    assert.equal(await p.inputValue('textarea'), ask)
  }
  mode = 'slow'
  await p.click('[data-ai]')
  await wait(p, '[data-manual]', 'Cancel')
  await p.click('[data-manual]')
  assert.equal(await p.inputValue('textarea'), ask)
  await p.click('[data-ai]')
  await back()
  await p.click('[data-create=manual]')
  const choose = async (key, v) => {
    await tab(p, key)
    await p.click('[data-pick="' + v + '"]')
  }
  await choose('eyes', 'Happy')
  await choose('shoes', 'Boots')
  const mixed = await stored(p)
  await choose('hair', 'Bob')
  assert.deepEqual(await stored(p), { ...mixed, style: 'Bob' })
  await choose('tops', 'Runner')
  await p.waitForTimeout(850)
  assert.deepEqual(await stored(p), { ...mixed, style: 'Bob', outfit: 'Runner' })
  await choose('head', 'Yuzu')
  await p.fill('[name=headSize]', '113')
  await p.fill('[name=cheeks]', '110')
  await choose('body', 'Chunky')
  await p.fill('[name=stature]', '87')
  await p.click('[data-turn="1"]')
  await snapshot(p, 'extreme')
  await tab(p, 'head')
  await p.fill('[name=headSize]', '100')
  const b = await p.locator('.sculpt canvas').boundingBox()
  const x = b.x + b.width * 0.57,
    y = b.y + b.height * 0.29
  await p.keyboard.down('Shift')
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + 50, y - 60, { steps: 10 })
  await p.mouse.up()
  await p.keyboard.up('Shift')
  assert.ok((await stored(p)).headSize > 100)
  await p.click('[data-undo]')
  assert.equal((await stored(p)).headSize, 100)
  await p.click('[name=persist]')
  await p.click('[data-cancel]')
  await p.waitForSelector('.studio', { state: 'hidden' })
  mode = 'unavailable'
  await p.goto(ui)
  await ai()
  await p.fill('textarea', 'Sleepy DJ')
  assert.ok(await p.isDisabled('[data-ai]'))
  await p.click('[data-demo]')
  assert.equal((await stored(p)).bottoms, 'Skirt')
  await p.waitForTimeout(420)
  await snapshot(p, 'suggestion')
  await p.context().close()
  console.log(
    'Passed six model/effort combinations, single request, 429, manual changes, cancellation, stale response, unavailable, undo/redo and modularity',
  )
  mode = 'offline'
  const f = await open(390, 844, ui)
  await f.click('[data-create=manual]')
  await tab(f, 'head')
  await f.click('[data-pick=Tech]')
  await f.click('[name=persist]')
  await wait(f, '.hill-info', 'offline')
  assert.ok(await f.isDisabled('[data-save]'))
  await snapshot(f, 'offline390')
  mode = 'full'
  await f.reload()
  await f.click('[data-create=manual]')
  await f.click('[name=persist]')
  await wait(f, '.hill-info', 'full')
  assert.ok(await f.isDisabled('[data-save]'))
  assert.equal(await f.isDisabled('[data-shuffle]'), false)
  await snapshot(f, 'full390')
  mode = 'ready'
  await f.reload()
  await f.click('[data-create=manual]')
  await f.waitForSelector('[data-save]:enabled')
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
    'Passed offline draft, guarded Save and recovery, full cast, repeat role presses, contact hit tests, no sharing triggered.',
  )
} finally {
  await browser.close()
}
