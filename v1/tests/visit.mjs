import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const root = new URL(process.env.BASE || 'http://127.0.0.1:8787')
if (!['localhost', '127.0.0.1'].includes(root.hostname))
  throw Error('Two-browser integration uses the local test store only.')
const wk = process.env.ENGINE === 'webkit'
const browser = wk
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const out = process.env.OUT || 'planning/launch/qa'
mkdirSync(out, { recursive: true })
const errors = []
async function page(state = null, mobile = true) {
  const c = await browser.newContext({
    ignoreHTTPSErrors: root.protocol === 'https:',
    ...(state ? { storageState: state } : {}),
    baseURL: root.origin,
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    hasTouch: mobile,
    isMobile: mobile,
  })
  const p = await c.newPage()
  p.setDefaultTimeout(7500)
  p.on('pageerror', (e) => errors.push(e.message))
  return p
}
const state = (p) => p.evaluate(async () => await (await fetch('/api/hill')).json())
const snap = (p, s) =>
  p.screenshot({ path: out + '/' + (wk ? 'webkit-' : '') + s + '.jpg', quality: 94, scale: 'css' })
const meet = async (p) => {
  await p.goto('/')
  await p.waitForSelector('[data-guy="Fashion"]')
  await p.waitForTimeout(900)
}
const studio = async (p, returning = false) => {
  await p.waitForSelector('.studio canvas[data-ready=true]')
  if(returning) assert.equal(await p.getAttribute('.studio','data-step'),'editor')
  else await p.click('[data-create=manual]')
  await p.waitForSelector('[data-save]:enabled')
  await p.waitForTimeout(350)
  const b = await p.locator('.studio canvas[data-ready]').boundingBox()
  assert.ok(b.height > 115 && b.width > 200)
}
const waitForOwn = async (p) => {
  await p.waitForFunction(
    () => location.pathname === '/' && document.querySelector('[data-guy=Guest][aria-expanded=true]'),
  )
  await p.waitForTimeout(930)
}
const p = await page()
let owner = p
try {
  await meet(p)
  assert.equal((await state(p)).guests.length, 0, 'Use a clean local test store')
  for (const text of ['Hey, I’m Niko!', 'Try planting flowers', 'Tap a villager', 'Meet the others, or make a character of your own!']) {
    assert.ok((await p.innerText('.speak')).includes(text))
    await p.tap('.speak')
    await p.waitForTimeout(1100)
  }
  await studio(p)
  await snap(p, 'studio390')
  await p.tap('[data-tab=body]')
  await p.tap('[data-part=head][data-pick=Cat]')
  await p.tap('[data-tab=head]')
  await p.tap('[data-part=markings][data-pick=Tabby]')
  await p.tap('[data-tab=tops]')
  await p.tap('[data-part=outfit][data-pick=Hoodie]')
  await p.selectOption('[name=name]', 'Nori')
  await p.tap('[data-tab=body]')
  await p.tap('[data-part=body][data-pick=Tiny]')
  await p.tap('[data-undo]')
  assert.equal(await p.getAttribute('[data-pick=Classic]', 'aria-pressed'), 'true')
  await p.tap('[data-redo]')
  assert.equal(await p.getAttribute('[data-pick=Tiny]', 'aria-pressed'), 'true')
  await p.tap('[data-tab=personality]')
  await p.tap('.studio-alternates:visible summary')
  await p.fill('[name=bravery]', '96')
  await p.fill('[name=energy]', '96')
  await p.tap('[data-replay=butterfly]')
  await p.waitForTimeout(530)
  await snap(p, 'play390')
  assert.equal(await p.isChecked('[name=persist]'), false)
  await p.tap('[data-save]')
  await waitForOwn(p)
  assert.match(await p.innerText('.speak'), /Private/)
  assert.equal((await state(p)).guests.length, 0)
  const b = await page(null, false)
  await meet(b)
  assert.equal(await b.locator('[data-guy=Guest]').count(), 0)
  console.log('Passed private tryout and greeting, rotating preview has dimensions.')
  await p.tap('.speak')
  await studio(p,true)
  await p.tap('[name=persist]')
  await p.tap('[data-help]')
  assert.match(await p.innerText('#persist-tip'), /24 hours/)
  await p.tap('.identity')
  await snap(p, 'share390')
  assert.equal((await state(p)).guests.length, 0)
  await p.tap('[data-save]')
  await waitForOwn(p)
  const saved = (await state(p)).guests[0]
  assert.ok(saved.mine)
  assert.equal(saved.recipe.name, 'Nori')
  assert.equal(saved.recipe.head, 'Cat')
  assert.equal(saved.recipe.markings, 'Tabby')
  assert.equal(saved.recipe.outfit, 'Hoodie')
  assert.equal(saved.recipe.energy, 96)
  assert.equal(await p.locator('[data-guy=Guest]').count(), 1)
  await snap(p, 'arrival390')
  const storage = await p.context().storageState()
  owner = await page(storage)
  await p.context().close()
  await b.reload()
  await b.waitForSelector('[data-guy=Guest]')
  const other = (await state(b)).guests[0]
  assert.equal(other.id, saved.id)
  assert.equal(other.mine, false)
  assert.deepEqual(other.recipe, saved.recipe)
  await b.locator('[data-guy=Guest]').first().click({ force: true })
  await b.waitForTimeout(1100)
  await snap(b, 'friend1440')
  assert.doesNotMatch(await b.innerText('.speak'), /Edit or remove|hours left/)
  await b.context().close()
  console.log('Passed two-browser sharing after creator closes. No ownership in the other session.')
  await owner.goto('/playground/little-guy-studio')
  await studio(owner)
  assert.equal(await owner.inputValue('[name=name]'), 'Nori')
  await owner.selectOption('[name=name]', 'Taro')
  assert.equal(await owner.isChecked('[name=persist]'), true)
  assert.match(await owner.innerText('.hill-info'), /Shared/)
  assert.equal(await owner.innerText('[data-save]'),'Update')
  await owner.tap('[data-save]')
  await waitForOwn(owner)
  const update = (await state(owner)).guests[0]
  assert.equal(update.recipe.name, 'Taro')
  assert.equal(update.expires, saved.expires)
  await owner.tap('.speak')
  await studio(owner,true)
  await owner.tap('[data-remove]')
  await owner.waitForSelector('.feedback:visible')
  assert.equal((await state(owner)).guests.length, 0)
  assert.deepEqual(errors, [])
  console.log('Passed draft recovery, edit preserving expiry, and owner removal.')
} finally {
  try {
    await owner.evaluate(async () => {
      const data = await (await fetch('/api/hill')).json()
      for (const g of data.guests)
        if (g.mine)
          await fetch('/api/hill', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: g.id }),
          })
    })
  } finally {
    await browser.close()
  }
}
