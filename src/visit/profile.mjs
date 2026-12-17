// More specific questions within a subject win over that subject's introduction.
// A follow-up may reuse a subject, but only when it matches one of its details.
const code = /\b(github|source code|repo(?:sitory)?|see (?:the |his |its )?code|see how it worked|link)\b/
const topics = {
  games: {
    about: /mario kart|n64|nintendo 64|puzzles?|sudoku|word search|games?.*(?:growing up|as a kid|little)|(?:why|drew|made|inspir|got).*(?:computer science|\bcs\b|programming|coding)|(?:get|got).*into (?:coding|programming|software|tech)/,
    kart: /who.*play (?:as|in)|which character|(?:favorite|favourite|go-to|main|pick|character|solo|alone|play with).*kart|donkey kong|play.*(?:alone|with|solo)|\bmain\b/,
  },
  dungeon: {
    about: /dungeon ?masters?|bullet hell|top.down shooter|first (?:video )?game\b|(?:build|built|made|make|develop|code|create)(?:d)? (?:his own |a |any )?(?:video )?games?\b/,
    gamecode: code,
    tuning: /fun|like (?:best|working|about)|favou?rite|enjoy|tweak|fire rate|experiment|enemy count/,
  },
  boris: {
    about: /\bboris\b|discord bot|card.collecting|league of legends|card drop|double claims?/,
    botcode: code,
    claims: /race condition|same card|double|twice|simultaneous|atomic|concurren|proud|fun|favou?rite|enjoy/,
    drops: /drop|claim|captur|raffle|buttons?|how (?:did|does|do|can).*(?:it|boris|bot|cards?) work|how it worked/,
  },
  coach: {
    about: /performance[ -]?coach|workout (?:app|planner)|training app|plan.*workouts|use.*for (?:his )?workouts|coach base|(?:uses?|using) (?:it )?(?:every day|daily)/,
    coachcode: /github|source code|repository|repo\b|\btry\b|can (?:i|we) use|is it public|see (?:the |his )?code/,
    coachstack: /use.*to (?:build|make)|stack|built (?:with|in)|technolog|offline|svelte|postgres/,
    coachwhy: /\bwhy\b|spreadsheet|other apps|his own/,
    lighter: /look like|example|adjust|lighter|tired|weight|fatigue|fewer sets|reduc|less load/,
    advice: /advice|history|based? (?:its|on)|decide|recommend|how does it work/,
  },
  blend: {
    about: /\bblend\b|first (?:paid )?(?:tech |engineering |software )?(?:job|role)|intern(?:ship)?\b(?!.*(?:meta|mentor))|home ?light|insurance|\bsqs|websockets?|(?:insurance|slow|faster|speed).*quotes?\b/,
    portal: /customer|buy|policy|coverage|portal|borrower.*do/,
    quotes: /(?:what|why|how).*(?:slow|fast|speed|quick|delay|wait)|salesforce|sqs|websockets?|parallel/,
    homelight: /home ?light|real estate|lite\b|what else|referr/,
    internship: /intern|start at blend|first (?:paid )?(?:tech |software |engineering )?(?:job|role)|first bank/,
  },
  meta: {
    about: /\bmeta\b|ads reporting|metric[s ]+personali[sz]ation|(?:manage|mentor).*intern|mentor(?:ing|ship)?\b/,
    support: /support|debug|audit/,
    mentoring: /mentor|other engineers|manag.*intern|junior/,
    metrics: /second project|personali[sz]|measurement profile|advertiser/,
  },
  current: {
    about: /\bpostman\b|\biam enterprise\b|what (?:does|is) (?:niko|he) (?:do|doing) (?:now|today|these days|for work)|current (?:job|role|company)|where (?:does|is).*(?:work|employed)|where do you work|email (?:address )?changes?|chang\w* (?:an? |his |the )?email|\botp\b/,
    verification: /one thing|first (?:project|thing|task)|(?:built|build|implement|work(?:ed|ing)? on|shipped)|verif|email (?:address )?changes?|chang.*email|otp\b|one.time code/,
  },
  training: {
    about: /muay thai|boxing gloves|kickboxing|switch kicks?|\bfighter\b/,
    switchkick: /favou?rite|move|kick\b|feint|fake|combo|combination/,
  },
  taekwondo: {
    about: /tae ?kwon ?do|martial arts|black belt|nationals\b/,
    nationals: /nationals|tournament|place|medal|competi/,
  },
  running: {
    about: /marathon|^running\b|(?:started|start|always|g[oe]t into|liked|often|much|how far|long|typical|many).*(?:run\b|running)|(?:run|running).*(?:days|miles|weekly|week)|\b5k\b/,
    marathon: /which|when|where|oakland|marathon/,
    mileage: /how (?:much|long|far|often|many)|typical|days|miles|week|5k\b|sunday/,
  },
  genres: {
    about: /listens? to|genres?|music.*(?:into|like|taste|listen)|(?:kind|type|taste).*music|spotify|wrapped|most.played song|top (?:artist|song)/,
    topsong: /(?:top|most.played|number one|#1) (?:track|song)|(?:song|track).*most/,
    wrapped: /^(?!.*genres?).*(?:wrapped|spotify|top artists?|2026)/,
  },
  outfit: {
    about: /wear\b.*denim|(?:jacket|jeans).*from|(?:denim|jacket|jeans).*(?:real life|actually|wear|brand)|(?:usually|actually|typically).*wear|taiga takahashi|which denim pieces/,
    pieces: /which|pieces|lot 70[34]|jacket|trousers|jeans|brand|from/,
  },
  calico: {
    about: /\b(?:boh ?boh|calico)\b|(?:keyboard|cuddles?).*cat|cat.*(?:keyboard|cuddles?)/,
    bohname: /name|called|spirited away/,
    keyboard: /keyboard|desk|typ(?:e|ing)|computer|working|pets|website/,
  },
  tabby: {
    about: /\b(?:yuzu|tabby)\b|cat.*dinner|(?:when|why).*hungry/,
    dinner: /hungr(?:y|ier)|dinner|food|feed|mealtime|yell|meow|attention/,
  },
}

const direct = {
  sideprojects: /side projects?|personal projects?|other projects|what else.*(?:built|made|created)|outside (?:the |his )?(?:portfolio|website)/,
  hometown: /what part of .* (?:from|grow up)|where(?:'s| (?:is|are|was|did|does)) (?:niko(?: cruz)?|he|you) (?:originally )?(?:from|born|grow up|raised)\b|hometown|bay area native|(?:grew|grow) up where/,
  firstcode: /first (?:(?:coding|programming|computer) )?language|language.*learn first|first (?:coding|programming|computer science) class|(?:start|learn|began).*(?:cod(?:e|ing)|programming)|\bscratch\b/,
  college: /(?:where|which|when|what|degree|major|did).*(?:university|college|graduate|degree|major|go to school)|sf state|sfsu|\beducation\b/,
  fullstack: /(?:his|your|niko's) tech stack|front.?end|back.?end|full.?stack|(?:programming )?languages?.*(?:know|use|work|prefer)|(?:tech stack|technolog\w+).*(?:at (?:blend|meta|postman)|across|job|roles)/,
  technology: /interested in (?:right now|lately|these days)|(?:tech(?:nology)?|ai).*(?:into|interest|curious|experiment)|(?:interest|into|curious).*(?:tech(?:nology)?|\bai\b)|ai agents?|agentic/,
  framework: /(?:favou?rite|prefer|choos|pick).*framework|framework.*(?:use|like|prefer|pick|choose)/,
  learn: /(?:want|hope|like|plan).*learn|learn.*next|inside.*(?:llms?|language models?)/,
  band: /instrument|tuba|marching band|all.state|\bband\b/,
  djhistory: /(?:is|was) (?:he|niko|niko cruz|you) (?:ever |actually |really )?a dj\b|does (?:he|niko) dj|ever dj/,
  artist: /favou?rite (?:music(?:al)? )?(?:artist|musician|rapper|song|track)|tyler[ ,]+the creator|new magic wand/,
  style: /(?:influenc|inspir|got .*into).*(?:his style|clothes|clothing|fashion)|(?:fashion|clothing|style).*(?:inspir|influenc)/,
  art: /\b(?:art|artists)\b.*(?:like|enjoy|into|follow)|(?:like|enjoy|into).*\b(?:art|artists)\b|turrell|nara|giant robot/,
  mitzi: /\bmitzi\b|favou?rite villager/,
}

const subjectFor = new Map()
for (const [id, subject] of Object.entries(topics)) {
  subjectFor.set(id, id)
  for (const key of Object.keys(subject)) if (key !== 'about') subjectFor.set(key,id)
}
// These IDs are also used to validate the published interview answers.
export const profileTopics = [
  ...Object.keys(direct),
  ...[...subjectFor.keys()].filter(id=>id!=='current' && id!=='training'),
]

const next = {
  studio:'wardrobe', design:'inspiration', characters:'animation', bio:'interests',
  runner:'running', cats:'characters', projects:'sideprojects', work:'experience',
  hometown:'college', games:'kart', firstcode:'college', college:'dungeon',
  sideprojects:'dungeon', dungeon:'tuning', tuning:'gamecode', boris:'drops', drops:'claims', claims:'botcode',
  coach:'coachwhy', coachwhy:'lighter', lighter:'advice', advice:'coachstack', coachstack:'coachcode',
  internship:'portal', portal:'blend', blend:'quotes', quotes:'homelight', current:'verification',
  meta:'metrics', metrics:'support', support:'mentoring', technology:'learn', training:'switchkick',
  taekwondo:'nationals', running:'marathon', marathon:'mileage', genres:'wrapped', wrapped:'topsong',
  outfit:'pieces', fashion:'outfit', calico:'keyboard', keyboard:'bohname', tabby:'dinner',
}

export function nextTopic(previous) {
  return Object.hasOwn(next, previous) ? next[previous] : undefined
}

function detail(subject, text) {
  return Object.entries(subject).find(([key, pattern]) => key !== 'about' && pattern.test(text))?.[0]
}

export function lookupProfile(text, previous = '') {
  if (/^(?:tell me more|more|what else|go on|and then|why|how does it work)[?.!]*$/.test(text))
    return nextTopic(previous) ?? 'unknown'

  // Keep questions about how the hill works separate from the cats' stories.
  if (/\b(ball|butterflies|butterfly|shader|studio|animation|personality|wardrobe|tint)\b/.test(text)) return
  if (/\b(?:site|portfolio|website|homepage)\b/.test(text) && !/boh ?boh|calico|outside/.test(text)) return
  if (/why.*(?:join|leave|switch|left).*(?:postman|meta|blend)|how much.*(?:sav|revenue)|favou?rite (?:snack|food)|email verification code/.test(text)) return 'unknown'

  const subject = Object.keys(topics).find(id=>topics[id].about.test(text))
  if (subject) {
    const specific = detail(topics[subject], text)
    if (specific) return specific
    if (['blend','meta','current'].includes(subject) && direct.fullstack.test(text)) return 'fullstack'
    return subject
  }
  const hit = Object.keys(direct).find(id=>direct[id].test(text))
  if (hit) return hit
  const last = subjectFor.get(previous)
  if (last==='tabby' && /her name|named her|call her/.test(text)) return 'tabby'
  if (last) return detail(topics[last],text)
}
