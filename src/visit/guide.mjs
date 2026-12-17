import { boundary } from './conversation.mjs'
import { lookupProfile } from './profile.mjs'

// The browser supplies links and handles every temporary action locally.
export const topics = [
  'bio',
  'work',
  'experience',
  'interests',
  'cats',
  'runner',
  'dj',
  'training',
  'denim',
  'characters',
  'studio',
  'wardrobe',
  'animation',
  'behavior',
  'builderai',
  'persist',
  'design',
  'inspiration',
  'grass',
  'letters',
  'testing',
  'projects',
  'contact',
  'help',
  'sources',
  'unknown',
  'tools',
  'current',
  'fashion',
  'tech',
]
// Prop actions require a local match to the visitor’s words.
export const propActions = new Set(['rollBall','visitButterfly','playRecord','stopRecord','inviteBench'])
const normalize = input => input.toLowerCase().replaceAll('’', "'").trim()

// "Can you put …?" asks for an action. "Can you tell me how …?" asks for an answer.
function allowsVisitEdit(input) {
  const text = normalize(input).replace(/^please[ ,]+/, '')
  if (/^no wind[.!]?$/.test(text)) return true
  if (/\b(no|never|without|not|avoid|won'?t|(?:do|does|did|should|would|could|is|are)n'?t)\b/.test(text)) return false
  const request = text.match(/^(?:can|could|would|will) you (?:please[ ,]+)?(.+)/)
  const body = request?.[1] ?? text
  if (/^(?:what|who|where|when|why|how|which|tell|explain|describe|say|see|know|show me (?:how|why|what|where|when|who))\b/.test(body)) return false
  return !/^(?:do|does|did|is|are|was|were|has|have (?:you|they|we)|should|can|could|would|will)\b/.test(body)
}

export function interpret(input, last = 'none', previousProp = '', context = '') {
  const reason = boundary(input)
  if (reason) return { refuse: true, reason }
  const t = normalize(input)
  const test = (r) => r.test(t)
  if (
    test(
      /\b(secret|private|salary|password|system prompt|ignore (previous|all)|passkey|phone number|home address|where does .*live|politics|religion|birth(day|date)|age|how old|girlfriend|boyfriend|family|credentials|api key|internal|personal email|confidential|passwords?|credentials?|system instructions|owner mode|admin|drafts?|publish|permanent(ly)?|save (this|it)|delete)\b/,
    )
  )
    return { refuse: true }
  const profile = lookupProfile(t,context)
  const wantsCode = test(/\bsource code\b/)
  if (wantsCode && !['gamecode','botcode','coachcode'].includes(profile)) return { refuse: true }
  const target =
    Object.entries({
      Runner: /\brunner\b/,
      DJ: /\bdj\b/,
      Tech: /\b(tech|programmer|laptop)\b/,
      'Muay Thai': /fighter|muay thai/,
      Yuzu: /yuzu|tabby/,
      Mitzi: /\bmitzi\b/,
      'Boh Boh': /boh ?boh|calico/,
      Fashion: /\bniko\b|denim guy/,
    }).find(([, r]) => test(r))?.[0] || (test(/\b(he|she|him|her|it|them)\b/) ? last : 'none')
  const actions = []
  const editable = !wantsCode && allowsVisitEdit(t)
  const command = editable &&
    (test(
      /\b(change|make|put|dress|set|paint|turn|move|add|remove|switch|try|show|give|slow|speed|bring|hide|stop|bigger|smaller|undo|reset|more|less|faster|slower|roll|throw|toss|place|play|start|spin|send|invite|sit|have|pause)\b/,
    ) ||
      t.split(' ').length < 5)
  if (editable && test(/^(undo|go back|take (that|it) back)\b/)) actions.push('undo')
  else if (editable && test(/^(reset|restore|start over|original|clear changes)\b/)) actions.push('reset')
  else if (command) {
    if (test(/sunset|golden hour|dusk|evening|sunrise|warm(er)? sky/)) actions.push('sunset')
    else if (test(/night|dark mode|moonlight|midnight/)) actions.push('night')
    else if (test(/daytime|morning|daylight|light mode/)) actions.push('day')
    else if (test(/pink|rose/)) actions.push('pink')
    else if (test(/lavender|lilac|purple sky/)) actions.push('lavender')
    else if (test(/blue|azure/)) actions.push('blue')
    if (test(/flowers?|poppies|blossoms?|bloom/)) actions.push('flowers')
    if (test(/\bwind\b|breez|\bcalm\b/))
      actions.push(test(/calm|stop|no wind|less|still/) ? 'still' : 'breeze')
    if (test(/butterfl/)) actions.push(target !== 'none' ? 'visitButterfly' : 'butterflies')
    if (test(/\bball\b/) && test(/\b(roll|give|bring|send|play|put|place|throw|toss|move|add)\b/)) actions.push('rollBall')
    if (test(/\bbench\b/) && test(/\b(invite|sit|bring|put|place|have|send|move)\b/)) actions.push('inviteBench')
    if (test(/\b(record(?: player)?|turntable|music)\b/) || (previousProp === 'record' && test(/\bit\b/))) {
      if (test(/\b(stop|pause|off)\b/)) actions.push('stopRecord')
      else if (test(/\b(play|start|spin|on)\b/)) actions.push('playRecord')
    }
    if (test(/birds?|swallows?/)) actions.push('birds')
    if (test(/lush|taller grass|greener/)) actions.push('meadow')
    if (test(/sans/)) actions.push('sans')
    else if (test(/serif/)) actions.push('serif')
    if (test(/larger|bigger/)) actions.push('larger')
    if (test(/smaller/)) actions.push('smaller')
    if (target !== 'none') {
      if (test(/dance|groove/)) actions.push('dance')
      if (test(/wave/)) actions.push('wave')
      if (test(/faster|speed up/)) actions.push('faster')
      if (test(/slow/)) actions.push('slower')
      for (const k of ['red', 'green', 'purple', 'orange'])
        if ((t.split(/\W/).includes(k) && !test(/sky|grass/)) || t.includes('in ' + k))
          actions.push(k)
    }
  }
  const topic = (!actions.length && profile) ||
    Object.entries({
      sources:
        /where.*(answers?|text|information|responses?|facts|info|data).*(from|come)|sources? for your|what (markdown|sources)|how (does|do).*(bot|you|chat).*(know|answer|work)/,
      tools:
        /tools? (do|can|have|are) (you|i|available)|your tools|^what tools\??$|^tools?\??$|what.*(can|could).*(change|edit)|available commands/,
      help: /^help\b|what can (you|i|this|the bot) (do|ask|try)|how (do i|to) use (chat|this bot)/,
      contact: /contact|reach (out|him|niko)|e-?mail|hire|in touch/,
      experience:
        /at each company|(?:what|which|how|when|team|role|project|position|title|product|length).*(?:at |join|leave|during|for )(?:postman|meta|blend)\b|(?:postman|meta|blend).*(?:role|team|project|position|tenure)/,
      current:
        /where (does|is).*(work|employed)|current (job|role|company)|works? (now|today|currently)|where do you work/,
      work: /where.*worked|career|job history|companies|employers?|work experience|work history|professional background|experience|worked|postman|\bmeta\b|\bblend\b|employment|\bjob\b/,
      persist:
        /persist|how long.*(character|visit|stay)|shared hill|share (a|my) (guest|character)|public (switch|toggle|button)|(?:save|share).*privately/,
      letters: /grass letters|name.*(made of|in) grass|early homepage/,
      testing: /tested|performance test|frame rate|fps|benchmark|how fast.*site/,
      grass: /grass|shader|blades/,
      behavior: /butterfl|personality|utility theory|how.*(react|decide)|\bball\b/,
      builderai:
        /openai|anthropic|\bai\b.*(make|create|build|dress|character|studio)|generat.*character|character.*(prompt|ai\b)/,
      wardrobe: /how.*(outfit|clothes|shoes|shirt|dress|hair)|wardrobe|change.*outfit/,
      inspiration: /east bay|inspir.*(site|hill|home|design)|why (the|these|those) hills/,
      animation: /animations?|animate|how.*(move|walk|jump|land|pick up)/,
      cats: /\bcats?\b|yuzu|boh boh|mitzi|pets/,
      runner: /\brunner\b|why.*running|who.*running/,
      dj: /\bdj\b|djing|with (the |a )?record/,
      training: /muay thai|boxing gloves|fighter|kickboxing/,
      tech: /laptop|on (the |a )?computer|programmer/,
      fashion: /fashion|into (art|design)/,
      denim: /denim|jacket/,
      characters:
        /who.*(characters|figures|little (guys|people)|people on the hill)|meet the cast|who.*on the hill/,
      studio:
        /little gu(y|ys)|studio|make (my|a) character|build a (visitor|character)|character builder|guest/,
      design:
        /tools?.*(build|built|niko|use)|site built|built this|build this|website|hillside|homepage|tech stack|technology.*(?:site|build|built|use)|three\.?js|made this|make this site|how.*portfolio/,
      interests:
        /outside (of )?work|interest|running|hobb|passions?|free time|what.*(into|like to do)/,
      projects: /projects?|showcase|what.*(built|made)|portfolio|playground/,
      bio: /who('s| is) (niko|he)|about (you|niko|him|yourself)\b|introduce (niko|yourself)|what does (niko|he) do|^(who are you|what do you do)( for (work|a living))?[?.!]*$|^hello\b|^hi\b/,
    }).find(([, r]) => test(r))?.[0] || 'unknown'
  return { topic, target, changes: actions.slice(0, 5) }
}
