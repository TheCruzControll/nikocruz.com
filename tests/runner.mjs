import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

const base = new URL(process.env.BASE || 'http://127.0.0.1:8787')
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) throw Error('Local tests only')
const out = process.env.OUT || 'planning/launch/qa'
mkdirSync(out, { recursive: true })
const wk = process.env.ENGINE === 'webkit'
const browser = wk
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [320, 568],
    [844, 390],
  ]) {
    const touch = width < 900
    const p = await browser.newPage({
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
      baseURL: base.origin,
    })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto('/')
    const runner = p.locator('[data-guy=Runner]')
    await runner.waitFor()
    const crossing = await p.evaluateHandle(() => {
      const track = document.querySelector('[data-guy=Runner]')
      const cat = document.querySelector('[data-guy=Yuzu]')
      const sample = { out: false, ended: false, passes: [0, 0], overlap: 0 }
      function tick() {
        const a = track.getBoundingClientRect()
        const b = cat.getBoundingClientRect()
        const dx = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const dy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (dx > a.width * 0.55) sample.passes[Number(sample.out)]++
        if (dx > 0 && dy > 0) sample.overlap = Math.max(sample.overlap, (dx * dy) / (b.width * b.height))
        if (a.left >= innerWidth) sample.out = true
        if (sample.out && getComputedStyle(track).pointerEvents === 'none') sample.ended = true
        else requestAnimationFrame(tick)
      }
      tick()
      return sample
    })
    await p.waitForFunction((s) => s.passes[0] > 3, crossing)
    await p.screenshot({
      path: out + '/' + (wk ? 'webkit-' : '') + 'crossing-' + width + '.jpg',
      quality: 94,
    })
    await p.waitForFunction((s) => s.ended, crossing, { timeout: 35000 })
    const { passes, overlap } = await crossing.jsonValue()
    assert.ok(
      passes.every((n) => n > 0),
      'Cross the cat on the outbound and return runs',
    )
    assert.ok(overlap < 0.04, 'Keep even the padded hit areas separate around Yuzu')
    await runner.focus()
    await p.keyboard.press('Enter')
    await p.waitForSelector('#greeting[data-person=Runner]:visible')
    const recalled = await runner.boundingBox()
    assert.ok(recalled.x > 0 && recalled.x + recalled.width < width)
    assert.equal(await runner.evaluate((el) => getComputedStyle(el).pointerEvents), 'auto')
    assert.deepEqual(errors, [])
    console.log(
      width,
      'out and back, keyboard recall, peak Yuzu hit-area overlap',
      (100 * overlap).toFixed(2) + '%',
    )
    await p.context().close()
  }
} finally {
  await browser.close()
}
