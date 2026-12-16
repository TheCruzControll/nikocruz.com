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
    [1024, 768],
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
    assert.equal(await page.locator('#owner-edit').count(), 0)
    await snap('home')
    await open()
    await page.waitForSelector('#visitor-chat:not([hidden])')
    await snap('ask')
    const input = page.locator('#visitor-chat textarea')
    const full = width < 960
    const geometry = await page.locator('aside#visitor-chat[data-slot=sidebar]').evaluate((el) => {
      const b = el.getBoundingClientRect()
      const area = el.querySelector('.ask-scroll')
      return {
        left: b.left,
        top: b.top,
        right: b.right,
        height: b.height,
        header: document.querySelector('.main-head').getBoundingClientRect().right,
        bg: getComputedStyle(el).backgroundColor,
        inert: document.querySelector('main').inert,
        overflow: getComputedStyle(area).overflowY,
        box: area.clientHeight,
      }
    })
    assert.equal(geometry.bg, 'rgb(255, 254, 250)')
    assert.equal(geometry.inert, full)
    assert.equal(geometry.top, 0)
    assert.equal(geometry.right, width)
    assert.equal(geometry.height, height)
    assert.equal(geometry.overflow, 'auto')
    assert(geometry.box > height * 0.39)
    if (full) {
      assert.equal(geometry.left, 0)
      assert(await page.getByRole('button', { name: 'Back to page' }).isVisible())
      assert(await page.locator('.ask-close span').isVisible())
    } else {
      assert(geometry.left >= width * 0.64)
      assert(Math.abs(geometry.left - geometry.header) <= 1)
      assert(await page.getByRole('button', { name: 'Close chat' }).isVisible())
    }
    assert(await page.locator('#visitor-chat [aria-label="Send question"]').isDisabled())
    await input.fill('Unsent')
    await input.press('Shift+Enter')
    await input.press('x')
    assert.equal(await input.inputValue(), 'Unsent\nx')
    await page.click('.ask-close')
    await page.waitForFunction(() => !history.state?.visitorChat)
    assert(await page.locator('#ask-niko').evaluate((el) => el === document.activeElement))
    await open()
    assert.equal(await input.inputValue(), 'Unsent\nx')
    await input.fill('')
    const ask = async (text) => {
      await input.fill(text)
      await input.press('Enter')
      await page.waitForSelector('#visitor-chat [aria-label="Send question"]')
      return page.locator('.guide').last().textContent()
    }
    await page.getByRole('button', { name: 'Where has Niko worked?' }).click()
    assert.match(await page.locator('.guide').last().textContent(), /Postman.*Meta and Blend/)
    assert.equal(await page.locator('.guide a').last().getAttribute('href'), '/about')
    assert.match(await ask('Tell me about Little Guy Studio'), /character builder/)
    assert.match(await ask('What is his home address?'), /only share public/)
    assert.match(await ask('How big is Jupiter?'), /I don’t know/)
    await ask('Why is there a runner?')
    assert.equal(
      await page.locator('.guide p').last().innerText(),
      'Running is one of Niko’s hobbies.',
    )
    assert.match(
      await page.locator('.guide a').last().getAttribute('href'),
      /little-guy-studio#chapter-/,
    )
    assert.match(await ask('Put him in red and make it sunset'), /Golden hour.*Runner in red/)
    await snap('answer')
    assert(
      await page
        .locator('.ask-scroll')
        .evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight < 3),
      'latest answer visible',
    )
    assert(await input.evaluate((el) => el.getBoundingClientRect().bottom <= window.innerHeight))
    assert(await page.locator('.ask-scroll').evaluate((el) => el.scrollHeight > el.clientHeight))
    await page.locator('.ask-scroll').evaluate((el) => (el.scrollTop = 0))
    await page.getByRole('button', { name: 'Jump to latest' }).click()
    assert(await page.locator('.ask-scroll').evaluate((el) => el.scrollTop > 0))
    if (full) {
      await page.getByRole('button', { name: 'View changes' }).click()
      await page.waitForFunction(() => !history.state?.visitorChat)
      await open()
      assert.match(await page.locator('.guide').last().textContent(), /Golden hour/)
    }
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
    if (width === 1440) {
      assert.match(await ask('What tools do you have?'), /sky, grass/)
      assert.match(await ask('Where do your answers come from?'), /answer list/)
    }
    await page.click('.visit-actions button:first-child')
    assert.equal(await paper(), '')
    await ask('Make it night')
    await page.keyboard.press('Escape')
    await page.waitForSelector('#visitor-chat', { state: 'hidden' })
    assert.equal(await paper(), '#172036')
    await page.waitForFunction(() => !history.state?.visitorChat)
    await snap('night')
    if (full) {
      await page.evaluate(() => window.scrollTo({ top: 330, behavior: 'instant' }))
      const y = await page.evaluate(() => scrollY)
      await open()
      await page.goBack()
      await page.locator('#visitor-chat').waitFor({ state: 'hidden' })
      assert.equal(await page.evaluate(() => scrollY), y)
      assert.equal(await page.locator('main').evaluate((el) => el.inert), false)
    }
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
    assert.match(await ask('Ask something unusual'), /I don’t know/)
    await page.route('**/api/ask', async (r) => {
      await new Promise((resolve) => setTimeout(resolve, 650))
      await r.fulfill({ status: 503, body: '{}' }).catch(() => {})
    })
    await input.fill('Is there a yellow submarine?')
    await input.press('Enter')
    await page.getByRole('button', { name: 'Stop', exact: true }).click()
    await page.getByRole('button', { name: 'Send question' }).waitFor()
    assert.equal(await page.locator('.guide').count(), 1)
    await page.click('.ask-close')
    await page.waitForFunction(() => !history.state?.visitorChat)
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
