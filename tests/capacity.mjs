// Run against a fresh, isolated wrangler dev --var TTL_SECONDS:60 store.
import { chromium } from 'playwright-core'
import { starter } from '../src/guys/kit.mjs'
import assert from 'node:assert/strict'
const base = new URL(process.env.BASE || 'http://127.0.0.1:8789')
if (!['127.0.0.1', 'localhost'].includes(base.hostname))
  throw Error('Requires the isolated minute-long store')
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const path = '/playground/little-guy-studio'
async function open() {
  const p = await browser.newPage({ baseURL: base.origin, reducedMotion: 'reduce' })
  p.setDefaultTimeout(6000)
  await p.goto(path)
  await p.click('[data-create=manual]')
  await p.waitForSelector('[data-save]:enabled')
  return p
}
const get = (p) => p.evaluate(async () => await (await fetch('/api/hill')).json())
const store = (p) => p.evaluate(() => localStorage.getItem('little-guy-draft'))
try {
  const first = await open()
  const initial = await get(first)
  assert.equal(initial.ttl, 60000)
  assert.equal(initial.guests.length, 0)
  const second = await open()
  for (const [index, page] of [first, second].entries()) {
    const result = await page.evaluate(
      async (recipe) =>
        (
          await fetch('/api/hill', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ nonce: crypto.randomUUID(), recipe }),
          })
        ).status,
      starter(index),
    )
    assert.equal(result, 200)
    await page.close()
  }
  const pages = await Promise.all([open(), open()])
  for (const [i, p] of pages.entries()) {
    await p.selectOption('[name=name]', i ? 'Nori' : 'Sunny')
    await p.check('[name=persist]')
  }
  const saved = await Promise.all(pages.map(store))
  const status = await Promise.all(
    pages.map(async (p) => {
      const r = p.waitForResponse(
        (r) => r.url().endsWith('/api/hill') && r.request().method() === 'POST',
      )
      await p.click('[data-save]')
      return (await r).status()
    }),
  )
  assert.deepEqual([...status].sort(), [200, 409])
  const loser = pages[status.indexOf(409)],
    winner = pages[status.indexOf(200)]
  await loser.waitForSelector('.feedback:visible')
  assert.match(await loser.innerText('.feedback'), /full.*opens/i)
  assert.equal(await store(loser), saved[status.indexOf(409)])
  await winner.waitForSelector('[data-guy=Guest][aria-expanded=true]')
  const shared = await get(winner)
  assert.equal(shared.guests.length, 3)
  assert.equal(shared.guests.filter((g) => g.mine).length, 1)
  assert.ok((await get(loser)).guests.every((g) => !g.mine))
  console.log('Two editors raced. One Save succeeded and the other kept its draft and next opening.')
  await winner.context().setOffline(true)
  await winner.click('.open-maker')
  await winner.click('[data-create=manual]')
  await winner.selectOption('[name=name]', 'Puck')
  await winner.waitForSelector('[data-save]:disabled')
  const offline = await store(winner)
  assert.equal(JSON.parse(offline).name, 'Puck')
  await winner.context().setOffline(false)
  await winner.waitForSelector('[data-save]:enabled')
  await winner.click('[data-save]')
  await winner.waitForSelector('[data-guy=Guest][aria-expanded=true]')
  const updated = (await get(winner)).guests.find((g) => g.mine)
  assert.equal(updated.recipe.name, 'Puck')
  assert.equal(updated.expires, shared.guests.find((g) => g.mine).expires)
  console.log('An offline edit recovered without publishing until Save. Expiry stayed fixed.')
  await winner.waitForSelector('[data-guy=Guest]', { state: 'detached', timeout: 74000 })
  for (const p of pages) assert.deepEqual((await get(p)).guests, [])
  assert.equal(await store(loser), saved[status.indexOf(409)])
  console.log('All three guests expired in two sessions. The losing editor kept its draft.')
} finally {
  await browser.close()
}
