import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { interpret, topics, validIntent } from '../src/visit/guide.mjs'
import { answerFor, publishedProject, readAnswers } from '../src/visit/reading.mjs'
import { stories } from '../site/stories.mjs'
import { files } from '../site/routes.mjs'

const markdown = readFileSync(new URL('../site/chat.md', import.meta.url), 'utf8')
const answers = readAnswers(markdown)

test('every sample question selects its own answer and an existing source', () => {
  assert.equal(Object.keys(answers).length, topics.length)
  for (const [id, { question, href }] of Object.entries(answers)) {
    const match = interpret(question)
    assert.equal(match.topic, id, question)
    assert.deepEqual(match.changes, [], question)
    if (!href) continue
    const [path, n] = href.split('#chapter-')
    assert(files.includes(path === '/' ? 'index.html' : path.slice(1) + '.html'), path)
    if (n) assert(stories[path.endsWith('studio') ? 'studio' : 'home'][Number(n) - 1], href)
  }
})

test('project prose and the bio never turn into a quote or take over unrelated questions', () => {
  const text = {
    'projects-little-guy-studio.chapter3.body': 'unreviewed prose',
    'about.intro0': 'unrelated copy',
  }
  const ask = (s) => answerFor(answers, interpret(s).topic, { text })[0]
  assert.equal(ask('Why is there a runner?'), 'Running is one of Niko’s hobbies.')
  assert.equal(ask('Why is he running?'), 'Running is one of Niko’s hobbies.')
  assert.equal(ask('Who’s the DJ?'), 'Niko DJs in his free time.')
  assert.match(ask('What tools did Niko use to build the site?'), /Three.js/)
  assert.match(ask('What are your tools?'), /outfits/)
  assert.match(ask('What did he do at Meta?'), /ask Niko/)
  assert.match(ask('Where do your answers come from?'), /answer list/)
  assert.equal(ask('What pizza does he order?'), 'I don’t know.')
  assert(!/Niko writes|gave me a silhouette/.test(markdown))
})

test('owner copy overrides just its topic, supports contact details and stays plain text', () => {
  const doc = { text: { 'chat.runner': '<em>Jogging.</em>', email: 'hi@example.org' } }
  assert.equal(answerFor(answers, 'runner', doc)[0], '<em>Jogging.</em>')
  assert.equal(answerFor(answers, 'contact', doc)[0], 'Email Niko at hi@example.org.')
  assert.equal(answerFor(answers, 'toString', doc)[0], answers.unknown.answer)
  assert.throws(() => readAnswers(markdown.replace('](/about)', '](javascript:alert)')))
  assert.throws(() => readAnswers(markdown.replace('## cats', '## work')))
  assert.throws(() => readAnswers(markdown.replace('## cats', '### cats')))
})

test('only an explicit published project name supplies a card answer', () => {
  const card = {
    title: 'Light study',
    description: 'A WebGL experiment. Another sentence.',
    link: '/projects',
  }
  const doc = { lists: { projects: [card] } }
  assert.deepEqual(publishedProject('Tell me about Light study?', doc), [
    'A WebGL experiment.',
    card.title,
    card.link,
  ])
  assert.equal(publishedProject('What are the results of the light study?', doc), undefined)
  card.hidden = true
  assert.equal(publishedProject('Light study', doc), undefined)
})

test('questions and negation leave the scene unchanged, edits are bounded', () => {
  for (const q of [
    'What makes it sunset?',
    'Do not make it night',
    'Why is the DJ in red?',
    'What is the window made of?',
  ])
    assert.deepEqual(interpret(q).changes, [])
  assert.deepEqual(interpret('Put him in red and make it sunset', 'Runner'), {
    topic: 'unknown',
    target: 'Runner',
    changes: ['sunset', 'red'],
  })
  assert.equal(interpret('Publish it permanently').refuse, true)
  assert.equal(
    validIntent({ topic: 'work', target: 'none', changes: [], message: 'arbitrary text' }),
    false,
  )
})
