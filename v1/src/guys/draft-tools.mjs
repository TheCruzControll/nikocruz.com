// The browser and the Worker run the same checks. No operation has a save,
// permission, owner, network or storage capability.
import {
  canonical, changeSpecies, disposition, fits, looks, newDraft, partsFor,
  personality, personalityOf, ranges, residents, traits, valid,
} from './kit.mjs'

const own=(obj,k)=>Object.hasOwn(obj,k)
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
const shape=(v,fields)=>object(v)&&Object.keys(v).length===fields.length&&fields.every(k=>own(v,k))
const editable=key=>key!=='version'&&key!=='name'
const ids=Object.keys({...looks,...ranges}).filter(editable)
const events=['ball','butterfly','neighbor','music']
const views=['front','side','back','quarter']
const operations=['set','adjust','show','alternative','ask']
const fields=[...ids,'event','view','choice']
export const maxActions=16
export const turnSchema={
  type:'object',additionalProperties:false,required:['operations'],
  properties:{operations:{type:'array',items:{
    type:'object',additionalProperties:false,required:['op','field','value'],
    properties:{op:{type:'string',enum:operations},field:{type:'string',enum:fields},value:{type:'string'}}
  }}}
}

export function validContext(c){
  return shape(c,['draft','mode','revision','selection','prior'])&&valid(c.draft)&&
    c.draft.version!==1&&['create','edit'].includes(c.mode)&&
    Number.isSafeInteger(c.revision)&&c.revision>=0&&c.revision<2**31&&
    (c.selection===''||ids.includes(c.selection))&&
    Array.isArray(c.prior)&&c.prior.length<=8&&c.prior.every(key=>ids.includes(key))
}
export function draftContext(r,revision,mode='edit',selection='',prior=[]){
  const c={draft:canonical(r),revision,mode,selection:ids.includes(selection)?selection:'',
    prior:prior.filter(k=>ids.includes(k)).slice(-8)}
  if(!validContext(c))throw Error('This draft needs a supported recipe.')
  return c
}
export function catalogFor(c){
  const r=c.mode==='create'?newDraft():c.draft
  return {...Object.fromEntries(Object.entries(partsFor(r)).filter(([k])=>editable(k))),
    ...Object.fromEntries(Object.entries(ranges).map(([k,[lo,hi]])=>[k,lo+'..'+hi]))}
}
export function findParts(r,key){
  if(!ids.includes(key))return []
  const values=partsFor(r)[key]||[]
  return values.filter(v=>r.version!==3||fits(r.head,key,v))
}

const action=(field,value,op='set')=>({op,field,value:String(value)})
const preview=(field,value)=>action(field,value,'show')
const normalized=s=>s.toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim()
const parts=[
  [/\b(?:eyes?|irises?|pupils?|gaze)\b/,['eyeset','iris','eyes','glance']],
  [/\b(?:bangs|haircut|hairstyle|fringe)\b/,['style']],
  [/\bhair\b/,['hair','style']],
  [/\b(?:pants|trousers|jeans|bottoms|shorts|skirt)\b/,['bottoms']],
  [/\b(?:coat|fur|markings|pattern|stripes|spots)\b/,['fur','markings']],
  [/\b(?:coat|jacket|shirt|top|sweater|clothes|outfit|dress|hoodie|vest)\b/,['outfit','color']],
  [/\b(?:shoes?|boots?|footwear|paws)\b/,['shoes']],
  [/\b(?:ears?|tail|nose|mouth|brow|skin|hobby|energy|sociability|curiosity|bravery|personality|pose)\b/,null],
  [/\b(?:glasses|frames|hat|headphones)\b/,['hat']],
  [/\b(?:prop|computer|flower|gloves)\b/,['prop']],
]
function mentioned(s){
  const keys=new Set()
  for(const [pattern,values] of parts){
    for(const [match] of s.matchAll(new RegExp(pattern,'g')))
      for(const k of values||[match==='ear'?'ears':match])keys.add(k)
  }
  return keys
}
function constraints(prompt){
  let text=normalized(prompt)
  const locked=new Set()
  const negative=/\b(?:don'?t|do not|never|without changing|leave|keep|preserve|no changes? to)\s+([^,.;!?]*?)(?=,|[.;!?]|$|\s+(?:but|then|and (?:give|change|make|show|set|add|put|try|switch|turn|wear|use))\b)/g
  text=text.replace(negative,(phrase,clause)=>{
    // "Keep energy low and the hobby the same" contains both an override
    // for a new preset and a lock. Resolve each part independently.
    const positive=[]
    for(const part of clause.split(/\s+and\s+/)){
      if(/^keep /.test(phrase)&&/\b(?:low|high|friendly|quiet|sleepy|aloof)\b/.test(part)&&!/\b(?:same|unchanged|as is)\b/.test(part))positive.push(part)
      else for(const key of mentioned(part))locked.add(key)
    }
    return ' '+positive.join(' ')+' '
  })
  return {text,locked}
}
const aliases=[
  [/\b(?:calico|tabby|cat|kitten|feline)\b/,'head','Cat'],
  [/\bsquirrel\b/,'head','Squirrel'],[/\bhuman\b/,'head','Human'],
  [/\bcalico\b/,'markings','Calico'],[/\btabby\b/,'markings','Tabby'],
  [/\b(?:sleepy|drowsy)\b/,'expression','Sleepy'],
  [/\b(?:sleepy|drowsy|low energy|energy low)\b/,'energy',15],
  [/\b(?:sweater|pullover)\b/,'outfit','Sweater'],
  [/\b(?:cable knit|aran(?:-knit)?)\b/,'outfit','Aran knit'],
  [/\b(?:denim|jean) jacket\b/,'outfit','Denim jacket'],
  [/\b(?:overall dress|pinafore)\b/,'outfit','Overall dress'],
  [/\b(?:leaf )?green (?:overall dress|pinafore)\b/,'color','Leaf green'],
  [/\bhoodie\b/,'outfit','Hoodie'],[/\bvest\b/,'outfit','Vest'],
  [/\b(?:painter'?s pants|wide jeans)\b/,'bottoms',"Painter's pants"],
  [/\b(?:boots? (?:like|as) niko|niko's boots?|combat boots?)\b/,'shoes',residents.Fashion.shoes],
  [/\bglasses\b/,'hat','Glasses'],[/\bheadphones\b/,'hat','Headphones'],
  [/\bheart(?:[- ]shaped)? (?:frames|glasses)\b/,'hat','Heart frames'],
  [/\bstar(?:[- ]shaped)? (?:frames|glasses)\b/,'hat','Star frames'],
  [/\b(?:add|carry|hold|holding) (?:a )?(?:daisy|flower)\b/,'prop','Flower'],
  [/\b(?:pocket computer|tablet|laptop)\b/,'prop','Computer'],
  [/\b(?:playing|play|plays|ball)\b/,'hobby','Play'],
  [/\b(?:education|studying)\b/,'hobby','Education'],[/\b(?:nature|gardening)\b/,'hobby','Nature'],
  [/\bfitness\b/,'hobby','Fitness'],[/\bmusic\b/,'hobby','Music'],[/\bfashion\b/,'hobby','Fashion'],
  [/\b(?:friendly|sociable)\b/,'sociability',78],
  [/\b(?:bangs|fringe)\b/,'style','Fringe'],
  [/\b(?:blue eyes|eyes blue)\b/,'iris','Sky'],[/\b(?:yellow eyes|eyes yellow)\b/,'iris','Yellow'],
  [/\b(?:blue|indigo) (?:sweater|jacket|top|hoodie|shirt)\b/,'color','Indigo'],
  [/\bcream (?:sweater|jumper|pullover|top|shirt|hoodie)\b/,'color','Cream'],
]
const alternatives={
  helmet:{field:'hat',value:'Track cap',label:'Glass helmet'},
  wings:{field:'detail',value:'Flower',label:'Wings'},
}
export function localTurn(prompt,c){
  const raw=normalized(prompt)
  if(/^(?:please )?(undo|redo)\b/.test(raw))return {history:raw.includes('undo')?'undo':'redo'}
  if(/\b(?:publish|persist|share|save|delete|remove from (?:the )?hill|owner mode)\b/.test(raw))
    return {notice:'I can edit this private draft. Use Save to decide who sees it.'}
  const {text,locked}=constraints(prompt)
  if(!text.replace(/[\s,.!?]/g,''))return {notice:'I kept your draft as it was.'}
  if(/\bblue (one|option)\b/.test(text))return {operations:[action('choice','blue','ask')]}
  const list=new Map()
  const put=a=>{if(!locked.has(a.field))list.set(a.field,a)}
  const show=/\b(?:reacts?|reacting|respond|replay|watch|preview|try|show me)\b/.test(text)
  const ev=events.find(e=>text.includes(e))
  if(show&&ev)put(preview('event',ev))
  if(/\b(?:show|see|turn|view|rotate)\b/.test(text)){
    const angle=views.find(v=>new RegExp('\\b'+v+'\\b').test(text))
    if(angle)put(preview('view',angle))
  }
  const type=looks.personality.find(k=>new RegExp('\\b'+k.toLowerCase()+'\\b').test(text))
  if(type){
    put(action('personality',type))
    const sub=text.match(new RegExp(type.toLowerCase()+'\\s+([ab])\\b'))
    if(sub)put(action('subtype',sub[1].toUpperCase()))
  }
  for(const [pattern,key,value] of aliases){
    if(show&&ev&&key==='hobby')continue
    if(pattern.test(text))put(action(key,value))
  }
  if(list.has('outfit')&&!list.has('color')&&list.get('outfit').value==='Denim jacket')put(action('color','Original'))
  if(list.has('style')&&c.draft.style==='Fringe'&&/\bchange\b/.test(text))put(action('style','Side sweep'))
  if(/\b(?:aloof|quieter|less social|more reserved|shyer)\b/.test(text))
    put(action('sociability',/\b(?:little|bit|slightly)\b/.test(text)?-8:-20,'adjust'))
  for(const key of Object.keys(alternatives))if(text.includes(key))put(action(alternatives[key].field,key,'alternative'))
  return {operations:[...list.values()]}
}

function fail(reason='The suggestion did not fit. Your draft is unchanged.'){
  throw Object.assign(new Error(reason),{code:'invalid'})
}
function checked(op,c){
  if(!shape(op,['op','field','value'])||!operations.includes(op.op)||!fields.includes(op.field)||
    typeof op.value!=='string'||op.value.length>36||!op.value)fail()
  const {op:kind,field,value}=op
  if(kind==='show'){
    if(field==='view'?views.includes(value):field==='event'&&events.includes(value))return op
  }else if(kind==='ask'){
    if(field==='choice'&&value==='blue')return op
  }else if(kind==='alternative'){
    if(own(alternatives,value)&&field===alternatives[value].field)return op
  }else if(ids.includes(field)){
    if(own(ranges,field)){
      if(!/^-?(0|[1-9]\d{0,2})$/.test(value))fail()
      const n=Number(value),[lo,hi]=ranges[field]
      if(kind==='adjust'?(traits.includes(field)&&n!==0&&Math.abs(n)<=25):n>=lo&&n<=hi)
        return {...op,value:n}
    }else if(kind==='set'){
      const catalog=c.mode==='create'?looks:partsFor(c.draft)
      if(catalog[field]?.includes(value)||field==='personality'&&looks.personality.includes(value))return op
    }
  }
  fail()
}

export function applyTurn(c,prompt,proposal,currentRevision=c.revision){
  if(!validContext(c)||!Number.isInteger(currentRevision)||c.revision!==currentRevision)
    fail('Your draft changed. Try again from the current look.')
  if(!shape(proposal,['operations'])||!Array.isArray(proposal.operations)||
    !proposal.operations.length||proposal.operations.length>maxActions)fail()
  const ops=proposal.operations.map(op=>checked(op,c))
  if(new Set(ops.map(a=>a.field)).size!==ops.length)fail()
  const local=localTurn(prompt,c)
  if(local.history||local.notice)fail()
  if(ops.some(a=>a.op==='ask')){
    if(ops.length!==1)fail()
    return {recipe:c.draft,changes:[],questions:['Did you mean blue eyes or a blue top?'],alternatives:[]}
  }
  const {locked,text}=constraints(prompt)
  const allowed=mentioned(text)
  if(/\b(?:blue|yellow) eyes\b|\beyes (?:blue|yellow)\b/.test(text)){
    for(const k of ['eyeset','eyes','glance'])allowed.delete(k)
  }
  const previewOnly=local.operations.length>0&&local.operations.every(a=>a.op==='show')
  const known=new Map(local.operations.map(a=>[a.field,a]))
  for(const op of local.operations)allowed.add(op.field)
  const narrow=previewOnly||/\b(?:just|only|keep the rest|keep everything)\b/.test(normalized(prompt))||
    c.mode==='edit'&&(allowed.size>0||known.size>0)
  let r=c.mode==='create'&&!previewOnly?newDraft():{...c.draft}
  const old=r.version!==3
  const notices=[]
  const next={}
  const explicit=new Set()
  for(const op of ops){
    const {op:kind,field:key,value}=op
    if(kind==='show'){
      if(!known.has(key)&&!/\b(?:replay|show|view|rotate|turn|watch|react|try)\b/.test(text))fail()
      next[key]=value
      continue
    }
    if(previewOnly||locked.has(key)||narrow&&allowed.size&&!allowed.has(key))fail()
    if(kind==='alternative'){
      const alt=alternatives[value]
      if(!text.includes(value))fail()
      notices.push(alt.label+' unavailable. Tried '+alt.value+' instead.')
      next[key]=alt.value
    }else if(kind==='adjust'){
      const [lo,hi]=ranges[key]
      const delta=known.get(key)?.op==='adjust'?Number(known.get(key).value):value
      next[key]=Math.min(hi,Math.max(lo,r[key]+delta))
    }else next[key]=value
    explicit.add(key)
  }
  if(next.head&&next.head!==r.head&&!old){
    const changed=changeSpecies(r,next.head)
    if(c.mode==='create'&&next.head!=='Human'){
      const ref=next.head==='Cat'?residents.Yuzu:residents.Tech
      for(const k of ['bottoms','shoes','nose','brow','style','mouth'])changed[k]=ref[k]
    }
    const fitted=ids.filter(k=>r[k]!==changed[k]&&!explicit.has(k))
    if(fitted.some(k=>locked.has(k)))fail('That species needs a different fit. Your draft is unchanged.')
    if(fitted.length&&c.mode==='edit')notices.push('Adjusted '+fitted.join(', ')+' for the new body.')
    r=changed
  }
  if(next.personality){
    const preset=old?personality(next.personality):disposition(next.personality)
    for(const [key,value] of Object.entries(preset))if(!locked.has(key))r[key]=value
  }
  for(const key of explicit){
    if(key==='personality')continue
    if(!old&&!fits(r.head,key,next[key]))fail('That part needs another body type. Your draft is unchanged.')
    r[key]=next[key]
  }
  if(!valid(r))fail()
  const changes=Object.keys(r).filter(key=>r[key]!==c.draft[key])
  if(changes.some(k=>locked.has(k)))fail()
  return {recipe:r,changes,alternatives:notices,questions:[],event:next.event,view:next.view}
}

// Derive exact relative slider steps and named parts here. The model can
// propose catalog IDs, never arbitrary text that will be displayed or run.
export function resolveTurn(c,prompt,proposal){
  if(!validContext(c))fail()
  applyTurn(c,prompt,proposal)
  const result=new Map(proposal.operations.map(op=>[op.field,op]))
  const local=localTurn(prompt,c)
  if(result.has('choice'))return proposal
  if(c.mode==='create'||c.draft.version===3){
    for(const op of local.operations){
      if(op.op==='ask')return {operations:[op]}
      if(op.field==='style'&&result.has(op.field)&&result.get(op.field).value!==c.draft.style)continue
      if(op.field==='head'&&c.mode==='edit'&&/\b(?:her|his|their) (?:calico|tabby)\b/i.test(prompt))continue
      result.set(op.field,op)
    }
  }
  const out={operations:[...result.values()]}
  applyTurn(c,prompt,out)
  return out
}
