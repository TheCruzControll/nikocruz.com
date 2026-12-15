import { chromium, webkit } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { mkdirSync } from 'node:fs'
const base = new URL(process.env.BASE || 'http://127.0.0.1:8787')
if (!['localhost', '127.0.0.1'].includes(base.hostname)) throw Error('Local tests only')
const wk = process.env.ENGINE === 'webkit'
const browser = wk
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const out = process.env.OUT || 'planning/launch/qa'
mkdirSync(out, { recursive: true })
try {
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [1440, 900],
  ]) {
    const mobile = width < 500
    const p = await browser.newPage({
      baseURL: base.origin,
      viewport: { width, height },
      hasTouch: mobile,
      isMobile: mobile,
    })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(8000)
    await p.route('**/*', (r) =>
      r.request().method() === 'GET' && new URL(r.request().url()).origin === base.origin
        ? r.continue()
        : r.abort(),
    )
    await p.goto('/')
    await p.waitForSelector('[data-guy=Tech]')
    await p.click('#wind')
    await p.waitForSelector('#wind[aria-pressed=true]')
    await p.waitForTimeout(480)
    const first = await p.screenshot()
    await p.waitForTimeout(630)
    assert.deepEqual((await p.screenshot()).equals(first), true)
    await p.click('nav a[href="/contact"]')
    await p.waitForSelector('.clearing.live')
    await p.waitForSelector('#wind[aria-pressed=true]:visible')
    await p.click('nav a[href="/playground"]')
    const letters = p.frameLocator('iframe')
    await p.click('[data-experiment=letters]')
    await letters.locator('#art.live').waitFor()
    await letters.locator('#wind[aria-pressed=true]').waitFor()
    await letters.locator('#art').press('k')
    await letters.locator('#art').press('Enter')
    await letters.locator('#art[data-flowers="1"]').waitFor()
    await p.keyboard.press('Escape')
    await p.waitForSelector('iframe', { state: 'detached' })
    await p.click('[data-experiment=letters]')
    await letters.locator('#art.live[data-flowers="1"]').waitFor()
    await letters.locator('#wind').click()
    await p.click('.showcase__close')
    await p.waitForSelector('iframe', { state: 'detached' })
    const studio = p.locator('[data-experiment=studio]')
    await studio.click()
    await p.waitForSelector('[data-private]:enabled')
    await p.click('[data-part=head][data-pick=Yuzu]')
    await p.click('[data-part=outfit][data-pick=Runner]')
    await p.click('[data-finish=clay]')
    await p.selectOption('[name=name]', 'Nori')
    await p.click('[data-private]')
    await p.waitForSelector('[data-guy=Guest][aria-expanded=true]')
    await p.waitForSelector('#wind[aria-pressed=false]')
    await p.waitForTimeout(900)
    const hit = await p.evaluate(() => {
      const b = document.querySelector('[data-guy="Boh Boh"]'),
        r = b.getBoundingClientRect()
      return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    })
    await p.screenshot({
      path: out + '/' + (wk ? 'webkit-' : '') + 'return-' + width + '.jpg',
      quality: 94,
    })
    assert.ok(hit, 'Boh Boh is reachable with the visitor bubble open at ' + width)
    await p.click('.open-maker')
    await p.waitForSelector('[data-finish=clay][aria-pressed=true]')
    assert.equal(await p.inputValue('[name=name]'), 'Nori')
    await p.keyboard.press('Escape')
    await p.waitForSelector('dialog[open]', { state: 'hidden' })
    await p.click('[data-guy="Boh Boh"]')
    await p.waitForSelector('#greeting[data-person="Boh Boh"]')
    await p.keyboard.press('Escape')
    await p.waitForSelector('#greeting', { state: 'hidden' })
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await p.waitForSelector('#wind', { state: 'hidden' })
    await p.locator('[data-guy=Fashion]').focus()
    await p.locator('[data-guy=Fashion]').press('Enter')
    await p.waitForTimeout(200)
    assert.equal(await p.locator('.line .beat').count(), 0)
    assert.deepEqual(errors, [])
    console.log(
      width,
      'passed pause across routes, restored letters, draft and finish, guest access and reduced motion',
    )
    await p.context().close()
  }
} finally {
  await browser.close()
}
