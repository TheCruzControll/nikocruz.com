import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { defaults, names, options, valid } from '../src/guys/kit.mjs'

const base = new URL(process.env.BASE || 'http://127.0.0.1:8787')
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) throw Error('Local tests only')
const out = process.env.OUT || 'planning/refinement'
mkdirSync(out, { recursive: true })
const wk = process.env.ENGINE === 'webkit'
const browser = wk
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const errors = []
try {
  const page = await browser.newPage({ baseURL: base.origin, viewport: { width: 1440, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (r) =>
    r.request().method() === 'GET' && new URL(r.request().url()).origin === base.origin
      ? r.continue()
      : r.abort(),
  )
  // Exercise the original catalog from the same saved v2 recipe that
  // existing visitors load. Fresh v3 drafts use resident-catalog.mjs.
  await page.addInitScript(r=>localStorage.setItem('little-guy-draft',JSON.stringify(r)),defaults)
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    window.contexts = new Set()
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type.startsWith('webgl')) window.contexts.add(this)
      return get.call(this, type, ...args)
    }
  })
  await page.goto('/playground/little-guy-studio')
  await page.waitForSelector('.studio canvas[data-ready]')
  await page.click('[data-create=manual]')
  const tab = (key) => page.click('[data-tab="' + key + '"]')
  const pick = (part, value) => page.click('[data-part="' + part + '"][data-pick="' + value + '"]')
  const capture = async (part) => {
    const tiles = await page
      .locator('.tiles button[data-part="' + part + '"] canvas')
      .evaluateAll((nodes) =>
        nodes.map((el) => {
          const pixels = el.getContext('2d').getImageData(0, 0, el.width, el.height).data
          let hash = 5381,
            painted = 0
          for (let j = 0; j < pixels.length; j++) {
            hash = ((hash * 33) ^ pixels[j]) >>> 0
            if (j % 4 === 3 && pixels[j]) painted++
          }
          return { hash, painted, art: el.dataset.art }
        }),
      )
    assert.equal(tiles.length, options[part].length)
    for (const tile of tiles) assert.ok(tile.art && tile.painted > 160, JSON.stringify(tile))
    return tiles.map((tile) => tile.hash)
  }
  const browse = async (tabName, part) => {
    await tab(tabName)
    return capture(part)
  }
  const contexts = await page.evaluate(() => window.contexts.size)
  for (const [name, part] of Object.entries({
    body: 'body',
    head: 'head',
    hair: 'style',
    eyes: 'expression',
    mouth: 'mouth',
    tops: 'outfit',
    bottoms: 'bottoms',
    shoes: 'shoes',
    accessories: 'hat',
    pose: 'pose',
  })) {
    const hashes = await browse(name, part)
    if (part === 'hat') {
      await capture('detail')
      await capture('prop')
    }
    if (!['bottoms', 'shoes'].includes(part))
      assert.equal(new Set(hashes).size, hashes.length, 'duplicate ' + name)
  }
  const hair = await browse('hair', 'style')
  await tab('shoes')
  await pick('shoes', 'Boots')
  assert.deepEqual(await browse('hair', 'style'), hair)
  const shoes = await browse('shoes', 'shoes')
  await tab('hair')
  await pick('style', 'Buns')
  assert.deepEqual(await browse('shoes', 'shoes'), shoes)
  for (const [index, head] of names.entries()) {
    await tab('head')
    await pick('head', head)
    await tab('tops')
    await pick('outfit', names[(index + 3) % names.length])
    await tab('body')
    await pick('body', index % 2 ? 'Chunky' : 'Tall')
    await tab('bottoms')
    await pick('bottoms', index % 2 ? 'Skirt' : 'Jeans')
    await tab('accessories')
    await pick('hat', index % 2 ? 'Headphones' : 'Glasses')
    await pick('prop', index % 2 ? 'Record' : 'Keys')
    await tab('eyes')
    await pick('expression', 'Happy')
    await tab('mouth')
    await pick('mouth', 'Pout')
    await page.waitForTimeout(90)
    const recipe = await page.evaluate(() => JSON.parse(localStorage.getItem('little-guy-draft')))
    assert.ok(valid(recipe))
    assert.equal(recipe.style, 'Buns')
    assert.equal(recipe.shoes, 'Boots')
    assert.equal(recipe.head, head)
    assert.equal(recipe.glance, defaults.glance)
    await page
      .locator('.sculpt canvas')
      .screenshot({ path: out + '/' + (wk ? 'wk-' : '') + 'mix-' + index + '.jpg' })
  }
  assert.equal(await page.evaluate(() => window.contexts.size), contexts)
  assert.deepEqual(errors, [])
  console.log(
    'All picker illustrations painted, independent choices preserved, seven mixed figures, no new WebGL contexts.',
  )
} finally {
  await browser.close()
}
