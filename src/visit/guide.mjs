// IDs are the entire model contract. The browser supplies the copy, links and
// executable actions. The model has no arbitrary text, URL, CSS or code channel.
export const topics = [
  'bio',
  'work',
  'interests',
  'cats',
  'denim',
  'studio',
  'animation',
  'characters',
  'grass',
  'design',
  'testing',
  'projects',
  'contact',
  'unknown',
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
  const t = input.toLowerCase().trim()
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
    !test(/^(what|who|where|when|why|how|does|did|which|is|are|tell me about)\b/) &&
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
    if (test(/wind|breez|calm/))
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
      contact: /contact|reach (out|him|niko)|e-?mail|hire|in touch/,
      cats: /\bcats?\b|yuzu|boh boh|pets/,
      denim: /denim|clothes|fashion|wear|jacket|outfit/,
      grass: /grass letters|blades|shader|grass (move|work|bend)/,
      testing: /tested|performance|frame rate|fps|optimized/,
      studio:
        /little gu(y|ys)|studio|make (my|a) character|build a (visitor|character)|character builder|guest/,
      animation: /animations?|animate|characters|runner|figures|who.*(dj|fighter|laptop)/,
      design:
        /inspir|creative process|design|built this|build this|website|hillside|homepage|tech stack|technology|three\.?js|made this|make this site|how.*portfolio/,
      interests:
        /outside|interest|running|hobb|for fun|muay|music|dj|likes? to|passions?|free time|into\b/,
      projects: /projects?|showcase|what.*built|what.*made|portfolio|playground/,
      work: /experience|career|worked|work\b|postman|meta|blend|employment|job|companies|professional background/,
      bio: /who (is|are|s)|about (you|niko|him)|background|introduce|what does (niko|he) do|^hello|^hi\b/,
    }).find(([, r]) => test(r))?.[0] || 'unknown'
  return { topic, target, changes: actions.slice(0, 5) }
}
