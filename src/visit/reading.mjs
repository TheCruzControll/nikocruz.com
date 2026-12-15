import { stories } from '../../site/stories.mjs'

// Use the same case-study paragraphs and stable chapter IDs as the public
// pages. Free-text answers about a project can quote the exact source.
const keywords = {
  studio: [
    /maintenance crew|why.*(studio|little guy)|original idea/,
    /proportions|figure references|character design|inspir.*(figure|character|studio)/,
    /jacket|earring|denim|outfit|clothes/,
    /why.*runner|why.*dj|why.*fighter|silhouettes/,
    /phone.*(builder|studio)|studio.*(mobile|phone)|wardrobe/,
    /wireframe|sketch.*(builder|studio)|four screens/,
    /utility theory|behavio[u]?r|butterfl|personalit(y|ies)|how.*(react|decide)/,
    /openai|anthropic|\bai\b|generate|prompts?|\bllm/,
    /persist|how long.*(character|visit|stay)|shared hill/,
    /how many.*(guest|visit|people|characters)|capacity|three spots/,
  ],
  home: [
    /east bay|window|horizon|inspir.*(site|hill|home|design)/,
    /doorway|horizon experiment/,
    /koi|pond|earlier homepage|original home|grass letters/,
    /plant(ing|ed)? a flower|flowers.*contact/,
    /shader|blades of grass|touch.*grass|bending/,
    /typography|layout|grid/,
    /open grass|flower density/,
    /greeting|speech bubble/,
    /lightbox|full.screen|expand/,
    /speed test|framerate|frame rate|benchmark|webkit|performance test/,
  ],
}
const common = new Set(
  'what where when why which who did does how your about niko work into tell more project that with page have from website this they their these please make build built used'.split(
    ' ',
  ),
)
const tokens = (t) =>
  new Set(
    t
      .toLowerCase()
      .match(/[a-z]{4,}/g)
      ?.filter((w) => !common.has(w)) || [],
  )
export function passage(input, doc, context) {
  const t = input.toLowerCase()
  const query = tokens(t)
  let best = 1.99,
    answer
  for (const [key, chapters] of Object.entries(stories)) {
    const slug = key === 'studio' ? 'little-guy-studio' : 'nikocruz'
    chapters.forEach(([heading, paragraph], index) => {
      const root = 'projects-' + slug + '.chapter' + index
      const title = doc.text?.[root + '.title'] || heading
      const text = doc.text?.[root + '.body'] || paragraph.replace(/<[^>]+>/g, '')
      const terms = tokens(title + ' ' + text)
      let score = keywords[key][index].test(t) ? 4 : 0
      for (const word of query) if (terms.has(word)) score++
      if (context === key) score += 0.2
      if (score <= best) return
      best = score
      answer = [
        'Niko writes, “' + text.slice(0, 520) + (text.length > 520 ? '…' : '') + '”',
        title,
        '/projects/' + slug + '#chapter-' + (index + 1),
      ]
    })
  }
  return answer
}
