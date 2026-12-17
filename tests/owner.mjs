// Exercise a real passkey ceremony against an isolated local Worker. No production writes.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { residents } from '../src/guys/kit.mjs'
const store = await mkdtemp(join(tmpdir(), 'niko-owner-'))
const child = spawn(
  './node_modules/.bin/wrangler',
  [
    'dev',
    '--local',
    '--ip',
    '127.0.0.1',
    '--port',
    '8797',
    '--persist-to',
    store,
    '--var',
    'LOCAL_OWNER:true',
  ],
  { cwd: 'server', stdio: ['ignore', 'ignore', 'inherit'] },
)
const origin = 'http://localhost:8797'
const shots = process.env.OUT
if (shots) await mkdir(shots, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const errors = []
async function open() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  page.setDefaultTimeout(6800)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error('page error', e.message)
  })
  page.on('response', (r) => {
    if (r.status() >= 400 && r.status() !== 401) console.log(r.status(), r.url().split('?')[0])
  })
  return page
}
const shot = async (page, id) => {
  if (shots) await page.screenshot({ path: join(shots, id + '.png') })
}
const page = await open()
const frame = page.frameLocator('iframe')
const originalCast = ['Fashion', 'Boh Boh', 'Yuzu', 'Muay Thai', 'Tech', 'Mitzi'].sort()
const visibleCast = root => root.locator('[data-guy]').evaluateAll(nodes => nodes.map(n => n.dataset.guy).sort())
const btn = (name, p = page) => p.getByRole('button', { name, exact: true })
const click = async (name, p) => btn(name, p).first().click()
const saved = async () => {
  await page.waitForTimeout(110)
  await page.waitForFunction(() => document.getElementById('saved').textContent === 'Saved')
}
async function saveRange(label, value) {
  await page
    .getByLabel(label, { exact: true })
    .first()
    .evaluate((el, v) => {
      el.value = v
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }, value)
}
const state = () => page.evaluate(() => fetch('/api/owner/state').then((r) => r.json()))
const dialog = () => page.locator('dialog [value=yes]').click()
try {
  let ready = false
  for (let n = 0; n < 65; n++) {
    if (child.exitCode != null) throw Error('Worker stopped')
    try {
      if ((await (await fetch(origin + '/api/owner/state')).json()).local) {
        ready = true
        break
      }
    } catch {}
    await sleep(200)
  }
  assert(ready)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })
  await page.goto(origin + '/edit')
  await click('Create a passkey')
  await frame.locator('[data-guy=Fashion]').waitFor()
  console.log('Registration and scene mounted')
  const live = await page.context().newPage()
  live.setDefaultTimeout(6000)
  const ownerReads = []
  live.on('request', (r) => {
    if (r.url().includes('/api/owner/')) ownerReads.push(new URL(r.url()).pathname)
  })
  await live.goto(origin + '/about')
  const edit = live.locator('#owner-edit')
  await edit.waitFor()
  assert(ownerReads.length && ownerReads.every((path) => path === '/api/owner/session'))
  assert.equal(await edit.getAttribute('href'), '/edit?page=%2Fabout')
  await edit.click()
  await live.locator('#desk:not([hidden])').waitFor()
  assert.equal(await live.locator('#route').inputValue(), '/about')
  await live.getByRole('button', {name:'Pages', exact:true, pressed:true}).waitFor()
  assert.equal(await btn('Pages', live).getAttribute('aria-pressed'), 'true')
  assert.equal(await live.frameLocator('iframe').locator('#owner-edit').count(), 0)
  await live.goto(origin + '/')
  assert.equal(await edit.getAttribute('href'), '/edit')
  for (const width of [1440, 1024, 844, 390, 320]) {
    await live.setViewportSize({ width, height: 800 })
    await live.evaluate(() => document.fonts.ready)
    await shot(live, 'owner-home-' + width)
    const covered = await live.evaluate(() =>
      [...document.querySelectorAll('.main-head a,.main-head button')]
        .filter((el) => {
          const r = el.getBoundingClientRect()
          return (
            r.width &&
            !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          )
        })
        .map((el) => el.textContent.trim()),
    )
    assert.deepEqual(covered, [], 'overlapping controls at ' + width)
    assert.equal(await live.evaluate(() => document.body.scrollWidth), width)
  }
  await page.bringToFront()
  await click('Settings')
  await click('Sign out')
  await edit.waitFor({ state: 'detached' })
  await click('Sign in with a passkey')
  await frame.locator('[data-guy=Fashion]').waitFor()
  await edit.waitFor()
  await live.close()
  console.log('Edit link, sign-out and sign-in across tabs with user verification passed')
  await shot(page, 'editor')
  await click('Cast')
  assert.deepEqual(await visibleCast(frame), originalCast)
  await page.locator('.lineup img').evaluateAll(images => Promise.all(images.map(i => i.decode())))
  await click('Yuzu')
  await click('Place')
  assert.equal(await page.getByLabel('Hobby', { exact: true }).inputValue(), residents.Yuzu.hobby)
  await saveRange('Energy', 63)
  await saved()
  assert.deepEqual((await state()).draft.residents.Yuzu.look, {...residents.Yuzu, energy:63})
  await click('Style')
  await page.locator('[data-part=color][data-pick=Butter]').click()
  await saved()
  const editedCat = {...residents.Yuzu, energy:63, color:'Butter'}
  assert.deepEqual((await state()).draft.residents.Yuzu.look, editedCat)
  await page.getByLabel('Wardrobe', {exact:true}).selectOption('Head')
  await page.locator('[data-part=head][data-pick=Human]').click()
  await saved()
  const changed = (await state()).draft.residents.Yuzu.look
  assert.equal(changed.head,'Human')
  assert.equal(changed.tail,'None')
  assert.equal(changed.energy,63)
  await click('Undo')
  await saved()
  assert.deepEqual((await state()).draft.residents.Yuzu.look, editedCat)
  await click('Place')
  console.log('All six portraits loaded. A trait edit kept the coat and outfit. Undo restored the animal.')
  for(const role of ['Runner','DJ']){
    await click('Add resident')
    await page.getByLabel('Starting figure').selectOption(role)
    await page.getByLabel('Name',{exact:true}).fill(role)
    await click('Add to cast')
    await frame.locator('[data-guy='+role+']').waitFor()
    await saved()
  }
  const dj = frame.locator('[data-guy=DJ]')
  const bounds = await dj.boundingBox()
  const x = bounds.x + bounds.width / 2,
    y = bounds.y + bounds.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 81, y + 12, { steps: 10 })
  await page.mouse.up()
  await saved()
  const placed = (await state()).draft.residents.DJ
  assert(placed.desktop.x > 50)
  assert.equal(placed.phone.x,47)
  await click('Phone')
  await saveRange('Across', 68)
  await saved()
  assert.equal((await state()).draft.residents.DJ.phone.x, 68)
  await click('Desktop')
  await click('Talk')
  await page.getByLabel('Line 1', { exact: true }).fill('The DJ has a new record.')
  await click('Style')
  await page.getByLabel('Wardrobe', {exact:true}).selectOption('Tops')
  await page.locator('[data-part=outfit][data-pick=Runner]').click()
  await saved()
  await shot(page, 'outfit')
  assert.equal((await state()).draft.residents.DJ.look.outfit, 'Runner')
  assert.equal((await state()).draft.residents.DJ.look.version, 2)
  assert.equal((await state()).draft.residents.DJ.dialogue[0], 'The DJ has a new record.')
  await click('Motion')
  await click('+ Create animation')
  await page.locator('dialog input').fill('Side step')
  await dialog()
  await saveRange('Left arm', 71)
  await saved()
  const current = (await state()).draft.residents.DJ
  assert.equal(current.motions[current.sequence[0]].frames[1].leftArm, 71)
  await click('Close-up')
  await click('Play loop')
  await page.waitForTimeout(350)
  await shot(page, 'motion')
  await click('Full hill')
  await saveRange('Timeline', 25)
  await click('+ Set keyframe here')
  await saveRange('Twist', 24)
  await saved()
  const clipId = current.sequence[0]
  assert.equal((await state()).draft.residents.DJ.motions[clipId].frames[1].turn, 24)
  await click('Remove keyframe')
  await click('Delete animation')
  await dialog()
  await saved()
  assert.equal((await state()).draft.residents.DJ.motions[clipId], undefined)
  await click('Undo')
  await saved()
  assert.equal((await state()).draft.residents.DJ.motions[clipId].frames.length, 3)
  await click('+ Add take')
  await page.getByLabel('Take 2', { exact: true }).selectOption('wave')
  await saved()
  assert.deepEqual((await state()).draft.residents.DJ.sequence, [clipId, 'wave'])
  await click('Edit · Side step')
  await click('← Back to sequence')
  console.log('Edited keyframes, deleted and restored a clip, then sequenced a second take')
  if (process.env.FBX) {
    await page.locator('[type=file]').setInputFiles(process.env.FBX)
    await dialog()
    await saved()
    const dj = (await state()).draft.residents.DJ
    assert(dj.motions[dj.sequence[0]].track.samples.length > 100)
    console.log('FBX imported')
  }
  console.log('Dragged and dressed a resident, changed dialogue and authored an animation')
  await click('Add resident')
  await page.getByLabel('Name', { exact: true }).fill('Aster')
  await click('Add to cast')
  await frame.locator('[aria-label="Meet Aster"]').waitFor()
  await saved()
  assert.equal((await state()).draft.cast.length, originalCast.length + 3)
  await click('Runner')
  await click('Place')
  await click('Remove resident')
  await dialog()
  await frame.locator('[data-guy=Runner]').waitFor({ state: 'detached' })
  await saved()
  assert.equal((await state()).draft.cast.length, originalCast.length + 2)
  await click('Undo')
  await frame.locator('[data-guy=Runner]').waitFor()
  await click('Redo')
  await frame.locator('[data-guy=Runner]').waitFor({ state: 'detached' })
  await click('Hill')
  await saveRange('Sunlight', 66)
  await click('Flowers')
  const art = await frame.locator('#art.live').boundingBox()
  await page.mouse.click(art.x + art.width * 0.6, art.y + art.height * 0.92)
  await saved()
  assert.equal((await state()).draft.flowers.length, 1)
  await click('Pages')
  await page.getByLabel('Name', { exact: true }).fill('Niko test <tag>')
  await saved()
  await click('Chat')
  await page.getByLabel('Question', { exact: true }).selectOption('work')
  const answer = page.getByLabel('Answer', { exact: true })
  await answer.fill('Published reply <b>text</b>.')
  await saved()
  assert.equal((await state()).draft.text['chat.work'], 'Published reply <b>text</b>.')
  await click('Cards')
  await click('+ Add entry')
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Light study')
  await page.getByLabel('Destination', { exact: true }).fill('https://example.org/')
  await page.locator('[type=file]').setInputFiles('public/cast/DJ.webp')
  await page.getByText('Image added to draft.').waitFor()
  await saved()
  const pic = (await state()).draft.lists.projects.at(-1).image
  assert.equal((await fetch(origin + '/api/pictures/' + pic)).status, 401)
  assert.equal(await (await fetch(origin + '/api/edition')).json(), null)
  console.log('Cast changes, undo/redo, lights, flowers, text, cards and private media')
  await click('Preview')
  await frame.getByText('Niko test <tag>', { exact: true }).waitFor()
  await frame.locator('[data-guy=DJ]').waitFor()
  await click('Edit')
  await click('History')
  await click('Save a preset')
  await page.locator('dialog input').fill('South hill')
  await dialog()
  await page.getByText('South hill').waitFor()
  await click('Publish')
  await dialog()
  await page.getByText(/Published. Visitors/).waitFor()
  const visitor = await open()
  await visitor.goto(origin)
  await visitor.getByText('Niko test <tag>', { exact: true }).first().waitFor()
  assert.equal((await fetch(origin + '/api/pictures/' + pic)).status, 200)
  assert.equal(await visitor.locator('#title tag').count(), 0)
  assert.equal(await visitor.locator('[data-guy=Runner]').count(), 0)
  await visitor.locator('[aria-label="Meet Aster"]').waitFor()
  await visitor.getByText('Light study').first().waitFor()
  assert(!(await visitor.content()).includes('South hill'))
  await visitor.click('#ask-niko')
  await visitor.getByRole('button', { name: 'Where has Niko worked?' }).click()
  assert.equal(await visitor.locator('.guide p').innerText(), 'Published reply <b>text</b>.')
  assert.equal(await visitor.locator('.guide b').count(), 0)
  await visitor.click('.ask-close')
  console.log('Published once, checked text escaping, protected preset and image')
  await page.reload()
  await page.locator('#desk').waitFor()
  await click('History')
  await page
    .locator('.version')
    .filter({ hasText: 'Original site' })
    .getByText('Restore to draft')
    .click()
  await dialog()
  await saved()
  await click('Publish')
  await dialog()
  await page.getByText(/Published. Visitors/).waitFor()
  await visitor.reload()
  assert.equal(await visitor.locator('#title').innerText(), 'Niko Cruz')
  await visitor.locator('[data-guy=Fashion]').waitFor()
  assert.deepEqual(await visibleCast(visitor), originalCast)
  assert.equal(await visitor.locator('[data-guy=DJ]').count(),0)
  assert.equal((await fetch(origin + '/api/pictures/' + pic)).status, 401)
  console.log('Reopened saved state, rolled back, unpublished image no longer public')
  await click('Settings')
  await saveRange('Spaces', 2)
  await click('Save live settings')
  await page.getByText('Settings saved.').waitFor()
  assert.equal((await (await fetch(origin + '/api/hill')).json()).cap, 2)
  await page.setViewportSize({ width: 390, height: 844 })
  await click('Phone')
  await click('Cast')
  await page.waitForTimeout(400)
  await shot(page, 'phone')
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 390)
  assert.deepEqual(errors, [])
  console.log('Operations and phone layout passed')
} catch (error) {
  await shot(page, 'owner-error')
  console.log((await page.locator('body').innerText()).slice(0, 420))
  throw error
} finally {
  await browser.close()
  if (child.exitCode === null) {
    const done = once(child, 'exit')
    child.kill('SIGTERM')
    await done
  }
  await rm(store, { recursive: true, force: true })
}
