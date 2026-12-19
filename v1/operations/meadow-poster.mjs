// Capture a populated, neutral first frame. No guest state, speech or DOM controls.
import { chromium } from 'playwright-core'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const site = new URL(process.env.SITE || 'http://localhost:5186/')
assert.ok(['localhost', '127.0.0.1'].includes(site.hostname))
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  for (const [width, height, dpr, name] of [
    [1710, 990, 1, 'meadow'], [390, 812, 2, 'meadow-mobile'],
    [768, 960, 1.5, 'meadow-tablet'], [1280, 960, 1, 'meadow-square'],
    [1792, 800, 1, 'meadow-wide'],
  ]) {
    const page = await browser.newPage({ viewport: {width,height}, deviceScaleFactor: dpr, reducedMotion:'reduce' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.routeWebSocket('**/*', () => {})
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== site.origin || route.request().method() !== 'GET') return route.abort()
      if (url.pathname.startsWith('/api/')) return route.fulfill({json:{guests:[],providers:[]}})
      return route.continue()
    })
    await page.addInitScript(() => {
      let seed=183228
      Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
    })
    await page.goto(site.href)
    await page.locator('#art.live.populated canvas').waitFor()
    assert.equal(await page.locator('[data-guy]').count(),6)
    await page.addStyleTag({ content: `
      body * {visibility:hidden!important}
      #top, #art, #art.live canvas {visibility:visible!important}
      #art picture,#art::before,#art::after {display:none!important}
    ` })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.deepEqual(errors, [])
    const cdp=await page.context().newCDPSession(page)
    const {data}=await cdp.send('Page.captureScreenshot',{
      format:'webp',quality:86,clip:{x:0,y:0,width,height,scale:1}
    })
    writeFileSync('public/art/'+name+'.webp',Buffer.from(data,'base64'))
    console.log(name,width,height,Buffer.byteLength(data,'base64'))
    await page.close()
  }
} finally {
  await browser.close()
}
