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
  const keyboard = await browser.newPage({
    baseURL: base.origin,
    viewport: { width: 1440, height: 900 },
  })
  await keyboard.goto('/')
  await keyboard.waitForSelector('[data-guy=Tech]')
  const tab = wk ? 'Alt+Tab' : 'Tab'
  for (const key of [tab, 'Enter', tab, tab]) await keyboard.keyboard.press(key)
  const target = keyboard.locator('[data-window][data-experiment="studio"]')
  await target.evaluate((el) => {
    if (document.activeElement !== el) throw Error('Keyboard did not reach the Studio link after Skip')
  })
  const origin = await keyboard.evaluate(() => window.scrollY)
  await keyboard.keyboard.press('Enter')
  await keyboard.waitForSelector('.studio canvas[data-ready]')
  await keyboard.keyboard.press('Escape')
  await keyboard.waitForURL('**/#introduction')
  await keyboard.waitForTimeout(370)
  assert.ok(await target.evaluate((el) => document.activeElement === el))
  assert.ok(Math.abs((await keyboard.evaluate(() => window.scrollY)) - origin) < 3)
  for (const path of ['/projects/nikocruz', '/projects/little-guy-studio']) {
    await keyboard.goto(path)
    await keyboard.evaluate(() => document.fonts.ready)
    const before = await keyboard.evaluate(() => document.documentElement.scrollHeight)
    await keyboard.keyboard.press('End')
    await keyboard.waitForFunction(
      () => Math.abs(scrollY + innerHeight - document.documentElement.scrollHeight) < 4,
      undefined,
      { timeout: 3000 },
    )
    await keyboard.waitForTimeout(230)
    assert.ok(
      Math.abs((await keyboard.evaluate(() => document.documentElement.scrollHeight)) - before) < 4,
    )
    assert.ok(
      await keyboard.evaluate(
        () => Math.abs(scrollY + innerHeight - document.documentElement.scrollHeight) < 4,
      ),
    )
  }
  const missing = await keyboard.goto('/missing/page')
  assert.equal(missing.status(), 404)
  await keyboard.locator('main a[href="/"]').click()
  await keyboard.waitForURL(base.origin + '/')
  await keyboard.close()
  console.log('Passed Skip to Studio and back, story scroll stability and a useful 404')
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
    const greeting = p.locator('.speak')
    for (const page of ['1', '2']) {
      if (mobile) await greeting.tap()
      else await greeting.click()
      assert.equal(await p.locator('#greeting').getAttribute('data-page'), page)
    }
    await p.click('.dismiss')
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
    await p.click('[data-create=manual]')
    await p.click('[data-tab=body]')
    await p.click('.studio-alternates:visible summary')
    await p.click('[data-template=Yuzu]')
    await p.click('[data-tab=tops]')
    await p.click('[data-part=outfit][data-pick=Hoodie]')
    await p.click('.studio [data-size]')
    await p.selectOption('[name=name]', 'Nori')
    await p.click('[data-save]')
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
    const pointsAtGuest = await p.evaluate(() => {
      const tail = document.querySelector('#greeting .tail')
      const guest = document.querySelector('[data-guy=Guest][aria-expanded=true]')
      if (getComputedStyle(tail).display === 'none')
        return getComputedStyle(guest).outlineStyle !== 'none'
      const a = guest.getBoundingClientRect(),
        b = tail.getBoundingClientRect()
      return Math.max(b.top - a.bottom, a.top - b.bottom, b.left - a.right, a.left - b.right) < 15
    })
    assert.ok(pointsAtGuest, 'Guest has a nearby pointer or a visible outline at ' + width)
    await p.click('.open-maker')
    await p.click('[data-create=manual]')
    await p.waitForSelector('[data-save]')
    assert.equal(await p.inputValue('[name=name]'), 'Nori')
    const guest = await p.evaluate(() => JSON.parse(sessionStorage.getItem('little-guy-private')))
    assert.deepEqual([guest.name, guest.head, guest.markings, guest.outfit], ['Nori', 'Cat', 'Tabby', 'Hoodie'])
    await p.keyboard.press('Escape')
    await p.waitForSelector('dialog[open]', { state: 'hidden' })
    await p.click('[data-guy="Boh Boh"]')
    await p.waitForSelector('#greeting[data-person="Boh Boh"]')
    await p.keyboard.press('Escape')
    // Saving the guest loaded a new hill. Closing a neighbor restores its welcome.
    await p.waitForSelector('#greeting[data-person="Fashion"][data-page="0"]')
    assert.match(await greeting.innerText(), /Hey, I’m Niko!/)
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
