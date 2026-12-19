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
    let enabled = ['anthropic']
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
    if(width===320){
      const span=p.locator('[data-start-with] span')
      const a=await span.first().boundingBox(), b=await span.last().boundingBox()
      console.log('Outer starter label insets', a.x, width-b.x-b.width)
      assert.ok(Math.min(a.x, width-b.x-b.width)>=12)
    }
    await p.click('[data-create=ai]')
    await p.fill('textarea', 'a girl with a skirt and boots')
    const narrow = width <= 620
    assert.equal(await p.locator('[data-model], [data-menu], [data-effort]').count(), 0)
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
    await p.waitForSelector('[data-ai]:enabled')
    assert.equal(await p.locator('[data-model], [data-menu], [data-effort]').count(), 0)
    assert.doesNotMatch(await p.innerText('.composer'), /OpenAI|Anthropic|Claude|GPT/i)
    await p.click('[data-back]')
    await p.click('[data-create=manual]')
    const sizes = await p.$$eval('.tools button, .rotate button', (all) => all.map((b) => {
      const r=b.getBoundingClientRect()
      return [!!b.closest('.tools'), r.width, r.height, r.right]
    }))
    for (const [top, w, h, right] of sizes) {
      const least = !touch ? 32 : top ? 44 : 40
      assert.ok(w >= least - 0.5 && h >= least - 0.5 && right <= width + 1, width + ' tool ' + [top, w, h, right])
    }
    if (touch) {
      // Two complete rows of outfit tiles, whatever scroll the selection reveal leaves.
      await p.click('[data-tab=tops]')
      await p.waitForTimeout(320)
      const rows = await p.locator('.parts').evaluate((area) => {
        const a = area.getBoundingClientRect()
        const full = [...area.querySelectorAll('[data-part=outfit]')].map((b) => b.getBoundingClientRect())
          .filter((r) => r.top >= a.top - 1 && r.bottom <= a.bottom + 1)
        return new Set(full.map((r) => Math.round(r.top))).size
      })
      assert.ok(rows >= 2, width + ' shows ' + rows + ' full rows of tops')
      await shot(p, 'tops-' + width)
    }
    if(width<=1070) {
      const nav=p.locator('.part-nav')
      for (const delta of [1,-1]) {
        for (let i=0;i<11;i++) {
          await p.click('[data-category="'+delta+'"]')
          const fits=await nav.evaluate(n=>{
            const a=n.querySelector('[aria-selected=true]'),b=a.getBoundingClientRect()
            const t=n.querySelector('.tabstrip').getBoundingClientRect()
            return [a.dataset.tab,b.left>=t.left-1&&b.right<=t.right+1,a.scrollWidth<=a.clientWidth+1]
          })
          assert.deepEqual(fits.slice(1),[true,true],width+' '+fits.join('/'))
        }
      }
      await p.click('[data-tab=accessories]')
      await p.waitForTimeout(320)
      await shot(p,'categories-'+width)
      await p.click('[data-pick="Heart frames"]')
      await p.waitForTimeout(320)
      await shot(p, 'frames-' + width)
      const visible = await p.locator('.fit-range').evaluate(label => {
        const area = label.closest('.parts').getBoundingClientRect()
        const item = document.querySelector('[data-pick="Heart frames"]').getBoundingClientRect()
        return item.top >= area.top - 1 && label.getBoundingClientRect().bottom <= area.bottom + 1
      })
      assert.ok(visible, 'Both the selected frames and Fit directions should be in view')
      await p.click('[data-carry]')
      assert.ok(await p.locator('[data-part=prop][aria-pressed=true]').evaluate(el=>el===document.activeElement))
      await p.click('[data-part=prop][data-pick=Computer]')
      assert.equal(await p.innerText('.fit-range'),'Closer · Further')
      assert.match(await p.innerText('.scale'),/Fit both/)
      await p.waitForTimeout(320)
      await shot(p, 'carrying-' + width)
      await p.locator('.parts').evaluate((el) => (el.scrollTop = el.scrollHeight))
      const carryVisible = () => p.locator('.parts').evaluate((area) => {
        const a = area.getBoundingClientRect(), h = area.querySelector('.carry-heading')
        const item = area.querySelector('[data-part=prop]').getBoundingClientRect(), head = h.getBoundingClientRect()
        return head.top >= a.top - 1 && item.bottom <= a.bottom + 1
      })
      assert.ok(await carryVisible(), width + ' Carry heading and its first row share the view at bottom scroll')
      await p.click('[data-part=prop][data-pick=Flower]')
      await p.click('[data-undo]')
      assert.ok(await carryVisible(), width + ' Carry heading stays visible after Undo')
      assert.equal(await p.getAttribute('[data-pick=Computer]','aria-pressed'),'true')
      await shot(p,'carry-undo-'+width)
      await p.click('[data-part=hat][data-pick=None]')
      const last=p.locator('[data-part=prop]').last()
      await last.scrollIntoViewIfNeeded()
      const clearance=await last.evaluate(el=>document.querySelector('.release').getBoundingClientRect().top-el.getBoundingClientRect().bottom)
      assert.ok(clearance>=-1,'Last carried item falls below Save')
      console.log(width,'last carried item clears Save by',Math.round(clearance),'px')
      await shot(p,'last-option-'+width)
      await p.click('[data-tab=body]')
    }
    const draft = () => p.evaluate(() => localStorage.getItem('little-guy-draft'))
    await p.click('[data-part=body][data-pick=Tall]')
    const original = await draft()
    for (const tool of ['reset','shuffle']) {
      await p.click('[data-'+tool+']')
      assert.match(await p.innerText('.feedback'),new RegExp(tool,'i'))
      const visible = await p.locator('.feedback').evaluate(async el => {
        await Promise.all(el.getAnimations().map(a=>a.finished))
        return getComputedStyle(el).opacity==='1' && el.getBoundingClientRect().bottom<=innerHeight
      })
      assert.ok(visible,tool+' feedback should be readable before undo')
      await shot(p,tool+'-'+width)
      await p.locator('.feedback').getByRole('button',{name:'Undo'}).click()
      assert.equal(await draft(),original)
      assert.ok(await p.locator('[data-redo]').evaluate(el=>el===document.activeElement))
    }
    if(touch){
      await p.tap('[data-help]')
      await p.waitForSelector('#persist-tip')
      await p.tap('[data-help]')
      assert.ok(!await p.locator('#persist-tip').isVisible())
      await p.tap('[data-help]')
      await p.tap('[data-tab=body]')
      assert.ok(!await p.locator('#persist-tip').isVisible())
      await p.tap('[data-help]')
    }else await p.click('[data-help]')
    await p.waitForSelector('#persist-tip')
    await p.keyboard.press('Escape')
    assert.ok(await p.locator('.studio').isVisible())
    assert.ok(!await p.locator('#persist-tip').isVisible())
    console.log(width,'Escape dismissed privacy help and kept the editor open')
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
    if(width===844){
      await p.locator('.parts details summary').first().click()
      await p.locator('[name=bravery]').scrollIntoViewIfNeeded()
      await shot(p,'personality-'+width)
    }
    console.log(width,'all 11 panels fit, Home and End select Body and Personality, keyboard shortcuts and visibility checked')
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
