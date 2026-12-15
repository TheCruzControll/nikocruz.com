export const lines = {
  Fashion: [
    ['Hey,', 'I’m Niko!'],
    ['Click or hover', 'over these guys', 'to learn more about me.'],
    ['You can make', 'your own, too.'],
  ],
  'Boh Boh': [
    ['I’m Boh Boh,', 'Niko’s calico.'],
    ['I found a warm spot.', 'Five more minutes?'],
  ],
  Yuzu: [
    ['I’m Yuzu,', 'Niko’s tabby!'],
    ['Wake me up', 'when it’s dinner time.'],
  ],
  DJ: [['I like to DJ.'], ['Now where do I put', 'the turntables?']],
  Runner: [['I’m a runner, too.'], ['These hills looked flatter', 'when I drew them.']],
  'Muay Thai': [['I’m into Muay Thai.'], ['It’s hard to plant flowers', 'with these gloves on.']],
  Tech: [
    ['This is my', 'computer science side.'],
    ['I wrote the shader', 'that bends the grass', 'under your cursor.'],
  ],
}
export function speak(line, phrases, animate) {
  let t = 0
  const words = []
  for (const phrase of phrases) {
    for (const word of phrase.split(' ')) {
      if (words.length) words.push(' ')
      const el = document.createElement('span')
      el.textContent = word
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
