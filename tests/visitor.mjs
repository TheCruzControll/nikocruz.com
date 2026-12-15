import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
const origin = new URL(process.env.BASE || 'http://127.0.0.1:8790')
if (!['localhost', '127.0.0.1'].includes(origin.hostname)) throw Error('Local tests only')
const browser = await (process.env.ENGINE === 'webkit'
  ? webkit.launch()
  : chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] }))
const out = process.env.OUT
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [320, 568],
    [844, 390],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390 })
    const writes = [],
      errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (req) => {
      if (req.method() !== 'GET') writes.push(req.url())
    })
    page.setDefaultTimeout(5500)
    const go = () => page.goto(origin.href)
    await go()
    await page.waitForSelector('[data-guy=Fashion]')
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width)
    const covered = await page.evaluate(() =>
      [...document.querySelectorAll('.main-head a, .main-head button')]
        .filter((el) => {
          const r = el.getBoundingClientRect()
          return (
            r.width &&
            !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          )
        })
        .map((el) => el.outerHTML.slice(0, 60)),
    )
    assert.deepEqual(covered, [])
    const open = () => page.click('#ask-niko')
    const snap = async (name) => {
      if (out) await page.screenshot({ path: out + '/' + name + '-' + width + '.png' })
    }
    await snap('home')
    await open()
    await page.waitForSelector('#visitor-chat:not([hidden])')
    await snap('ask')
    const input = page.locator('#visitor-chat form input')
    const ask = async (text) => {
      await input.fill(text)
      await input.press('Enter')
      await page.waitForSelector('#visitor-chat [aria-label="Send question"]')
      return page.locator('.guide').last().textContent()
    }
    assert.match(await ask('Where has Niko worked?'), /Postman.*Meta and Blend/)
    assert.equal(await page.locator('.guide a').last().getAttribute('href'), '/about')
    assert.match(await ask('Tell me about Little Guy Studio'), /illustrated/)
    assert.match(await ask('What is his home address?'), /only share public/)
    assert.match(await ask('How big is Jupiter?'), /couldn’t find/)
    await ask('Why is there a runner?')
    assert.match(
      await page.locator('.guide a').last().getAttribute('href'),
      /little-guy-studio#chapter-/,
    )
    assert.match(await ask('Put him in red and make it sunset'), /Golden hour.*Runner in red/)
    await snap('answer')
    const paper = () =>
      page.evaluate(() => document.documentElement.style.getPropertyValue('--paper'))
    assert.equal(await paper(), '#ffce99')
    assert.match(await ask('Publish these changes permanently'), /only share public/)
    if (width === 1440) {
      const second = await browser.newPage()
      await second.goto(origin.href)
      await second.waitForSelector('[data-guy=Fashion]')
      assert.equal(
        await second.evaluate(() => document.documentElement.style.getPropertyValue('--paper')),
        '',
      )
      assert.equal(await second.locator('#visitor-chat').count(), 0)
      await second.close()
      await page.bringToFront()
      assert.equal(await paper(), '#ffce99')
    }
    await page.click('.visit-actions button:first-child')
    assert.equal(await paper(), '')
    await ask('Make it night')
    await page.keyboard.press('Escape')
    await page.waitForSelector('#visitor-chat', { state: 'hidden' })
    assert.equal(await paper(), '#172036')
    await snap('night')
    assert.deepEqual(writes, [])
    await go()
    assert.equal(await paper(), '')
    assert.equal(await page.locator('#visitor-chat').count(), 0)
    assert(
      !(await page.evaluate(() =>
        JSON.stringify([localStorage, sessionStorage]).includes('Jupiter'),
      )),
    )
    await open()
    await page.route('**/api/ask', (r) => r.fulfill({ status: 503, body: '{}' }))
    await page.route('**/api/hill', (r) => r.fulfill({ json: { providers: ['openai'] } }))
    await page.check('#visitor-chat [type=checkbox]')
    assert.match(await ask('Ask something unusual'), /couldn’t find/)
    await page.click('.ask-close')
    await page.locator('nav a[href="/about"]').click()
    await page.waitForURL('**/about')
    assert.deepEqual(errors, [])
    console.log(
      width,
      'chat, citations, refusal, local editing, reset on reload and failure recovery passed',
    )
    await page.close()
  }
} finally {
  await browser.close()
}
