import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const base = new URL(process.env.BASE || 'http://127.0.0.1:8787')
if (!['localhost', '127.0.0.1'].includes(base.hostname)) throw Error('Use a local preview')
const wk = process.env.ENGINE === 'webkit'
const browser = wk
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const out = process.env.OUT || 'planning/studio-check'
mkdirSync(out, { recursive: true })
const errors = []
async function dismiss(p) {
  const b = await p.locator('.dismiss').boundingBox()
  await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
}
const start = async (width, height, opts = {}) => {
  const p = await browser.newPage({
    baseURL: base.origin,
    viewport: { width, height },
    isMobile: width < 900,
    hasTouch: width < 900,
    ignoreHTTPSErrors: true,
    ...opts,
  })
  p.setDefaultTimeout(4750)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', (r) =>
    r.request().method() === 'GET' && new URL(r.request().url()).origin === base.origin
      ? r.continue()
      : r.abort(),
  )
  await p.goto('/')
  await p.waitForSelector('[data-guy=Fashion]')
  await dismiss(p)
  return p
}
const center = async (p, who) => {
  const b = await p.locator('[data-guy="' + who + '"]').boundingBox()
  return { x: b.x + b.width / 2, y: b.y + 0.37 * b.height, h: b.height }
}
const snap = async (p, name) =>
  p.screenshot({ path: out + '/' + (wk ? 'wk-' : '') + name + '.jpg', quality: 95 })
async function lift(p, who, height, kind, dx = 0) {
  const point = await center(p, who)
  const selector = '[data-guy="' + who + '"]'
  await p.mouse.move(point.x, point.y)
  await p.mouse.down()
  await p.waitForSelector(selector + '[data-motion=held]')
  await p.mouse.move(point.x + dx, point.y - point.h * height, { steps: 15 })
  await p.waitForTimeout(310)
  if (kind === 'sit') await snap(p, 'held')
  await p.mouse.up()
  await p.waitForSelector(selector + '[data-landing=' + kind + ']')
  if (kind === 'sit') {
    await p.waitForTimeout(490)
    await snap(p, 'seated')
  }
  await p.waitForSelector(selector + '[data-motion]', { state: 'detached' })
  assert.equal(await p.isVisible('#greeting'), false)
  assert.equal(await p.evaluate(() => scrollY), 0, 'The hill must not scroll when a held button moves')
}
try {
  const p = await start(1280, 800)
  const niko = p.locator('[data-guy=Fashion]')
  const tap = await center(p, 'Fashion')
  await p.mouse.click(tap.x, tap.y)
  assert.ok(await p.isVisible('#greeting'))
  await dismiss(p)
  const origin = await center(p, 'Fashion')
  await lift(p, 'Fashion', 0.2, 'soft')
  await lift(p, 'Fashion', 0.7, 'stumble')
  await lift(p, 'Fashion', 1.77, 'sit', 95)
  assert.ok((await center(p, 'Fashion')).x > origin.x + 55)
  await lift(p, 'Yuzu', 1.55, 'paws', -230)
  console.log('Tap, three drop heights, displaced landing and paws passed.')
  await niko.focus()
  const a = await center(p, 'Fashion')
  await niko.press('ArrowLeft')
  const b = await center(p, 'Fashion')
  assert.ok(b.x < a.x)
  await p.keyboard.press('Escape')
  await p.mouse.move(b.x, b.y)
  await p.mouse.down()
  await p.mouse.move(b.x, b.y - 247, { steps: 14 })
  await p.waitForTimeout(180)
  await p.mouse.up()
  await p.waitForSelector('[data-motion=falling]')
  const falling = await center(p, 'Fashion')
  await p.mouse.move(falling.x, falling.y)
  await p.mouse.down()
  await p.waitForSelector('[data-motion=held]')
  await p.setViewportSize({ width: 1060, height: 720 })
  await p.waitForSelector('[data-motion]', { state: 'detached' })
  await p.mouse.up()
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.waitForTimeout(100)
  const c = await center(p, 'Fashion')
  await p.mouse.move(c.x, c.y)
  await p.mouse.down()
  await p.mouse.move(c.x + 86, c.y - 140, { steps: 6 })
  await p.waitForSelector('[data-motion=held]')
  await p.mouse.up()
  assert.equal(await p.locator('[data-motion]').count(), 0)
  assert.ok((await center(p, 'Fashion')).x > c.x + 25)
  console.log('Keyboard, re-grab, resize interruption and reduced-motion placement passed.')
  await p.close()
  const rally = await start(1280,800)
  const roll=rally.locator('[data-prop=ball]')
  const first=await roll.boundingBox()
  await roll.click()
  await rally.waitForFunction(x=>Math.abs(document.querySelector('[data-prop=ball]').getBoundingClientRect().x-x)>3,first.x)
  const paws=await center(rally,'Boh Boh')
  await rally.mouse.move(paws.x,paws.y)
  await rally.mouse.down()
  await rally.waitForSelector('[data-motion=held]')
  await rally.mouse.up()
  await rally.waitForSelector('[data-motion]',{state:'detached'})
  const second=await roll.boundingBox()
  await roll.click()
  await rally.waitForFunction(x=>Math.abs(document.querySelector('[data-prop=ball]').getBoundingClientRect().x-x)>3,second.x)
  await rally.close()
  // Catch with the DJ is still available on previously published seven-person hills.
  const game = await start(1280, 800)
  await game.route(base.origin+'/',async route=>{
    const response=await route.fetch()
    const fixture={residents:{DJ:{}},text:{},landscape:{},lists:{},hidden:[],flowers:[]}
    const body=(await response.text()).replace('</body>','<script type="application/json" id="edition">'+JSON.stringify(fixture)+'</script></body>')
    await route.fulfill({response,body})
  })
  await game.reload()
  await game.locator('[data-guy=DJ]').waitFor()
  await game.waitForSelector('[data-ball=flight]', { timeout: 11500 })
  await game.waitForTimeout(425)
  await snap(game, 'catch')
  await game.waitForSelector('[data-ball=wind]')
  await game.waitForSelector('[data-ball=flight]')
  const receiver = await center(game, 'Fashion')
  await game.mouse.move(receiver.x, receiver.y)
  await game.mouse.down()
  await game.mouse.move(receiver.x + 65, receiver.y - 113, { steps: 5 })
  await game.waitForSelector('[data-motion=held]')
  await game.waitForSelector('[data-ball=loose]')
  await game.mouse.up()
  await game.waitForSelector('[data-ball=wait]', { timeout: 6500 })
  await game.close()
  console.log('Throw, return, pickup during flight and loose-ball recovery passed.')
  if (!wk) {
    const m = await start(390, 844)
    const cdp = await m.context().newCDPSession(m)
    const pt = await center(m, 'Fashion')
    const touch = (type, x, y) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    await touch('touchStart', pt.x, pt.y)
    await m.waitForSelector('[data-motion=held]')
    for (let i = 1; i < 12; i++) await touch('touchMove', pt.x + 4 * i, pt.y - 18 * i)
    assert.equal(await m.evaluate(() => scrollY), 0)
    await touch('touchEnd')
    await m.waitForSelector('[data-landing=sit]')
    await m.waitForSelector('[data-motion]', { state: 'detached' })
    const moved = await center(m, 'Fashion')
    await touch('touchStart', moved.x, moved.y)
    for (let i = 1; i <= 9; i++) await touch('touchMove', moved.x, moved.y - i * 18)
    await touch('touchEnd')
    await m.waitForFunction(() => scrollY > 70)
    assert.equal(await m.locator('[data-motion]').count(), 0)
    console.log('Long press lifted. Vertical swipe scrolled.')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
