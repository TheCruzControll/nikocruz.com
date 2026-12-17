// Compare a brushed patch with the very same rendered frame without pressure.
// The second draw and readback exist only in this local browser check.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const site = new URL(process.env.SITE || 'http://localhost:5186/')
assert.ok(['localhost', '127.0.0.1'].includes(site.hostname))
const out = process.env.OUT || 'planning/villager/verification/brush'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--enable-unsafe-swiftshader'],
})
const errors = [],
  results = []
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [1920, 1080],
  ]) {
    const p = await browser.newPage({ viewport: { width, height } })
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text().slice(0, 250))
    })
    await p.routeWebSocket('**/*', () => {})
    await p.route('**/*', async (r) => {
      const req = r.request(),
        url = new URL(req.url())
      if (req.method() !== 'GET' || url.origin !== site.origin) return r.abort()
      if (url.pathname.startsWith('/api/'))
        return r.fulfill({
          json: { guests: [], providers: [], cap: 3, ttl: 86400000, now: Date.now() },
        })
      if (url.pathname !== '/src/valley.ts') return r.continue()
      const response = await r.fetch()
      const body = (await response.text()).replace(
        'renderer.render(scene, camera);',
        `
        renderer.render(scene,camera);
        window.hillTest={field,weather,scale,canvas,renderer,scene,camera};
      `,
      )
      return r.fulfill({ response, body })
    })
    await p.goto(site.href)
    await p.waitForFunction(() => window.hillTest && document.querySelector('[data-guy=Fashion]'))
    const row = await p.evaluate(async () => {
      const { field, weather, scale, canvas, renderer, scene, camera } = window.hillTest
      const { width: w, height: h } = canvas,
        rect = canvas.getBoundingClientRect()
      const x = Math.floor(w * 0.5),
        y = Math.floor(h * 0.87)
      const fire = (type, u, v) =>
        canvas.dispatchEvent(
          new PointerEvent(type, {
            clientX: rect.left + u,
            clientY: rect.top + v,
            pointerId: 1,
            pointerType: 'mouse',
            isPrimary: true,
          }),
        )
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
      const copy = document.createElement('canvas')
      copy.width = w
      copy.height = h
      const ctx = copy.getContext('2d', { willReadFrequently: true })
      const capture = () => {
        renderer.render(scene, camera)
        ctx.drawImage(canvas, 0, 0)
        return ctx.getImageData(0, 0, w, h).data
      }
      // With the ground hidden, transparent pixels measure the holes opened
      // by a brush stroke. Compare equal-size patches at different depths.
      const coverage = () => {
        const visible = scene.children.filter((child) => child.visible)
        const grass = visible.find((child) => child.material?.uniforms?.bladeHeight)
        const count = grass.geometry.instanceCount
        const full = grass.geometry.attributes.foot.count
        const time = weather.time.value
        for (const object of visible) object.visible = object === grass
        const sample = (depth, u, bend) => {
          const x = Math.round(u * w)
          const y = Math.round(h * (1 - field.sky(u) * (1 - depth)))
          const size = Math.floor(scale * 0.55)
          weather.contact.set((x - w / 2) / scale, (h - y) / scale, 1, bend)
          renderer.render(scene, camera)
          ctx.clearRect(0, 0, size, size)
          ctx.drawImage(canvas, x - (size >> 1), y - (size >> 1), size, size, 0, 0, size, size)
          const pixels = ctx.getImageData(0, 0, size, size).data
          let cover = 0
          for (let i = 3; i < pixels.length; i += 4) cover += pixels[i]
          return Math.round(100 * cover / (255 * size * size))
        }
        const rows = []
        for (const load of [1, 0.82 ** 2]) {
          grass.geometry.instanceCount = Math.ceil(full * load)
          weather.time.value = 4.8
          for (const depth of [0.18, 0.39, 0.81]) {
            const values = [0.31, 0.47, 0.575, 0.71, 0.84].map((u, i) =>
              sample(depth, u, i % 2 ? 0.82 : 0),
            )
            rows.push(Math.round(values.reduce((a, b) => a + b, 0) / values.length))
          }
        }
        grass.geometry.instanceCount = count
        for (const object of visible) object.visible = true
        weather.time.value = time
        weather.contact.set(0, 0, 0, 0)
        return rows
      }
      const grassCover = coverage()
      const paths = {}
      const compare = (label) => {
        const brush = capture()
        if (label) paths[label] = copy.toDataURL()
        const z = weather.contact.z,
          wake = weather.trail.value
        weather.contact.z = 0
        weather.trail.value = false
        const still = capture()
        weather.contact.z = z
        weather.trail.value = wake
        renderer.render(scene, camera)
        let changed = 0,
          tail = 0,
          amount = 0
        for (let i = 0; i < brush.length; i += 4) {
          const delta = Math.max(
            Math.abs(brush[i] - still[i]),
            Math.abs(brush[i + 1] - still[i + 1]),
            Math.abs(brush[i + 2] - still[i + 2]),
          )
          if (delta > 5) {
            changed++
            if ((i / 4) % w < x - 0.32 * scale) tail++
            amount += delta
          }
        }
        return { changed, tail, amount }
      }
      fire('pointermove', x, y)
      await wait(230)
      const hover = compare('hover')
      const pass = async (steps, delay, label) => {
        fire('pointerleave', x, y)
        fire('pointermove', x - scale * 1.38, y)
        for (let i = 1; i <= steps; i++) {
          await wait(delay)
          fire('pointermove', x - scale * 1.38 * (1 - i / steps), y)
        }
        await new Promise(requestAnimationFrame)
        return compare(label)
      }
      const slow = await pass(80, 14, 'slow')
      const sweep = await pass(20, 16, 'sweep')
      const fast = await pass(5, 13, 'fast')
      fire('pointerleave', x, y)
      await wait(1450)
      const still = compare()
      const measure = () => {
        const stats = (plants) =>
          ['length', 'radius'].map((key) => {
            const values = plants.map((p) => p[key] * scale).sort((a, b) => a - b)
            return [0.5, 1].map((q) =>
              Number(values[Math.floor(q * (values.length - 1))].toFixed(2)),
            )
          })
        return { wild: stats(field.blooms), planted: stats(field.roots.map((r) => r.flower)) }
      }
      const noPlant = field.roots.length
      for (const u of [0.32, 0.603, 0.21, 0.72, 0.81, 0.49, 0.9])
        field.sow(u, field.sky(u) * (0.98 - 0.37 * u))
      await wait(520)
      capture()
      paths.blooms = copy.toDataURL()
      return { hover, slow, sweep, fast, still, grassCover, noPlant, wildCount: field.blooms.length, ...measure(), paths }
    })
    for (const [key, img] of Object.entries(row.paths))
      writeFileSync(
        out + '/' + key + '-' + width + '.png',
        Buffer.from(img.split(',')[1], 'base64'),
      )
    delete row.paths
    console.log(width, JSON.stringify(row))
    results.push({ width, ...row })
    assert.equal(row.noPlant, 0)
    assert.equal(row.wildCount, width < height ? 64 : 116)
    for (const i of [0, 3]) {
      const [crest, slope, foreground] = row.grassCover.slice(i, i + 3)
      assert.ok(Math.min(crest, slope) >= foreground - 12, 'upper grass opens into bare patches')
      assert.ok(crest >= (i === 0 ? 72 : 55), 'too little blade coverage near the crest')
    }
    assert.ok(row.hover.changed > width * height * 0.002, 'hover has too little effect')
    for (const stroke of [row.slow, row.sweep, row.fast]) {
      assert.ok(stroke.tail > row.hover.tail, 'no visible trail')
      assert.ok(stroke.changed > row.still.changed * 2, 'grass failed to spring back')
    }
    assert.ok(row.planted[0][1] <= row.wild[0][1] * 1.05, 'new stems dwarf the existing flowers')
    assert.ok(row.planted[1][1] <= row.wild[1][1], 'new blooms dwarf the existing flowers')
    // The next seed replaces only the oldest. Contact has a separate bank.
    const ids = () => p.evaluate(() => window.hillTest.field.roots.map((r) => r.seed))
    for (let n = 7; n < 40; n++) await p.locator('#art').press('Enter')
    assert.deepEqual(await ids(), Array.from({length: 40}, (_, i) => i + 1))
    await p.locator('#art').press('Space')
    assert.deepEqual(await ids(), Array.from({length: 40}, (_, i) => i + 2))
    assert.equal(await p.getAttribute('#art', 'data-flowers'), '40')
    const border = p.locator('#border')
    await border.scrollIntoViewIfNeeded()
    await p.locator('.clearing.live').waitFor()
    for (let n = 0; n < 73; n++) await border.press('Enter')
    assert.equal(await p.getAttribute('.clearing', 'data-flowers'), '112')
    assert.equal(await p.getAttribute('#art', 'data-flowers'), '40')
    await p.close()
  }
  writeFileSync(out + '/brush.json', JSON.stringify(results, null, 2))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
