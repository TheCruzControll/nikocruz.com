// Read-only release check. LIVE_ASK=1 explicitly permits one bounded provider turn.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const site = new URL(process.env.BASE)
const live = process.env.LIVE_ASK === '1'
assert.ok(site.origin === 'https://nikocruz.com' || /^https:\/\/nikocruz-site-staging\.[\w-]+\.workers\.dev$/.test(site.origin) || site.hostname === '127.0.0.1')
assert.ok(!live || site.origin === 'https://nikocruz.com')
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
let messages = 0
try {
  for (const [width,height] of [[1440,900],[390,844]]) {
    const page = await browser.newPage({ viewport:{width,height}, hasTouch: width<600 })
    const problems = []
    page.on('pageerror', e=>problems.push(e.message))
    page.setDefaultTimeout(24000)
    await page.route('**/*', async route => {
      const r=route.request(), url=new URL(r.url())
      if (url.origin !== site.origin) return route.abort()
      if (r.method() === 'GET') return route.continue()
      if (live && !messages && url.pathname === '/api/ask' && r.method() === 'POST') {
        messages++
        return route.continue()
      }
      problems.push(r.method() + ' ' + url.pathname)
      return route.abort()
    })
    let started, release
    const waiting = new Promise(resolve => { started = resolve })
    const hold = new Promise(resolve => { release = resolve })
    await page.route(/\/assets\/scene-[^/]+\.js$/, async r => {
      started()
      await hold
      await r.continue()
    })
    const snap = async name => {
      if (process.env.OUT) await page.screenshot({path:process.env.OUT+'/'+width+'-'+name+'.png'})
    }
    const res = await page.goto(site.href,{waitUntil:'domcontentloaded'})
    assert.equal(res.status(),200)
    await Promise.race([waiting, page.waitForSelector('#art.live')])
    await page.locator('#art.live').waitFor()
    await page.locator('#art picture img').evaluate(img=>img.decode())
    const layers = () => page.evaluate(()=>['picture','canvas'].map(k=>{
      const s=getComputedStyle(document.querySelector('#art '+k))
      return s.visibility==='visible' && s.opacity!=='0'
    }))
    assert.deepEqual(await layers(),[true,false])
    await snap('initial')
    release()
    const cast = async () => {
      await page.locator('#art.populated').waitFor()
      await page.locator('#art picture').waitFor({state:'hidden'})
      assert.deepEqual(await layers(),[false,true])
      assert.deepEqual((await page.locator('[data-guy]').evaluateAll(list=>list.map(el=>el.dataset.guy))).filter(n=>n!=='Guest').sort(),
        ['Boh Boh','Fashion','Mitzi','Muay Thai','Tech','Yuzu'])
      await page.locator('#greeting').getByText(/I’m Niko/).first().waitFor()
    }
    await cast()
    await snap('hill')
    await page.reload({waitUntil:'domcontentloaded'})
    await cast()
    await snap('reload')
    await page.click('#ask-niko')
    const ask = async text => {
      const input=page.locator('#visitor-chat textarea')
      await input.fill(text)
      await input.press('Enter')
      await page.waitForSelector('#visitor-chat [aria-label="Send question"]')
      return page.locator('.guide').last().innerText()
    }
    assert.match(await ask("What’s my name?"), /don’t know your name/)
    if (site.hostname !== 'nikocruz.com' || live && width===1440) {
      const posted = live && page.waitForResponse(r=>new URL(r.url()).pathname==='/api/ask')
      const answer=await ask('Who did Niko play as in Mario Kart as a kid?')
      console.log(width, answer)
      await snap('ask')
      assert.match(answer,/Donkey Kong/i)
      if (posted) {
        console.log('Paid question status', (await posted).status())
        assert.equal((await posted).status(),200)
        assert.doesNotMatch(answer,/From Niko’s notes/)
      } else {
        assert.match(answer,/From Niko’s notes/)
        assert.match(await ask('What did Niko build at Blend after college?'), /home insurance/)
        assert.match(await ask('Tell me more'), /Amazon SQS/)
        assert.match(await ask('Why does Yuzu yell?'), /yelling.*before mealtime/i)
      }
    }
    await page.goto(new URL('/playground/little-guy-studio',site).href)
    await page.waitForSelector('.studio canvas[data-ready]')
    assert.equal(await page.locator('[data-model], [data-effort]').count(),0)
    await snap('studio')
    assert.deepEqual(problems,[])
    console.log(site.origin,width,'populated poster, cast, reload, greeting, Ask and Studio OK')
    await page.close()
  }
  assert.equal(messages, Number(live))
} finally {
  await browser.close()
}
