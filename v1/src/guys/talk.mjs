export function introduction(verb = 'Click') {
  return [
    ['Hey,', 'I’m Niko!'],
    ['Try planting flowers', 'or rolling the ball.'],
    [verb + ' a villager', 'to learn more about me.'],
    ['Meet the others,', 'or make a character of your own!'],
  ]
}

export const lines = {
  Fashion: introduction(),
  'Boh Boh': [
    ['Oh!', 'I’m Boh Boh,', 'Niko’s calico!'],
    ['I helped Niko', 'make this website!'],
    ['Wanna see', 'the part I typed?'],
    ['bbbbbbbbbbbb'],
    ['I did all that', 'with ONE paw!'],
  ],
  Yuzu: [
    ['I’m Yuzu,', 'Niko’s tabby.'],
    ['Can you ask him', 'if it’s dinner time?'],
    ['I just asked,', 'but he said it’s two hours away.'],
    ['Maybe he’ll tell you', 'somethin’ different.'],
  ],
  Mitzi: [
    ['Oh, hello!', 'I’m Mitzi.'],
    ['I’m Niko’s fiancée’s', 'favorite villager.'],
    ['Nice to meet you!'],
  ],
  DJ: [['I brought a record!'], ['Now where do I put', 'the turntables?']],
  Runner: [['I’m a runner, too.'], ['These hills looked flatter', 'when I drew them.']],
  'Muay Thai': [
    ['Hey, I’m Niko!', 'I train Muay Thai.'],
    ['I love throwing', 'switch kicks.'],
    ['Here are some cool pics of me!'],
  ],
  Tech: [
    ['I built an app', 'that plans my workouts.'],
    ['Yesterday I told it', 'my legs were tired.'],
    ['It took a few sets off.'],
    ['Good app.'],
  ],
}

// Attach links to the built-in stories only. Owner text stays plain text.
export const storyLinks = new Map([
  [lines['Muay Thai'], { label: 'View on Instagram', href: 'https://www.instagram.com/cruzcontroll/' }],
  [lines.Tech, { label: 'Performance Coach', href: '/projects/performance-coach' }],
])

export function speak(line, phrases, animate) {
  let t = 0
  const words = []
  for (const phrase of phrases) {
    for (const word of phrase.split(' ')) {
      if (words.length) words.push(' ')
      const el = document.createElement('span')
      el.textContent = word
      if (word === 'bbbbbbbbbbbb') {
        el.setAttribute('role', 'img')
        el.setAttribute('aria-label', 'A row of twelve lowercase B’s')
      }
      if (animate) {
        el.style.setProperty('--start', t + 'ms')
        el.className = 'beat'
      }
      words.push(el)
      t += Math.min(83, 26 + word.length * 8)
    }
    t += phrase.endsWith(',') ? 115 : 60
  }
  line.replaceChildren(...words)
}
