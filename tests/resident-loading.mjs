// Confirm that a version 3 hill can draw without downloading the older meshes.
// Keep legacy guest transitions on the real change path with a local-only roster.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { residents, starter } from '../src/guys/kit.mjs'

const site = new URL(process.env.SITE || 'http://localhost:5186/')
assert.ok(['localhost', '127.0.0.1'].includes(site.hostname))
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
const legacy = starter(4)
const current = { ...residents['Boh Boh'], name: 'Miso' }
let guests = []
const refresh = p => p.evaluate(async () => {
  const url = performance.getEntriesByType('resource').find(r => r.name.includes('/src/guys/client.mjs')).name
  const client = await import(url)
  await client.refresh()
})
async function open(original, reducedMotion = 'reduce') {
  const p = await browser.newPage({ reducedMotion })
  p.setDefaultTimeout(12000)
  const requests = []
  let allowScene
  const scene = new Promise(resolve => { allowScene = resolve })
  let unblock
  const ready = new Promise(resolve => { unblock = resolve })
  if (original) unblock()
  p.on('pageerror', e => errors.push(e.message))
  await p.routeWebSocket('**/*', () => {})
  await p.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (req.method() !== 'GET' || url.origin !== site.origin) return route.abort()
    if (url.pathname === '/api/hill') {
      const now = Date.now()
      const visitors = guests.map((recipe, i) => ({ recipe, id: 'guest-' + i, mine: false, expires: now + 3600000 }))
      return route.fulfill({ json: { guests: visitors, cap: 3, ttl: 86400000, now, providers: [] } })
    }
    if (url.pathname === '/src/guys/cast.bin' && !url.searchParams.has('import')) {
      requests.push(req.url())
      if (guests.length > 1) await ready
    }
    if (url.pathname === '/src/guys/scene.mjs') {
      await scene
      const response = await route.fetch()
      const body = (await response.text()).replace('const people = new Map()',
        'const people = window.testPeople = new Map();window.testView = view' + (original ? ';view.doc.residents = {Runner:{}, DJ:{}}' : ''))
      return route.fulfill({ response, body })
    }
    return route.continue()
  })
  await p.goto(site.href, { waitUntil: 'domcontentloaded' })
  // The terrain should accept keyboard input even if the resident module stalls.
  const hill = p.locator('#art.live[role=button]')
  await hill.waitFor()
  await hill.locator('picture img').evaluate(img => img.decode())
  const layers = () => hill.evaluate(el => ['picture', 'canvas'].map(tag => {
    const style = getComputedStyle(el.querySelector(tag))
    return style.visibility === 'visible' && Number(style.opacity) > 0
  }))
  assert.deepEqual(await layers(), [true, false], 'A late cast must not expose the bare meadow')
  await hill.press('Enter')
  assert.equal(await hill.getAttribute('data-flowers'), '1')
  assert.equal(await p.locator('[data-guy]').count(), 0)
  allowScene()
  await p.waitForFunction(() => window.testPeople?.size >= 6)
  assert.equal(await hill.getAttribute('data-flowers'), '1')
  await p.locator('#art.populated').waitFor()
  await hill.locator('picture').waitFor({state:'hidden'})
  assert.deepEqual(await layers(), [false, true])
  return { p, requests, unblock }
}
try {
  const { p, requests, unblock } = await open(false)
  assert.equal(requests.length, 0)
  guests = [current]
  await refresh(p)
  assert.equal(await p.locator('[data-guy="Guest"]').count(), 1)
  assert.equal(requests.length, 0)
  const started = p.waitForRequest(req => new URL(req.url()).pathname === '/src/guys/cast.bin')
  guests = [current, legacy]
  await refresh(p)
  await started
  assert.equal(await p.locator('[data-guy="Guest"]').count(), 1)
  // Replace the visitor before their meshes arrive. Only the latest may appear.
  guests = [current, starter(5)]
  await refresh(p)
  unblock()
  await p.waitForFunction(() => window.testPeople.get('guest-1')?.rig.outfit === 'DJ')
  assert.equal(requests.length, 1)
  guests = []
  await refresh(p)
  assert.equal(await p.locator('[data-guy="Guest"]').count(), 0)
  await p.close()
  const visit = await open(false, 'no-preference')
  const followsCurrentRig = () => visit.p.waitForFunction(() => {
    const host = window.testPeople.get('Fashion')
    return host.rig.modern && host.motionHistory?.has(host.rig.hinge)
  })
  await followsCurrentRig()
  const changeLook = look => visit.p.evaluate(recipe => {
    const view = window.testView, before = view.doc
    view.visiting = true
    view.doc = { ...before, residents: { Fashion: { look: recipe } } }
    view.refresh(before)
  }, look)
  await changeLook(legacy)
  await visit.p.waitForFunction(() => window.testPeople.get('Fashion').rig.outfit === 'Runner')
  assert.equal(await visit.p.evaluate(() => window.testPeople.get('Fashion').motionHistory?.size ?? 0), 0)
  await changeLook(residents.Fashion)
  await followsCurrentRig()
  assert.equal(visit.requests.length, 1)
  await visit.p.close()
  const old = await open(true)
  assert.equal(old.requests.length, 1)
  assert.deepEqual(await old.p.evaluate(() => ['Runner', 'DJ'].map(name => window.testPeople.get(name).rig.outfit)), ['Runner', 'DJ'])
  assert.deepEqual(errors, [])
  console.log('Meadow ready before models. Current residents skipped the legacy pack. Guest swaps, look changes and the original lineup each loaded it once.')
} finally {
  await browser.close()
}
