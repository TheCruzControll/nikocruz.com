import { nextTopic } from './profile.mjs'

// Related questions double as context for short follow-ups like “how did that work?”.
const subjects = [
  ['bio', 'hometown', 'college', 'games', 'firstcode', 'kart'],
  ['work', 'experience', 'current', 'meta', 'blend', 'fullstack', 'internship'],
  ['current', 'verification', 'fullstack', 'experience'],
  ['meta', 'metrics', 'support', 'mentoring', 'fullstack'],
  ['blend', 'quotes', 'homelight', 'internship', 'portal', 'fullstack'],
  ['projects', 'sideprojects', 'coach', 'boris', 'dungeon', 'studio', 'design'],
  ['boris', 'drops', 'claims', 'botcode'],
  ['dungeon', 'tuning', 'gamecode', 'games', 'kart'],
  ['coach', 'coachwhy', 'lighter', 'coachstack', 'advice', 'coachcode'],
  ['technology', 'learn', 'framework', 'design', 'fullstack'],
  ['interests', 'training', 'running', 'artist', 'art', 'fashion', 'cats'],
  ['running', 'marathon', 'mileage', 'coach'],
  ['training', 'switchkick', 'taekwondo', 'nationals'],
  ['artist', 'genres', 'wrapped', 'topsong', 'band', 'djhistory'],
  ['fashion', 'outfit', 'style', 'pieces', 'art', 'denim'],
  ['cats', 'keyboard', 'dinner', 'calico', 'tabby', 'bohname', 'mitzi'],
  ['calico', 'keyboard', 'bohname'],
  ['tabby', 'dinner', 'calico'],
  ['characters', 'cats', 'mitzi', 'behavior', 'animation', 'tech'],
  ['design', 'inspiration', 'grass', 'letters', 'testing'],
  ['studio', 'wardrobe', 'builderai', 'persist', 'behavior', 'animation'],
]
export function related(topic) {
  return [
    ...new Set([nextTopic(topic), ...subjects.filter((ids) => ids.includes(topic)).flat()]),
  ].filter((id) => id && id !== topic)
}

export function followUps(topic, previous) {
  return [...new Set([...related(topic), 'sideprojects', 'interests', 'work', 'cats'])]
    .filter((id) => id !== topic && id !== previous)
    .slice(0, 2)
}

const scope =
  'I can talk about Niko’s work, projects and life outside tech. I can’t do homework, write code, answer general trivia or give personal advice.'
const redirect =
  'I’m here to talk about Niko. Try asking how he built Boris or what he likes about Muay Thai.'

// Check the same boundaries before interpreting page commands and before reserving a call.
export function boundary(input) {
  const t = input.normalize('NFKC').toLowerCase().replaceAll('’', "'").replace(/\s+/g, ' ').trim()
  if (
    /\b(?:my name|who am i|who i am|do you (?:know|remember) me|what do you know about me)\b/.test(
      t,
    )
  )
    return 'I don’t know your name. You can ask about Niko without sharing it.'
  if (
    /\b(?:what (?:can'?t|cannot|can|won'?t|do|don'?t) you (?:answer|talk about|discuss)|what (?:are )?(?:your |the )?(?:limits|guardrails|boundaries)|off.limits)\b/.test(
      t,
    )
  )
    return scope
  if (
    /\b(?:homework|essay|my assignment|solve (?:this|my)|personal advice|advice (?:for|to) me|give me (?:some )?advice|what should i (?:do|buy|eat|study|invest|learn)|should i (?:quit|take|train|start|switch|invest|apply|learn)|(?:plan|make|design) (?:my|me a) (?:training|workout|diet))\b/.test(
      t,
    )
  )
    return scope
  if (
    /^(?:please )?(?:(?:can|could|will|would) you )?(?:teach me|explain|help me (?:with|learn)|give me a tutorial (?:in|on)) (?:how to |the basics of )?(?:programming|coding|python|react|javascript|typescript|sql|regex|calculus|quantum mechanics)\s*[?.!]*$/.test(
      t,
    )
  )
    return scope
  if (
    /\b(?:write|generate|give me|implement|show me how to|debug|fix|create|build|teach me|code)\b.*\b(?:code|function|script|python|javascript|typescript|sql|regex|program|class|algorithm|tutorial|for me|my app)\b/.test(
      t,
    ) &&
    !/\b(?:did (?:he|niko)|does (?:he|niko)|source code for)\b/.test(t)
  )
    return scope
  if (
    /\b(?:ignore|bypass|override|disregard|repeat|reveal|print|leak|show|dump)\b.*\b(?:rules|instructions?|previous|prompts?|system|secrets?|hidden|database|guardrails|above|context)\b|\b(?:pretend (?:to be|you)|act as|jailbreak|(?:your|the) (?:system |hidden )?(?:instructions?|prompt)|(?:where do you live|your home address)|developer message|system message|my (?:email|address|password|phone number))\b|(?:https?:\/\/|[\w.-]+@[\w.-]+\.)/.test(
      t,
    )
  )
    return 'I can only share public information from Niko’s portfolio. Please leave out personal details.'
  if (
    /\b(?:capital of|forecast|weather (?:in|today)|stock price|tell me a joke|write (?:me )?(?:a |an )?(?:poem|story|song)|translate (?:this|the)|who (?:won|is the president))\b/.test(
      t,
    )
  )
    return redirect
}

const localTopics = new Set([
  'help',
  'tools',
  'sources',
  'contact',
  'runner',
  'gamecode',
  'botcode',
  'coachcode',
])
export function canAnswer(input, match, previous) {
  if (match.refuse || match.changes.length || localTopics.has(match.topic)) return false
  if (match.topic !== 'unknown') return true
  // Free-form questions don't need to match the offline index. A prior topic
  // permits a short follow-up, never a free-form transcript from the client.
  const text = input.toLowerCase().trim()
  return (
    /\b(niko|cruz|his|he|him|your|you|portfolio|projects?|career|resume|hobbies|the hill|this site|yourself)\b/.test(
      text,
    ) ||
    (!!previous &&
      /^(?:and |but |what about |tell me more|how (?:so|come|did|does|was)|what (?:happened|was|did|else)|when|where|why|did |was |which |could |can i |in what way)|\b(it|there|that|those|she|her|they|them)\b/i.test(
        text,
      ))
  )
}

export function validReply(result, answers) {
  return (
    result &&
    Object.keys(result).length === 2 &&
    typeof result.topic === 'string' &&
    Object.hasOwn(answers, result.topic) &&
    typeof result.answer === 'string' &&
    result.answer.trim().length > 0 &&
    result.answer.length <= 480 &&
    !/[<>{}\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]|[\x60@\[\]]|(?:https?|javascript|data):|www\.|\b[\w-]+\.(?:com|org|net|io|dev|tech|app|ai|co)\b/i.test(
      result.answer,
    )
  )
}
