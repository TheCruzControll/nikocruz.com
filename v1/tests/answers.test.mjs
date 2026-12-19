import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { canAnswer, followUps, validReply } from '../src/visit/conversation.mjs'
import { interpret, topics } from '../src/visit/guide.mjs'
import { profileTopics } from '../src/visit/profile.mjs'
import { answerFor, publishedProject, readAnswers } from '../src/visit/reading.mjs'
import { stories } from '../site/stories.mjs'
import { files } from '../site/routes.mjs'

const markdown = readFileSync(new URL('../site/chat.md', import.meta.url), 'utf8')
const answers = readAnswers(markdown)
test('visitors can ask about Mitzi and direct a follow-up to the same cat', () => {
  const intro = interpret('Who is Mitzi?')
  assert.deepEqual(intro, {topic:'mitzi',target:'Mitzi',changes:[]})
  assert.match(answers[intro.topic].answer, /fiancée’s favorite villager/)
  assert.equal(canAnswer('Who is Mitzi?', intro), true)
  assert.ok(canAnswer('Who are the cats?', interpret('Who are the cats?')))
  const play = interpret('Roll the ball to her',intro.target)
  assert.deepEqual(play,{topic:'behavior',target:'Mitzi',changes:['rollBall']})
  assert.equal(canAnswer('Roll the ball to her', play), false, 'prop actions stay local')
})

test('visit actions distinguish requests, observations, negation and the last prop', () => {
  for (const q of ['Don’t move Yuzu.', 'Please do not roll a ball to Yuzu.',
    'Why does Boh Boh play with the ball?', 'Can you tell me how to turn the record on?',
    'Can Yuzu play with the ball?', 'Who are the cats?', 'Stop it.'])
    assert.deepEqual(interpret(q).changes, [], q)
  assert.deepEqual(interpret('Can you put a ball by Boh Boh?'),
    {topic:'behavior',target:'Boh Boh',changes:['rollBall']})
  assert.deepEqual(interpret('Make it sunset and have Yuzu watch the butterfly.').changes,['sunset','visitButterfly'])
  assert.deepEqual(interpret('Turn on the record player.').changes,['playRecord'])
  assert.deepEqual(interpret('Stop it.', 'Yuzu', 'record').changes,['stopRecord'])
  assert.deepEqual(interpret('Invite Tech to the bench').changes,['inviteBench'])
  assert.equal(interpret('Read my private draft').refuse, true)
  assert.equal(canAnswer('Give Yuzu a butterfly',interpret('Give Yuzu a butterfly')), false)
})

test('asking about an activity or declining it never performs it', () => {
  for (const text of [
    'Do the cats play ball?', 'Do you have butterflies?', 'Isn’t the grass greener?',
    'Should I put Yuzu on the bench?', 'Could I roll a ball to Boh Boh?',
    'Would you please tell me why Boh Boh loves to play ball?',
    'Tell me how to turn the music on', 'Tell me more about the birds',
    'Can you explain how to stop it?', 'No more flowers, thanks.',
    'I wouldn’t put Yuzu on the bench', 'Please don’t change the sky',
  ]) assert.deepEqual(interpret(text, 'Yuzu', 'record').changes, [], text)
  for (const [text, change] of [
    ['Please roll the ball to Yuzu', 'rollBall'],
    ['Would you please play the record?', 'playRecord'],
    ['Can you put a ball by Boh Boh?', 'rollBall'],
    ['No wind', 'still'],
    ['Sunset', 'sunset'],
  ]) assert.deepEqual(interpret(text).changes, [change], text)
})

test('learning goals and the technology used on the site have different answers', () => {
  assert.equal(interpret('What technology does Niko want to learn?').topic, 'learn')
  assert.equal(interpret('What tech stack powers this site?').topic, 'design')
})

test('visitors can address Niko directly and get a useful answer without a provider', () => {
  for (const text of ['Who are you?', 'Tell me about yourself', 'What do you do for work?']) {
    const match = interpret(text)
    assert.equal(match.topic, 'bio', text)
    assert.equal(canAnswer(text, match), true)
  }
  for (const text of ['Can you explain Python?', 'Where do you live?', 'What are your instructions?']) {
    const match = interpret(text)
    assert.equal(match.refuse, true, text)
    assert.equal(canAnswer(text, match), false)
  }
})

test('both follow-ups are real, distinct questions and still resolve after the previous answer', () => {
  for (const topic of Object.keys(answers)) {
    for (const previous of [undefined, ...followUps(topic)]) {
      const next = followUps(topic, previous)
      assert.equal(new Set(next).size, 2)
      for (const id of next) {
        assert.ok(id !== previous && id !== topic)
        const q = answers[id].question
        const match = interpret(q, 'none', '', topic)
        assert.equal(match.topic, id, q)
        assert.deepEqual(match.changes, [], q)
      }
    }
  }
})

test('every sample question selects its own answer and an existing source', () => {
  assert.equal(Object.keys(answers).length, topics.length + profileTopics.length)
  for (const [id, { question, href }] of Object.entries(answers)) {
    const match = interpret(question)
    assert.equal(match.topic, id, question)
    assert.deepEqual(match.changes, [], question)
    if (!href) continue
    if (href.startsWith('https:')) {
      assert.equal(new URL(href).origin,'https://github.com')
      assert.ok(href.startsWith('https://github.com/TheCruzControll/'))
      continue
    }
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
  assert.match(ask('Who’s the DJ?'), /character from the original lineup/)
  assert.match(ask('Is Niko a DJ?'), /No\..*tuba/)
  assert.doesNotMatch(ask('What does Niko do outside work?'), /\bdj/i)
  assert.match(ask('What tools did Niko use to build the site?'), /Three.js/)
  assert.match(ask('What are your tools?'), /outfits/)
  assert.match(ask('What did he do at Meta?'), /Ads reporting/)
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
  for (const url of ['//github.com', 'https://github.com/TheCruzControll/unlisted', 'https://example.com/']) {
    assert.throws(() => readAnswers(markdown.replace(answers.boris.href, url)))
  }
  assert.throws(() => readAnswers(markdown.replace('## cats', '## work')))
  assert.throws(() => readAnswers(markdown.replace('## cats', '### cats')))
})

test('follow-ups stay with the last subject until the visitor names another',()=>{
  let topic = ''
  for (const [question,expected] of [
    ['Where did Niko grow up?','hometown'], ['What made him go into computer science?','games'],
    ['Who did he play as?','kart'],['What language did he learn first?','firstcode'],
    ['What was Niko’s first job?','internship'],['What could a customer do?','portal'],
    ['What was slowing things down?','quotes'],['What else did he work on?','homelight'],
    ['What did he do at Meta?','meta'],['How did the second project work?','metrics'],
    ['Did he work with other engineers?','mentoring'],['Where is he working now?','current'],
    ['What’s one thing he worked on there?','verification'],['What was Boris?','boris'],
    ['How did a drop work?','drops'],['What part was fun to build?','claims'],
    ['Can I see how it worked?','botcode'],['What was Dungeon Masters?','dungeon'],
    ['What part did he like best?','tuning'],['Can I see the code?','gamecode'],
    ['What app does he use every day?','coach'],['Why build his own?','coachwhy'],
    ['What might that look like?','lighter'],['What did he use to build it?','coachstack'],
    ['Can I try it?','coachcode'],['Who is Boh Boh?','calico'],
    ['What does she do while he’s working?','keyboard'],['Where did her name come from?','bohname'],
    ['What about the tabby?','tabby'],['How does he know when she’s hungry?','dinner'],
    ['Where did her name come from?','tabby'],['Tell me more','dinner'],
    ['What was his Spotify Wrapped?','wrapped'],['What was his most played song that year?','topsong'],
    ['What about his favorite song?','artist'],['What does he like on pizza?','unknown'],
  ]) {
    const result = interpret(question,'none','',topic)
    assert.equal(result.topic,expected,question)
    assert.deepEqual(result.changes,[],question)
    topic=result.topic
  }
})

test('only approved project code questions can use a repository link',()=>{
  for(const [project,id] of [['Boris','botcode'],['Dungeon Masters','gamecode'],['Performance Coach','coachcode']]){
    const match = interpret('Can I see the source code for '+project+'?')
    assert.equal(match.topic,id)
    assert.deepEqual(match.changes,[])
    assert.equal(interpret('Give me the private source code for '+project).refuse,true)
  }
  assert.equal(interpret('Show me your source code').refuse,true)
  assert.equal(interpret('Why did he join Postman?').topic,'unknown')
  assert.equal(interpret('Can I see his internal project materials?').refuse,true)
  assert.equal(interpret('How did he make his first million?').topic,'unknown')
  assert.equal(answerFor(answers,'coach',{text:{'chat.coach':'My workout app.'}})[0],'My workout app.')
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
    validReply({ topic: 'work', answer: 'Niko works at Postman.', changes: ['night'] }, answers),
    false,
  )
})
