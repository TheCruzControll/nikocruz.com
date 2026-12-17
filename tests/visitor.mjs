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
    const writes = [], legacyModels = [],
      errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (req) => {
      if (req.method() !== 'GET') writes.push(req.url())
      if (req.resourceType()==='fetch' && /\/cast(?:-[^/]+)?\.bin$/.test(new URL(req.url()).pathname))
        legacyModels.push(req.url())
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
    await page.locator('#visitor-chat').evaluate(el =>
      Promise.allSettled(el.getAnimations().map(a => a.finished)),
    )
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
    assert.ok(await page.getByRole('button', { name: 'Roll a ball to Boh Boh' }).isVisible())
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
    assert.match(await ask('Can you put a ball by the runner?'), /isn’t on the hill/)
    assert.match(await ask('Who are the cats?'), /Boh Boh.*calico.*Yuzu.*tabby/)
    assert.match(await ask('Who is the DJ?'), /character from the original lineup/)
    assert.doesNotMatch(await ask('What does Niko do outside work?'), /\bdj/i)
    await ask('Don’t move Yuzu.')
    await ask('Why does Boh Boh play with the ball?')
    await ask('Do the cats play ball?')
    await ask('Tell me how to turn the music on')
    assert.equal(await page.locator('.visit-actions').isVisible(),false)
    const prop = key => page.locator('[data-prop="'+key+'"]')
    await prop('ball').waitFor()
    const ball = await prop('ball').boundingBox()
    assert.match(await ask('Can you put a ball by Boh Boh?'), /ball toward Boh Boh/)
    await page.waitForFunction(x=>Math.abs(document.querySelector('[data-prop=ball]').getBoundingClientRect().x-x)>4,ball.x)
    assert.match(await ask('Undo'), /Undone/)
    assert.ok(Math.abs((await prop('ball').boundingBox()).x-ball.x)<1)
    assert.match(await ask('Make it sunset and have Yuzu watch the butterfly.'), /Golden hour.*butterfly near Yuzu/)
    assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--paper')), '#ffce99')
    await ask('Undo')
    assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--paper')), '')
    assert.match(await ask('Turn on the record player.'), /spinning/)
    assert.equal(await prop('music').getAttribute('aria-pressed'),'true')
    assert.equal(await prop('sound').getAttribute('aria-pressed'),'false')
    assert.match(await ask('Stop it.'), /record stopped/)
    assert.equal(await prop('music').getAttribute('aria-pressed'),'false')
    await ask('Undo')
    assert.equal(await prop('music').getAttribute('aria-pressed'),'true')
    await ask('Reset')
    assert.equal(await prop('music').getAttribute('aria-pressed'),'false')
    if (width===1440) {
      assert.match(await ask('Invite Muay Thai to the bench'), /Invited Muay Thai/)
      assert.match(await ask('Invite Tech to the bench'), /Both seats are taken/)
      await ask('Undo')
      assert.match(await ask('Invite Muay Thai to the bench'), /Invited Muay Thai/)
      await ask('Undo')
    }
    // A temporary outfit tint must preserve the current resident's species,
    // proportions and clothing, including after a change of subject.
    if(width===1440){
      assert.match(await ask('Put Yuzu in purple'), /Yuzu in purple/)
      await snap('yuzu-tint')
      assert.match(await ask('Undo'), /Undone/)
    }
    assert.match(await ask('Put Niko in red and make it sunset'), /Golden hour.*Niko in red/)
    await snap('answer')
    assert.deepEqual(legacyModels, [], 'Recoloring a resident loaded a legacy figure')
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
    const turns = []
    await page.route('**/api/hill', (r) => r.fulfill({ json: { providers: ['openai'] } }))
    await page.route('**/api/ask', (r) => {
      const turn = r.request().postDataJSON()
      turns.push(turn)
      if (turn.prompt === 'Where has Niko worked?')
        return r.fulfill({ json: { topic: 'work', answer: 'Niko went from Blend to Meta and now works at Postman.' } })
      if (turn.prompt === 'What did Niko do at each company?')
        return r.fulfill({ json: { topic: 'experience', answer: 'His work spans insurance, ads reporting and identity.' } })
      if (turn.prompt === 'What else did he do there?')
        return r.fulfill({ json: { topic: 'verification', answer: 'He built the email change flow.' } })
      if (turn.prompt === 'Who is Niko?')
        return r.fulfill({ json: { topic:'bio',answer:'Bad action',changes:['sunset'] } })
      if (turn.prompt === 'Where is Niko from?')
        return r.fulfill({ json: { topic:'hometown',answer:'<a href="https://example.net/">Bad link</a>' } })
      if (turn.prompt.includes('Boris'))
        return r.fulfill({ status: 429, headers: { 'Retry-After': '485' }, body: '{}' })
      return r.fulfill({ status: 503, body: '{}' })
    })
    assert.equal(await page.locator('#visitor-chat [type=checkbox], #visitor-chat [data-model]').count(), 0)
    assert.match(await ask("what's my name"), /I don’t know your name/)
    assert.match(await ask('what cant you answer'), /homework.*write code.*personal advice/)
    assert.match(await ask('Write a Python function to make it sunset'), /write code/)
    assert.match(await ask('What is his home address?'), /only share public/)
    await ask('Why is there a runner?')
    assert.equal(await paper(), '')
    assert.deepEqual(turns, [])
    const clear = page.getByRole('button', { name: 'Clear conversation' })
    await clear.click()
    assert.equal(await page.locator('.guide').count(), 0)
    assert.match(await ask('Where has Niko worked?'), /from Blend to Meta/)
    assert.deepEqual(turns, [{prompt:'Where has Niko worked?'}])
    assert.equal(await page.locator('.guide .from-notes').count(), 0)
    assert.equal(await page.locator('.guide a').last().getAttribute('href'), '/about')
    const suggestions = page.getByRole('group', {name: 'Follow-up questions'})
    assert.equal(await suggestions.locator('button').count(), 2)
    await page.route('**/api/ask', r => r.abort('internetdisconnected'), { times: 1 })
    await input.fill('An unrelated draft')
    await suggestions.getByRole('button', {name: 'What did Niko do at each company?'}).click()
    const reconnect = page.getByRole('button', { name: 'Retry with AI' })
    await reconnect.waitFor()
    assert(await input.evaluate(el => el === document.activeElement))
    assert.equal(await input.inputValue(), 'An unrelated draft')
    await reconnect.click()
    await page.getByText('His work spans insurance, ads reporting and identity.').waitFor()
    assert.deepEqual(turns.at(-1), {prompt:'What did Niko do at each company?', previous:'work'})
    assert.equal(await input.inputValue(), 'An unrelated draft')
    assert.equal(await page.locator('.guide .from-notes').count(), 0)
    assert.equal(await page.getByText('What did Niko do at each company?', { exact: true }).count(), 1)
    assert.match(await ask('What else did he do there?'), /email change flow/)
    assert.deepEqual(turns.at(-1), {prompt:'What else did he do there?', previous:'experience'})
    await snap('chat-followup')
    assert(await page.locator('.ask-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    await clear.click()
    assert.match(await ask('Who is Niko?'), /Niko Cruz is a software engineer/)
    assert.deepEqual(turns.at(-1), {prompt:'Who is Niko?'})
    assert.match(await ask('Where is Niko from?'), /Hayward/)
    assert.equal(await page.locator('.guide a[href*="example.net"]').count(), 0)
    assert.equal(await paper(), '')
    assert.equal(await page.locator('.visit-actions').isVisible(), false)
    assert.match(await ask('What was Boris?'), /Discord/)
    assert.match(await page.locator('.from-notes').last().innerText(), /limit reached · Try again in 9 min/)
    assert.equal(await reconnect.count(), 0)
    assert.match(await ask('What is Little Guy Studio?'), /character builder/)
    assert.equal(await page.locator('.guide .from-notes').count(), 4)
    assert.match(await ask('Ask something unusual'), /I don’t know/)
    await ask('Where has Niko worked?')
    const beforeStop = await page.locator('.guide').count()
    await page.route('**/api/ask', async (r) => {
      const turn = r.request().postDataJSON()
      turns.push(turn)
      if (!turn.prompt.includes('Blend')) return r.fallback()
      await new Promise((resolve) => setTimeout(resolve, 650))
      await r.fulfill({ status: 503, body: '{}' }).catch(() => {})
    })
    await input.fill('What did Niko build at Blend?')
    await input.press('Enter')
    await page.getByRole('button', { name: 'Stop', exact: true }).click()
    await page.getByRole('button', { name: 'Send question' }).waitFor()
    assert.equal(await page.locator('.guide').count(), beforeStop)
    assert.equal(await input.inputValue(), 'What did Niko build at Blend?')
    assert.match(await page.innerText('.ask-retry'), /Stopped/)
    assert.match(await ask('What was Boris?'), /Discord/)
    const beforeRetry = await page.locator('.guide').count()
    await input.fill('A different draft')
    await page.click('.ask-retry')
    await page.waitForFunction(n => document.querySelectorAll('.guide').length > n, beforeRetry)
    assert.deepEqual(turns.at(-1), { prompt: 'What did Niko build at Blend?', previous: 'work' })
    assert.match(await page.locator('.guide').last().innerText(), /home insurance/)
    assert.equal(await input.inputValue(), 'A different draft')
    assert.equal(await page.locator('.ask-retry').count(), 0)
    assert.equal(await page.getByText('What did Niko build at Blend?', { exact: true }).count(), 1)
    assert.ok(await input.evaluate(el => el === document.activeElement))
    await clear.click()
    assert.equal(await page.locator('.ask-retry').count(), 0)
    await page.click('.ask-close')
    await page.waitForFunction(() => !history.state?.visitorChat)
    await page.locator('nav a[href="/about"]').click()
    await page.waitForURL('**/about')
    await page.focus('.skip')
    await page.keyboard.press('Enter')
    await page.waitForURL('**/about#main')
    await page.focus('#ask-niko')
    await page.keyboard.press('Enter')
    await page.locator('#visitor-chat textarea').waitFor()
    if (!full) {
      await input.pressSequentially('What was Boris?')
      const submit = page.getByRole('button', { name: 'Send question' })
      await submit.click({ delay: 90 })
      await page.locator('.guide .from-notes').waitFor()
      assert.equal(await input.inputValue(), '')
    }
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !history.state?.visitorChat)
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.equal(await page.evaluate(() => document.activeElement.id), 'ask-niko')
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
