import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const asset = file => readFileSync('public/' + file)
const resolve = createRequire(import.meta.url).resolve
const theme = asset('toe-beans.css').toString()
const html = asset('index.html').toString()

test('The shelf uses the shared theme before applying portfolio styles', () => {
  assert.match(html, /<html [^>]*class="tb"/)
  assert.match(html, /href="\/toe-beans\.css"[\s\S]+href="shelf\.css/)
  const css = asset('shelf.css').toString()
  assert.doesNotMatch(css, /@font-face/)
  assert.doesNotMatch(theme, /@import|https?:|\.tb-btn/)
  const names = new Set([...css.matchAll(/var\((--tb-[a-z0-9-]+)/g)].map(match=>match[1]))
  for(const name of ['--tb-paper','--tb-blue','--tb-ink','--tb-font-sans','--tb-font-display','--tb-font-mono']) {
    assert.ok(names.has(name),name)
  }
  for(const name of names) assert.ok(theme.includes(name+':'),name)
})

test('All three fonts, licenses and identity files come from the installed package', () => {
  const fonts = [...theme.matchAll(/url\(\.\/([\w.-]+)\)/g)].map(m=>m[1])
  assert.equal(fonts.length,3)
  const files = {
    fonts:[...fonts, 'Lora-OFL.txt','DM-Mono-OFL.txt','DM-Sans-OFL.txt'],
    identity:['mark.svg','apple-touch-icon.png','favicon.ico','favicon.svg', ...[16,32,48].map(n=>'favicon-'+n+'.png')]
  }
  for (const [folder,names] of Object.entries(files)) {
    for (const file of names) {
      const source = resolve('toe-beans-ui/'+folder+'/'+file)
      assert.ok(asset(file).equals(readFileSync(source)),file)
    }
  }
})

test('Every shelf object uses the Toe Beans model catalog and fallback artwork', async () => {
  const {runInNewContext} = await import('node:vm')
  const items = runInNewContext(asset('items.js').toString()+'\n;items')
  const catalog = JSON.parse(readFileSync(resolve('toe-beans-ui/models/catalog.json')))
  for (const id of Object.keys(items)) {
    assert.equal(catalog[id]?.animated, true, id)
  }
  for (const id of [...Object.keys(items), 'me', 'up', 'down']) {
    const fromPackage = readFileSync(resolve('toe-beans-ui/objects/'+id+'.png'))
    assert.ok(asset('posters/'+id+'.png').equals(fromPackage), id)
  }
  for (const file of ['models.js', 'trinkets.js', 'motion.js', 'stage.js']) {
    assert.ok(html.includes(file), file)
    assert.ok(asset(file).length > 0, file)
  }
  assert.doesNotMatch(html, /\.glb|toe-beans-models\.mjs/)
})
