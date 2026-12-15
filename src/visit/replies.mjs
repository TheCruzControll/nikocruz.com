const studio = ['Little Guy Studio', '/projects/little-guy-studio'],
  hill = ['Making nikocruz.com', '/projects/nikocruz'],
  about = ['About Niko', '/about']
export function reply(topic, doc) {
  const bio = doc.text?.['about.intro0']
  if (bio && ['work', 'interests', 'bio'].includes(topic))
    return ['From Niko’s bio — “' + bio.slice(0, 480) + '”', ...about]
  const facts = {
    bio: [
      'Niko Cruz is a software engineer at Postman. He builds interfaces and interactive 3D scenes for the web. The two cats on the hill are his.',
      ...about,
    ],
    work: [
      'Niko works at Postman and previously worked at Meta and Blend. His public bio focuses on interfaces and interactive 3D work. For details about a particular role, you can ask him directly.',
      ...about,
    ],
    interests: [
      'Running, DJing and Muay Thai are three of Niko’s interests outside work. Each has its own little figure on the hill.',
      ...studio,
    ],
    cats: [
      'Boh Boh and Yuzu are Niko’s cats. Boh Boh is the calico and Yuzu is the tabby. Try picking one up on the hill.',
      ...about,
    ],
    denim: [
      'The little guy in denim is Niko. He modeled his own jacket, right down to the turned cuffs and keys.',
      ...studio,
    ],
    studio: [
      'Little Guy Studio lets you build a character from illustrated parts or describe one. You can try it privately or turn on Persist for a temporary visit to the shared hillside.',
      'Open the Studio',
      '/playground/little-guy-studio',
    ],
    animation: [
      'The residents are a miniature introduction to Niko. The runner has the ridge, the DJ has a record, the fighter represents Muay Thai and the programmer has a laptop.',
      ...studio,
    ],
    grass: [
      'In Grass Letters, each letter is covered in individual blades. On the current hill, the grass shader remembers where you’re pressing, so it stays bent even when your finger stops moving.',
      ...hill,
    ],
    design: [
      'Niko built this interactive portfolio with Three.js. The shape of the East Bay hills came from an early experiment with a moving train window. Niko kept the horizon and turned it into the interactive landscape you see here.',
      ...hill,
    ],
    testing: [
      'Niko checked the site in Chrome and WebKit and measured how smoothly the grass responded to a long press. A 61-second desktop test averaged just under 60 draws a second.',
      ...hill,
    ],
    projects: [
      'Start with Little Guy Studio to make a character, then try Grass Letters to see an earlier homepage. Both experiments grew out of this portfolio.',
      'Visit the Playground',
      '/playground',
    ],
    contact: [
      'You can reach Niko at ' + (doc.text?.email || 'hi@nikocruz.com') + '.',
      'Contact Niko',
      '/contact',
    ],
    unknown: [
      'I couldn’t find that in Niko’s public work. Try asking about his experience, the cats or a project.',
      'Browse projects',
      '/projects',
    ],
  }
  return facts[topic] || facts.unknown
}
