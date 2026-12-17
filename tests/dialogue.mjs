// Exercise the real bubbles, including touch copy and returning readers.
// All edits are route-local fixtures. No owner or guest requests leave Chrome.
import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { mkdirSync } from 'node:fs'
import { empty, validEdition } from '../src/owner/schema.mjs'
import { featured } from '../src/guys/roster.mjs'
import { lines } from '../src/guys/talk.mjs'

const base = new URL(process.env.BASE || 'http://127.0.0.1:8796/')
assert.ok(['localhost', '127.0.0.1'].includes(base.hostname))
const out = process.env.OUT
if (out) mkdirSync(out,{recursive:true})
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  for (const [width, height, custom] of [[1240,800,false], [390,844,false], [320,568,false], [844,390,false], [320,640,true]]) {
    const touch = Math.min(width,height) < 600
    const page = await browser.newPage({
      viewport:{width,height}, hasTouch:touch, isMobile:touch, reducedMotion:'reduce',
    })
    page.setDefaultTimeout(6000)
    page.on('pageerror', error => errors.push(error.message))
    const doc = empty()
    if (custom) {
      doc.residents.Fashion = { dialogue:['Hello from the hill.', 'One more.', 'Ready?'] }
      doc.residents.Yuzu = { dialogue:['The bench is warm.', 'Save me a seat.'] }
      doc.residents['Muay Thai'] = { dialogue:['Private practice today.'] }
      doc.residents.Tech = { dialogue:['I fix bugs.'] }
    }
    assert.ok(validEdition(doc))
    const photos = 'https://www.instagram.com/cruzcontroll/'
    const coach = '/projects/performance-coach'
    // Intercept the new tab's first request before anything leaves the browser.
    await page.context().route('**/*',route => {
      const req = route.request()
      if (req.url() === photos)
        return route.fulfill({contentType:'text/html',body:'<title>Test destination</title>'})
      if (new URL(req.url()).origin === base.origin && req.method()==='GET') return route.continue()
      return route.abort()
    })
    await page.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url())
      if (url.origin !== base.origin || req.method() !== 'GET') {
        errors.push('Unexpected request '+url.pathname)
        return route.abort()
      }
      if (url.pathname.startsWith('/api/'))
        return route.fulfill({json:{guests:[],providers:[],cap:3,ttl:86400000,now:Date.now()}})
      if (custom && req.isNavigationRequest()) {
        const response = await route.fetch()
        const fixture = '<script id="edition" type="application/json">'+JSON.stringify(doc)+'</script>'
        return route.fulfill({response,body:(await response.text()).replace('</head>',fixture+'</head>')})
      }
      return route.continue()
    })
    await page.goto(base.href)
    const speaker = id => page.locator('[data-guy="'+id+'"]')
    const bubble = page.locator('#greeting')
    const advance = bubble.locator('.speak')
    const activate = node => touch ? node.tap() : node.press('Enter')
    await bubble.waitFor()
    const read = async (id, text) => {
      assert.equal(await bubble.getAttribute('data-person'),id)
      assert.equal(await bubble.locator('.line:visible').textContent(),text,id+' speech at '+width)
      const box = await bubble.boundingBox()
      assert.ok(box.x >= 0 && box.y >= 0 && box.x+box.width <= width+1 && box.y+box.height <= height+1)
    }
    if (!touch) {
      // Reading a neighbor's name and moving back doesn't finish a conversation.
      for (let i=0; i<3; i++) {
        await speaker('Yuzu').hover()
        await read('Yuzu',lines.Yuzu[0].join(' '))
        await page.mouse.move(20,170)
        await page.locator('#greeting[data-person=Fashion]').waitFor()
      }
    }
    // Someone can leave in the middle of a story and still get the full
    // exchange on their next visit. Niko keeps welcoming them in between.
    for (let visit=0; visit<2; visit++) {
      await activate(speaker('Boh Boh'))
      await read('Boh Boh',lines['Boh Boh'][0].join(' '))
      await activate(advance)
      await read('Boh Boh',lines['Boh Boh'][1].join(' '))
      if (touch) await bubble.locator('.dismiss').tap()
      else await page.keyboard.press('Escape')
      await read('Fashion',doc.residents.Fashion?.dialogue[0] ?? lines.Fashion[0].join(' '))
    }
    for (const {id} of featured) {
      const override = doc.residents[id]?.dialogue
      const destination = !override && {'Muay Thai':photos, Tech:coach}[id]
      const script = override || lines[id].map(parts => parts.join(' '))
      if (id==='Boh Boh' && !override) {
        assert.equal(script[0], 'Oh! I’m Boh Boh, Niko’s calico!')
        assert.deepEqual(script.slice(-2),['bbbbbbbbbbbb','I did all that with ONE paw!'])
      }
      if (id==='Yuzu' && !override) {
        assert.equal(script[0], 'I’m Yuzu, Niko’s tabby.')
        assert.equal(script.at(-1), 'Maybe he’ll tell you somethin’ different.')
      }
      if (id==='Mitzi') assert.equal(script[1], 'I’m Niko’s fiancée’s favorite villager.')
      if (id === 'Fashion' && !override) {
        assert.equal(script[0], 'Hey, I’m Niko!')
        assert.equal(script[1], 'Try planting flowers or rolling the ball.')
        script[2]=(touch?'Tap':'Choose')+' a villager to learn more about me.'
        assert.equal(script[3], 'Meet the others, or make a character of your own!')
      }
      for (let visit=1; visit<=3; visit++) {
        if (id!=='Fashion' || visit!==1) await activate(speaker(id))
        for (const [index, text] of script.entries()) {
          if (index) await activate(advance)
          await read(id,text)
          const linked = destination && index===script.length-1
          assert.equal(await bubble.getByRole('link').count(), linked ? 1 : 0)
          if (out && visit===1 && !custom && [390,1240].includes(width) && (linked || id==='Mitzi' && index===1))
            await page.screenshot({path:out+'/'+id.replaceAll(' ','-')+'-'+width+'.png'})
          if (text==='bbbbbbbbbbbb')
            assert.ok(await bubble.getByRole('img',{name:'A row of twelve lowercase B’s'}).isVisible())
        }
        if (id==='Fashion') {
          assert.equal(await advance.getAttribute('aria-haspopup'),'dialog')
          await page.keyboard.press('Escape')
        } else if (destination) {
          const link = bubble.getByRole('link',{name:destination===coach ? /Performance Coach/ : /View on Instagram/})
          assert.equal(await link.getAttribute('href'),destination)
          if (!touch) assert.ok(await link.evaluate(el=>document.activeElement===el))
          if (visit===1) {
            const [tab] = await Promise.all([page.waitForEvent('popup'),activate(link)])
            await tab.waitForLoadState()
            assert.equal(tab.url(),new URL(destination,base).href)
            if (destination===photos) assert.equal(await tab.title(),'Test destination')
            else {
              assert.equal(await tab.locator('h1').textContent(),'Performance Coach')
              assert.equal(await tab.getByRole('link',{name:/All projects/i}).getAttribute('href'),'/projects')
              assert.ok(await tab.locator('h1').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
              if (out) await tab.screenshot({path:out+'/coach-'+width+'.png'})
            }
            assert.equal(await tab.evaluate(()=>window.opener),null)
            await tab.close()
          }
          if (touch) await bubble.locator('.dismiss').tap()
          else await page.keyboard.press('Escape')
        } else {
          assert.equal(await advance.locator('.hint span').innerText(),'Done')
          await activate(advance)
        }
        assert.ok(!await bubble.isVisible())
      }
    }
    console.log(width,'two interrupted visits, six residents, three complete conversations each, custom copy:',custom)
    await page.close()
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
