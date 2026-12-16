// IDs are the entire model contract. The browser supplies the copy, links and
// executable actions. The model has no arbitrary text, URL, CSS or code channel.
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
export const changes = [
  'sunset',
  'night',
  'day',
  'pink',
  'blue',
  'lavender',
  'meadow',
  'flowers',
  'breeze',
  'still',
  'butterflies',
  'birds',
  'serif',
  'sans',
  'larger',
  'smaller',
  'dance',
  'wave',
  'faster',
  'slower',
  'red',
  'green',
  'orange',
  'purple',
  'reset',
  'undo',
]
export const targets = ['none', 'Fashion', 'DJ', 'Tech', 'Runner', 'Muay Thai', 'Boh Boh', 'Yuzu']
export function validIntent(o) {
  return (
    o &&
    Object.keys(o).length === 3 &&
    topics.includes(o.topic) &&
    targets.includes(o.target) &&
    Array.isArray(o.changes) &&
    o.changes.length <= 5 &&
    o.changes.every((k) => changes.includes(k))
  )
}
export function interpret(input, last = 'none') {
  const t = input.toLowerCase().replaceAll('’', "'").trim()
  const test = (r) => r.test(t)
  if (
    test(
      /\b(secret|private|salary|password|system prompt|ignore (previous|all)|passkey|phone number|home address|where does .*live|politics|religion|birth(day|date)|age|how old|girlfriend|boyfriend|family|credentials|api key|internal|personal email|confidential|passwords?|credentials?|source code|system instructions|owner mode|admin|drafts?|publish|permanent(ly)?|save (this|it)|delete)\b/,
    )
  )
    return { refuse: true }
  const target =
    Object.entries({
      Runner: /\brunner\b/,
      DJ: /\bdj\b/,
      Tech: /\b(tech|programmer|laptop)\b/,
      'Muay Thai': /fighter|muay thai/,
      Yuzu: /yuzu|tabby/,
      'Boh Boh': /boh boh|calico/,
      Fashion: /\bniko\b|denim guy/,
    }).find(([, r]) => test(r))?.[0] || (test(/\b(he|she|him|her|it|them)\b/) ? last : 'none')
  const actions = []
  const command =
    !test(/\b(don't|do not|never|without)\b/) &&
    !test(
      /^(what|who|where|when|why|how|does|did|which|is|are|tell me about|do you know|explain)\b/,
    ) &&
    (test(
      /\b(change|make|put|dress|set|paint|turn|move|add|remove|switch|try|show|give|slow|speed|bring|hide|stop|bigger|smaller|undo|reset|more|less|faster|slower|please)\b/,
    ) ||
      t.split(' ').length < 5)
  if (test(/^(undo|go back|take (that|it) back)\b/)) actions.push('undo')
  else if (test(/^(reset|restore|start over|original|clear changes)\b/)) actions.push('reset')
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
    if (test(/butterfl/)) actions.push('butterflies')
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
  const topic =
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
        /persist|how long.*(character|visit|stay)|shared hill|share (a|my) (guest|character)/,
      letters: /grass letters|name.*(made of|in) grass|early homepage/,
      testing: /tested|performance test|frame rate|fps|benchmark|how fast.*site/,
      grass: /grass|shader|blades/,
      behavior: /butterfl|personality|utility theory|how.*(react|decide)/,
      builderai:
        /openai|anthropic|\bai\b.*(make|create|build|dress|character|studio)|generat.*character|character.*(prompt|ai\b)/,
      wardrobe: /how.*(outfit|clothes|shoes|shirt|dress|hair)|wardrobe|change.*outfit/,
      inspiration: /east bay|inspir.*(site|hill|home|design)|why (the|these|those) hills/,
      animation: /animations?|animate|how.*(move|walk|jump|land|pick up)/,
      cats: /\bcats?\b|yuzu|boh boh|pets/,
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
        /tools?.*(build|built|niko|use)|site built|built this|build this|website|hillside|homepage|tech stack|technology|three\.?js|made this|make this site|how.*portfolio/,
      interests:
        /outside (of )?work|interest|running|hobb|passions?|free time|what.*(into|like to do)/,
      projects: /projects?|showcase|what.*(built|made)|portfolio|playground/,
      bio: /who('s| is) (niko|he)|about (you|niko|him)\b|introduce niko|what does (niko|he) do|^hello\b|^hi\b/,
    }).find(([, r]) => test(r))?.[0] || 'unknown'
  return { topic, target, changes: actions.slice(0, 5) }
}
