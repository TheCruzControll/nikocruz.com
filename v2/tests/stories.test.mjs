import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { stories } from '../lib/stories.mjs';
import worker from '../worker.mjs';

const files = ['items', 'navigation'].map(name => readFileSync('public/' + name + '.js', 'utf8'));
const { items, projectLinks } = runInNewContext(files.join('\n') + '\n;({items,projectLinks})');
const env = { ASSETS: { fetch: () => new Response(null, { status: 404 }) } };
const get = (slug, method = 'GET') => worker.fetch(
  new Request('https://test.invalid/projects/' + slug + '/story', { method }), env);

// A header alone creates a selectable track with nothing to read.
function hasCaption(source) {
  const [header, ...blocks] = source.replaceAll('\r\n', '\n').split(/\n[ \t]*\n/);
  if (!/^\uFEFF?WEBVTT(?:[ \t]|$)/m.test(header.split('\n')[0])) return false;
  return blocks.some(block => {
    const lines = block.trim().split('\n');
    if (/^NOTE(?:[ \t]|$)/.test(lines[0])) return false;
    const timing = lines[0].includes('-->') ? 0 : 1;
    return /^(?:\d{2,}:)?\d{2}:\d{2}\.\d{3}\s+-->\s+(?:\d{2,}:)?\d{2}:\d{2}\.\d{3}(?:[ \t]|$)/.test(lines[timing])
      && !!lines.slice(timing + 1).join(' ').replace(/<[^>]*>/g, '').trim();
  });
}

test('a clip needs a timed caption with readable text', () => {
  const timing = '00:00.000 --> 00:01.200';
  for (const suffix of ['', timing, timing + '\n<i></i>', 'NOTE\n' + timing + '\nDraft']) {
    assert.equal(hasCaption('WEBVTT\n\n' + suffix), false);
  }
  assert.ok(hasCaption('WEBVTT\r\n\r\n1\r\n' + timing + '\r\nA bell rings.'));
});

test('project opt-ins match complete stories with local, accessible media', async () => {
  const linked = Object.keys(items).filter(key => items[key].story).map(key => projectLinks.get(key).slice(1));
  assert.deepEqual(linked.sort(), [...stories.keys()].sort());
  const text = value => assert.ok(typeof value === 'string' && value.trim());
  function asset(path) {
    assert.match(path, /^\/(?:[\w-]+\/)*[\w-]+\.[a-z0-9]+$/);
    assert.ok(existsSync('public' + path), path);
  }
  function checkMedia(media) {
    assert.ok(['image', 'clip'].includes(media.type));
    text(media.alt); text(media.caption); asset(media.src);
    for (const n of [media.width, media.height]) assert.ok(Number.isInteger(n) && n > 0);
    if (media.type === 'clip') {
      asset(media.poster); asset(media.captions);
      assert.match(media.captions, /\.vtt$/);
      assert.ok(hasCaption(readFileSync('public' + media.captions, 'utf8')), media.captions);
    }
  }
  for (const [slug, story] of stories) {
    for (const field of ['title', 'result', 'question']) text(story[field]);
    checkMedia(story.lead);
    for (const blocks of [story.decisions, story.tradeoffs, story.outcomes]) {
      assert.ok(Array.isArray(blocks) && blocks.length);
      for (const block of blocks) {
        text(block.text);
        if (block.media) checkMedia(block.media);
      }
    }
    assert.equal((await get(slug)).status, 200);
  }
});

test('unregistered stories leave asset handling and project bookmarks alone', async () => {
  assert.equal((await get('no-study')).status, 404);
  for (const hash of projectLinks.values()) {
    if (!stories.has(hash.slice(1))) assert.equal((await get(hash.slice(1))).status, 404);
  }
});

test('two synthetic studies share a script-free layout with text, captions and manual playback', async t => {
  const image = { type:'image', src:'/a.webp', alt:'A "mark"', caption:'One & two', width:800, height:450 };
  const clip = { ...image, type:'clip', src:'/b.mp4', poster:'/b.webp', captions:'/b.vtt' };
  for (const [slug, lead, media] of [['test-a', image, clip], ['test-b', clip, image]]) {
    stories.set(slug, {
      title:slug, result:'Result <x>', question:'Question?',
      decisions:[{ text:'First' }, { text:'Second', media }],
      tradeoffs:[{ text:'Alternative' }], outcomes:[{ text:'Outcome' }], lead
    });
    t.after(() => stories.delete(slug));
    const response = await get(slug), html = await response.text();
    assert.match(response.headers.get('content-type'), /^text\/html/);
    assert.match(html, /<h1>.*Result &lt;x&gt;.*Question\?.*First.*Second.*Alternative.*Outcome/s);
    assert.ok(html.includes('href="/#' + slug + '"'));
    assert.match(html, /<img [^>]*alt="A &quot;mark&quot;"/);
    assert.match(html, /<video controls playsinline preload="none" poster="\/b.webp"/);
    assert.match(html, /<track kind="captions" [^>]*src="\/b.vtt" default>/);
    assert.equal(html.match(/<figcaption>One &amp; two<\/figcaption>/g).length, 2);
    assert.doesNotMatch(html, /<script|<canvas|autoplay|\bloop\b/i);
    const head = await get(slug, 'HEAD');
    assert.equal(head.status, 200); assert.equal(head.body, null);
    assert.equal((await get(slug, 'POST')).status, 405);
  }
});
