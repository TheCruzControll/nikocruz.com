export const catalog = [
  ['Fashion', 'Niko', 'Raw denim', 'Boots'],
  ['Boh Boh', 'Boh Boh', 'Calico', 'Paws'],
  ['Yuzu', 'Yuzu', 'Tabby', 'Paws'],
  ['Muay Thai', 'Muay Thai', 'Boxing gloves', 'Wraps'],
  ['Runner', 'Runner', 'Track kit', 'Trainers'],
  ['DJ', 'DJ', 'Vinyl', 'High tops'],
  ['Tech', 'Tech', 'Laptop', 'Sneakers'],
  ['Mitzi', 'Mitzi', 'Gumdrop dress', 'Paws'],
]
export const roles = catalog.map((row) => row[0])
// Keep the version 1 and 2 human/animal part lists immutable.
export const names = roles.filter(name=>name!=='Mitzi')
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
export const skinTones = {
  Original: '',
  Porcelain: '#ffddbf',
  Apricot: '#ecaa74',
  Honey: '#c38052',
  Umber: '#945239',
  Cocoa: '#653d30',
}
export const hairPalette = { Original: '', Midnight: '#292329', Chestnut: '#623221', Lilac: '#9c86d7' }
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
  version: [2],
  name: [...nickname, 'Niko'],
  head: [...names, 'Village'],
  outfit: [...names, 'Selvedge'],
  skin: Object.keys(skinTones),
  body: ['Classic', 'Tiny', 'Chunky', 'Tall'],
  pose: ['Natural', 'Head tilt', 'Looking up', 'Shy', 'Hop'],
  color: Object.keys(colors),
  bottoms: ['Matching', 'Jeans', 'Shorts', 'Skirt', 'Cuffed'],
  shoes: ['Matching', 'Boots', 'Trainers', 'High tops', 'Moc toes'],
  expression: ['Original', 'Sleepy', 'Happy', 'Curious'],
  mouth: ['Original', 'Smile', 'Pout', 'Surprised'],
  style: ['Original', 'Crop', 'Bob', 'Buns'],
  hair: Object.keys(hairPalette),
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
const { bottoms, mouth, style, skin, ...oldParts } = options
const legacy = { ...oldParts, version: [1], name: nickname, head: names, outfit: names, shoes: options.shoes.slice(0,4) }
// Personality presets are ordinary recipes. Moving a slider keeps the exact
// values and never requires a second source of truth in a saved character.
export const personalities = {
  Niko: [84, 71, 56, 58, 'Daydream'],
  Normal: [64, 64, 43, 49, 'Daydream'],
  Peppy: [85, 96, 91, 82, 'Chase butterflies'],
  Lazy: [43, 54, 14, 37, 'Sit halfway'],
  Jock: [66, 75, 99, 95, 'Imitate'],
  Cranky: [31, 22, 38, 72, 'Sit halfway'],
  Smug: [72, 78, 62, 79, 'Imitate'],
  Snooty: [54, 37, 42, 57, 'Daydream'],
  Sisterly: [78, 91, 69, 90, 'Imitate'],
}
const temperament = [...traits, 'quirk']
export function personality(label) {
  return Object.fromEntries(temperament.map((key, i) => [key, personalities[label][i]]))
}
export function personalityOf(r) {
  if (r.version===3) return r.personality
  return Object.keys(personalities).find(k=>temperament.every((f,i)=>r[f]===personalities[k][i])) || ''
}
export const villageLook = {
  ...defaults,
  name: 'Niko',
  head: 'Village',
  outfit: 'Selvedge',
  ...personality('Niko'),
}
export function valid(r) {
  const parts = r?.version === 1 ? legacy : partsFor(r || {})
  return (
    !!r &&
    typeof r === 'object' &&
    !Array.isArray(r) &&
    (r.version !== 3 || compatible(r)) &&
    Object.keys(r).length === Object.keys(parts).length + Object.keys(ranges).length &&
    Object.entries(parts).every(([k, v]) => Object.hasOwn(r, k) && v.includes(r[k])) &&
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
export const skirtExample = {
  ...defaults,
  name: 'Bea',
  style: 'Buns',
  mouth: 'Smile',
  bottoms: 'Skirt',
  shoes: 'Boots',
  hat: 'None',
  prop: 'None',
}
export const choices = [
  'head',
  'outfit',
  'skin',
  'body',
  'pose',
  'expression',
  'mouth',
  'style',
  'hair',
  'bottoms',
  'shoes',
  'detail',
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
      options[k]
        ? { type: 'string', enum: options[k] }
        : { type: 'integer', enum: [10, 30, 50, 70, 90] },
    ]),
  ),
  additionalProperties: false,
  required: choices,
}
export const models = [
  { id: 'gpt-6-luna', provider: 'openai', maker: 'OpenAI', label: 'GPT-6 Luna' },
  { id: 'claude-haiku-5-5', provider: 'anthropic', maker: 'Anthropic', label: 'Claude Haiku 5.5' },
]
export const providers = models.map((m) => m.provider)
export const efforts = ['low', 'medium', 'high']
export const modelFor = (id, effort) => efforts.includes(effort) && models.find((m) => m.id === id)
export const substitutes = ['none', ...choices.filter((k) => options[k])]
export function validPatch(patch) {
  return (
    !!patch &&
    typeof patch === 'object' &&
    !Array.isArray(patch) &&
    Object.keys(patch).length === choices.length &&
    choices.every((key) => schema.properties[key].enum.includes(patch[key])) &&
    valid({ ...defaults, ...patch })
  )
}

// V1/V2 retain their own catalog and rendering paths. New looks use these
// same stable field names, with an explicit species, coat and disposition.
export const complexions = {Porcelain:'#ffe0ce',Peach:'#ffc8a4',Apricot:'#f5b081',Amber:'#ec9f71',Honey:'#ca8050',Umber:'#aa623f',Cocoa:'#804931',Espresso:'#593325'}
export const strands = {Midnight:'#28242b',Walnut:'#533027',Chestnut:'#87412c',Honey:'#c88446',Sand:'#eabf75',Snow:'#f4ece0',Silver:'#b4aaa4',Slate:'#646577',Berry:'#b34050',Copper:'#ec6e35',Lemon:'#fad044',Mint:'#77c6a3',Ocean:'#3477bf',Lilac:'#aa8bd8',Rose:'#f1a3ac',Teal:'#1c847c'}
export const irises = {Cocoa:'#65412d',Olive:'#abb642',Lake:'#436ba3',Storm:'#676674',Moss:'#569168',Amber:'#d98a32',Sky:'#51aeed',Yellow:'#f6ce36'}
export const fabrics = {...colors,Cream:'#f9eacc',Butter:'#efae38',Pine:'#375e56',Mulberry:'#9c4862',Brick:'#b24634',Blush:'#e59294','Navy denim':'#1e2640','Ring red':'#95201c','Leaf green':'#279349'}
export const coats = {Toast:'#b18059',Oat:'#f8e6c9',Ginger:'#e18a46',Smoke:'#898490',Chocolate:'#795440',Snow:'#fff8e5',Primrose:'#fff9b4'}
export const looks = {
  ...options, version:[3], name:[...options.name,'Yuzu','Boh Boh','Tech','Muay Thai','Mitzi'],
  head:['Human','Cat','Squirrel'], skin:Object.keys(complexions), fur:Object.keys(coats),
  markings:['Plain','Tabby','Calico','Mask','Blaze','Blue point'], ears:['Round','Point','Tuft','Fold'],tail:['None','Ringed','Plume','Curl','Short'],
  style:['Fringe','Crop','Part','Bob','Buns','Spikes','Side sweep','Bowl','Waves','Pixie','Curtains','None'],
  hair:Object.keys(strands), eyeset:['Calm','Round','Almond','Half moon','Bright','Button','Sleepy','Wide','Oval','Curved','Dreamy','Lash','Leaf','Dew','Pip','Star','Tall','Soft','Arch','Open','Taper','Tilt','Dot','Wink','Spark','Double'],
  iris:Object.keys(irises),brow:['Straight','None','Arched','Soft'],nose:['Button','Flat D','Triangle','Oval'],
  mouth:['Original','Smile','Pout','Surprised','Kitten','Flat'],detail:['None','Freckles','Flower','Blush','Peach'],
  outfit:['Selvedge','Denim jacket','Overall dress','Farmer overalls','Aran knit','Sweater','Singlet','Shirt','Hoodie','Vest','Gumdrop dress'], color:Object.keys(fabrics),
  bottoms:['Cuffed','Jeans','Shorts','Skirt','Trunks','Muay Thai','Fur','Bib jeans','Wide jeans',"Painter's pants"],shoes:['Moc toes','Boots','Trainers','High tops','Paws','Wraps','Combat boots'],
  prop:['None','Computer','Record','Keys','Gloves','Flower'],hat:['None','Headphones','Track cap','Glasses','Heart frames','Star frames'],
  personality:Object.keys(personalities).filter(n=>n!=='Niko'),subtype:['A','B'],hobby:['Fashion','Nature','Play','Education','Fitness','Music'],
}
export function disposition(label) {
  return { ...personality(label), personality: label === 'Niko' ? 'Smug' : label }
}
const baseLook = {...defaults,...Object.fromEntries(Object.entries(looks).map(([k,list])=>[k,list[0]])),
  skin:'Amber', eyeset:'Round', nose:'Flat D', brow:'Soft', name:'Niko', ...disposition('Smug')}
export const residents = {
  Fashion:{...baseLook,outfit:'Denim jacket',color:'Original',bottoms:"Painter's pants",shoes:'Combat boots'},
  Yuzu:{...baseLook, ...disposition('Lazy'),name:'Yuzu',head:'Cat',style:'None',ears:'Point',tail:'Ringed',markings:'Tabby',iris:'Yellow',eyeset:'Half moon',tilt:3,brow:'None',mouth:'Kitten',nose:'Triangle',outfit:'Overall dress',color:'Leaf green',bottoms:'Fur',shoes:'Paws',hobby:'Nature'},
  'Boh Boh':{...baseLook,...disposition('Lazy'),name:'Boh Boh',head:'Cat',style:'None',fur:'Oat',ears:'Point',tail:'Plume',markings:'Calico',iris:'Sky',eyeset:'Wide',brow:'None',mouth:'Smile',tilt:-5,nose:'Triangle',outfit:'Aran knit',color:'Original',prop:'Flower',bottoms:'Fur',shoes:'Paws',hobby:'Play',subtype:'B',body:'Classic'},
  Mitzi:{...baseLook,...disposition('Normal'),name:'Mitzi',head:'Cat',style:'None',fur:'Primrose',ears:'Point',tail:'Ringed',markings:'Blue point',iris:'Cocoa',eyeset:'Arch',brow:'None',nose:'Button',mouth:'Kitten',outfit:'Gumdrop dress',color:'Original',bottoms:'Fur',shoes:'Paws',hobby:'Education'},
  Tech:{...baseLook,...disposition('Cranky'),name:'Tech',head:'Squirrel',hair:'Walnut',fur:'Ginger',tail:'Curl',markings:'Blaze',hat:'Glasses',brow:'None',prop:'Computer',eyeset:'Pip',nose:'Oval',body:'Tiny',outfit:'Shirt',color:'Sea',bottoms:'Fur',shoes:'Paws',hobby:'Education',subtype:'B'},
  'Muay Thai':{...baseLook,...disposition('Jock'),name:'Muay Thai',eyeset:'Round',mouth:'Smile',brow:'Soft',tilt:-3,outfit:'Singlet',color:'Ring red',bottoms:'Muay Thai',shoes:'Wraps',prop:'Gloves',hobby:'Fitness',subtype:'B'},
}
export const residentLook = role => ({...(residents[role] || starter(names.indexOf(role)))})
export const newDraft = () => ({...residents.Fashion,name:'Pip'})
export const canonical = r => r.version===1 ? {...defaults,...r,version:2} : {...r}
export const partsFor = r => r.version===3 ? looks : options
export function fits(head, key, value) {
  if(head==='Human') return !(['fur','markings','ears','tail'].includes(key) || (key==='shoes' && value==='Paws') || (key==='bottoms'&&value==='Fur'))
  if(key==='skin') return false
  if(key==='ears') return head==='Cat' ? value!=='Round' : value==='Round'||value==='Tuft'
  if(key==='tail') return head==='Cat' ? !['None','Curl'].includes(value) : ['Plume','Curl','Short'].includes(value)
  return true
}
export function changeSpecies(r, head) {
  if(r.head===head)return {...r}
  const ref = residents[{Human:'Fashion',Cat:'Yuzu',Squirrel:'Tech'}[head]]
  const next={...r,head}
  for(const key of ['ears','tail','markings','fur','shoes','bottoms']){
    if(!fits(head,key,r[key]) || (r.head==='Human' && !['shoes','bottoms'].includes(key))) next[key]=ref[key]
  }
  if(r.head==='Human' && head==='Cat' && r.style==='Fringe')next.style='None'
  return next
}
export function compatible(r) {
  return r.head==='Human' ? r.ears==='Round' && r.tail==='None' && r.markings==='Plain' && r.shoes!=='Paws'&&r.bottoms!=='Fur' :
    fits(r.head,'ears',r.ears)&&fits(r.head,'tail',r.tail)
}
