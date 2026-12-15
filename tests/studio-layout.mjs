import { chromium, webkit } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = new URL(process.env.BASE || 'http://127.0.0.1:8787')
if (!['localhost', '127.0.0.1'].includes(base.hostname)) throw Error('Local previews only')
const second = process.env.ENGINE === 'webkit'
const browser = second
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const out = process.env.OUT || 'planning/studio-check'
mkdirSync(out, { recursive: true })
const result = [],
  errors = []
const shot = (p, name) =>
  p.screenshot({
    path: out + '/' + (second ? 'webkit-' : '') + name + '.jpg',
    quality: 98,
    scale: 'css',
  })
try {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    const touch = width < 900
    const p = await browser.newPage({
      baseURL: base.origin,
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
      ignoreHTTPSErrors: true,
    })
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(5000)
    let enabled = ['openai', 'anthropic']
    const writes = []
    await p.route('**/*', (r) => {
      if (r.request().method() !== 'GET') {
        writes.push(r.request().url())
        return r.abort()
      }
      if (new URL(r.request().url()).origin !== base.origin) return r.abort()
      if (r.request().url().endsWith('/api/hill'))
        return r.fulfill({
          json: { guests: [], now: Date.now(), providers: enabled, ttl: 48 * 3600 * 1000, cap: 3 },
        })
      return r.continue()
    })
    await p.goto('/playground/little-guy-studio')
    await p.waitForSelector('.studio canvas[data-ready]')
    await p.waitForTimeout(350)
    await shot(p, 'start-' + width)
    await p.click('[data-create=ai]')
    await p.fill('textarea', 'a girl with a skirt and boots')
    const narrow = width <= 620
    await p.click(narrow ? '[data-menu=both]' : '[data-menu=model]')
    await p.click('[data-model=claude-haiku-5-5]')
    if (!narrow) await p.click('[data-menu=effort]')
    await p.click('[data-effort=medium]')
    await p.click('textarea')
    await shot(p, 'compose-' + width)
    if (narrow) {
      // Simulate the VisualViewport height change independently from CSS layout.
      const reduced = height - (width === 320 ? 256 : 342)
      await p.evaluate((v) => {
        Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => v })
        window.visualViewport.dispatchEvent(new Event('resize'))
      }, reduced)
      await p.waitForTimeout(120)
      const b = await p.locator('[data-ai]').boundingBox()
      assert.ok(b.y + b.height <= reduced + 1 && b.x + b.width <= width + 1, JSON.stringify(b))
      assert.ok(await p.locator('[data-ai]').isEnabled())
      await shot(p, 'keyboard-' + width)
      await p.evaluate(() => {
        delete window.visualViewport.height
        window.visualViewport.dispatchEvent(new Event('resize'))
      })
    }
    enabled = ['openai']
    await p.reload()
    await p.waitForSelector('.studio canvas[data-ready]')
    await p.click('[data-create=ai]')
    assert.equal(await p.inputValue('textarea'), 'a girl with a skirt and boots')
    await p.waitForSelector('[data-ai]:disabled')
    assert.match(await p.innerText('[data-message]'), /available model/)
    await p.click(narrow ? '[data-menu=both]' : '[data-menu=model]')
    await p.click('[data-model=gpt-6-luna]')
    assert.ok(await p.locator('[data-ai]').isEnabled())
    await p.click('[data-back]')
    await p.click('[data-create=manual]')
    await p.focus('[data-tab=body]')
    await p.keyboard.press('End')
    assert.equal(await p.getAttribute('[data-tab=personality]', 'aria-selected'), 'true')
    await p.keyboard.press('Home')
    await p.click('[data-help]')
    assert.match(await p.innerText('#persist-tip'), /2 days/)
    await p.click('[data-tab=hair]')
    const heightOfTray = () =>
      p.locator('.parts').evaluate((el) => Math.round(el.getBoundingClientRect().height))
    const one = await heightOfTray()
    let wrapped = null
    if (narrow) {
      const style = await p.addStyleTag({ content: '.studio .tabstrip{flex-wrap:wrap}' })
      wrapped = await heightOfTray()
      await style.evaluate((el) => el.remove())
      assert.ok(wrapped < one)
    }
    for (const key of [
      'head',
      'hair',
      'eyes',
      'mouth',
      'tops',
      'bottoms',
      'shoes',
      'accessories',
      'pose',
      'personality',
    ]) {
      await p.click('[data-tab=' + key + ']')
      assert.ok(await p.locator('.sculpt canvas').isVisible())
      const fits = await p.evaluate(() => {
        const panel = document.querySelector('.parts'),
          body = document.querySelector('.studio')
        return panel.scrollWidth <= panel.clientWidth + 1 && body.scrollWidth <= body.clientWidth + 1
      })
      assert.ok(fits, key + ' overflow ' + width)
    }
    result.push({ width, height, strip: one, wrapped })
    assert.deepEqual(writes, [])
    await p.close()
  }
  console.log(result)
  writeFileSync(out + '/' + (second ? 'webkit-' : '') + 'tabs.json', JSON.stringify(result))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
