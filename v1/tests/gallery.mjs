// Run the Vite gallery on loopback with npm run gallery before this test.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { names } from '../src/guys/kit.mjs'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, reducedMotion: 'reduce' })
  page.on('pageerror', (err) => errors.push(err.message))
  page.setDefaultTimeout(8000)
  await page.goto('http://127.0.0.1:5192/operations/gallery/')
  await page.waitForFunction(() => document.querySelector('output').textContent.includes('0 f'))
  const select = (id, value) => page.selectOption('#' + id, value)
  await page.click('#next')
  assert.equal(await page.inputValue('#time'), '1')
  await page.click('#prev')
  assert.equal(await page.inputValue('#time'), '0')
  for (const id of ['joints', 'bones', 'feet', 'points', 'silhouette']) await page.check('#' + id)
  await select('second', 'roundhouse')
  for (const name of [...names, 'Studio draft']) {
    await select('actor', name)
    await page.click('#next')
  }
  await select('actor', 'Muay Thai')
  for (const value of await page
    .locator('#first option')
    .evaluateAll((nodes) => nodes.map((node) => node.value))) {
    await select('first', value)
    await page.locator('#time').evaluate((el) => {
      el.value = Math.round(el.max * 0.43)
      el.dispatchEvent(new Event('input'))
    })
  }
  await select('stage', 'Hillside')
  for (const size of ['Desktop', 'Phone']) await select('size', size)
  for (const angle of [0, 90, 180]) await page.click('[data-angle="' + angle + '"]')
  await select('speed', '.25')
  await page.click('#restart')
  await page.waitForFunction(() => Number(document.querySelector('#time').value) > 1)
  await page.click('#play')
  const frame = await page.inputValue('#time')
  await page.waitForTimeout(100)
  assert.equal(await page.inputValue('#time'), frame)
  const r = await page.evaluate(async () => {
    const { loadFigures, doll } = await import('/src/guys/pose.mjs')
    const { shadowbox } = await import('/src/guys/behavior.mjs')
    const source = await loadFigures()
    const fig = doll(source, { head: 'Muay Thai', outfit: 'Muay Thai' })
    const { rig } = fig.userData
    let worst = 0,
      jump = 0,
      maxLength = 0
    const prev = [null, null]
    for (let i = 0; i < 17 * 120; i++) {
      shadowbox(rig, i / 120)
      fig.updateMatrixWorld(true)
      for (const j of [0, 1]) {
        const wrist = rig.wrists[j],
          elbow = rig.elbows[j]
        const bone = elbow.children.find((c) => c.isMesh)
        const cuff = wrist.getWorldPosition(wrist.position.clone())
        const local = bone.worldToLocal(cuff.clone())
        if (!bone.geometry.boundingBox.containsPoint(local)) throw Error('Glove outside forearm')
        worst = Math.max(worst, Math.hypot(local.x, local.z))
        const pos = rig.hands[j].getWorldPosition(cuff.clone())
        maxLength = Math.max(maxLength, pos.z)
        if (prev[j]) jump = Math.max(jump, prev[j].distanceTo(pos))
        prev[j] = pos
      }
    }
    fig.userData.dispose()
    return { worst, jump, maxLength }
  })
  console.log('Two cuffs over 2,040 poses', r)
  assert.ok(r.worst < 1e-5 && r.jump < 0.14 && r.maxLength > 0.5)
  assert.deepEqual(errors, [])
  console.log('Gallery choices, playback, comparison, overlay controls and both hillside sizes passed')
} finally {
  await browser.close()
}
