export const catalog = [
  ['Fashion', 'Niko', 'Raw denim', 'Boots'],
  ['Boh Boh', 'Boh Boh', 'Calico', 'Paws'],
  ['Yuzu', 'Yuzu', 'Tabby', 'Paws'],
  ['Muay Thai', 'Muay Thai', 'Boxing gloves', 'Wraps'],
  ['Runner', 'Runner', 'Track kit', 'Trainers'],
  ['DJ', 'DJ', 'Vinyl', 'High tops'],
  ['Tech', 'Tech', 'Laptop', 'Sneakers'],
]
export const names = catalog.map((row) => row[0])
export const nickname = [
  'Pip',
  'Miso',
  'Bea',
  'Nori',
  'Kit',
  'Otis',
  'Bun',
  'Mo',
  'Pebble',
  'Lou',
  'Kiki',
  'Puck',
  'Sunny',
  'Noodle',
  'Taro',
  'Bean',
  'Bo',
  'Pico',
  'Coco',
  'Roo',
  'Poppy',
  'Blue',
  'Chai',
  'Mochi',
]
export const colors = {
  Original: '',
  Indigo: '#334675',
  Citrus: '#e88a20',
  Moss: '#648055',
  Plum: '#8860a5',
  Chili: '#d1412e',
  Cloud: '#eee4cd',
  Coal: '#323037',
  Sea: '#289d99',
}
export const traits = ['curiosity', 'sociability', 'energy', 'bravery']
export const ranges = {
  headSize: [86, 113],
  cheeks: [91, 110],
  stature: [87, 115],
  eyes: [92, 108],
  glance: [-2, 2],
  tilt: [-8, 8],
  fit: [-3, 3],
  ...Object.fromEntries(traits.map((t) => [t, [0, 100]])),
}
export const options = {
  version: [1],
  name: nickname,
  head: names,
  outfit: names,
  body: ['Classic', 'Tiny', 'Chunky', 'Tall'],
  pose: ['Natural', 'Head tilt', 'Looking up', 'Shy', 'Hop'],
  color: Object.keys(colors),
  shoes: ['Matching', 'Boots', 'Trainers', 'High tops'],
  expression: ['Original', 'Sleepy', 'Happy', 'Curious'],
  hair: ['Original', 'Midnight', 'Chestnut', 'Lilac'],
  hat: ['Matching', 'None', 'Headphones', 'Track cap', 'Glasses'],
  prop: ['Matching', 'None', 'Record', 'Keys'],
  detail: ['None', 'Freckles', 'Flower'],
  quirk: ['Imitate', 'Daydream', 'Chase butterflies', 'Sit halfway'],
}
export const defaults = {
  ...Object.fromEntries(Object.entries(options).map(([k, v]) => [k, v[0]])),
  headSize: 100,
  cheeks: 100,
  stature: 100,
  eyes: 100,
  glance: 0,
  tilt: 0,
  fit: 0,
  curiosity: 66,
  sociability: 66,
  energy: 51,
  bravery: 56,
}
export function valid(r) {
  return (
    !!r &&
    typeof r === 'object' &&
    !Array.isArray(r) &&
    Object.keys(r).length === Object.keys(defaults).length &&
    Object.entries(options).every(([k, v]) => v.includes(r[k])) &&
    Object.entries(ranges).every(([k, [lo, hi]]) => Number.isInteger(r[k]) && r[k] >= lo && r[k] <= hi)
  )
}
export function starter(i) {
  const head = names[i] || names[0]
  return {
    ...defaults,
    head,
    outfit: head,
    name: nickname[i] || 'Pip',
    energy: [50, 25, 12, 82, 94, 68, 34][i] ?? 50,
    quirk: options.quirk[i % 4],
  }
}
export const demo = {
  ...defaults,
  head: 'DJ',
  hat: 'Headphones',
  outfit: 'Fashion',
  pose: 'Head tilt',
  energy: 12,
  expression: 'Sleepy',
  quirk: 'Sit halfway',
  curiosity: 90,
}
export const choices = [
  'head',
  'outfit',
  'body',
  'pose',
  'expression',
  'color',
  'hat',
  'prop',
  'quirk',
  'curiosity',
  'sociability',
  'bravery',
  'energy',
]
export const schema = {
  type: 'object',
  properties: Object.fromEntries(
    choices.map((k) => [
      k,
      options[k] ? { type: 'string', enum: options[k] } : { type: 'integer', enum: [10, 30, 50, 70, 90] },
    ]),
  ),
  additionalProperties: false,
  required: choices,
}
export const providers = ['openai', 'anthropic']
