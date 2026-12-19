// Local-only. The ledger never goes in the site build or in a reviewer’s folder.
// Edit rounds.json at dispatch and on each result, then run this file to refresh both views.
import { readFileSync, existsSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const base = new URL('../planning/villager/reviews/', import.meta.url)
const file = name => new URL(name, base)
const rounds = JSON.parse(readFileSync(file('rounds.json'), 'utf8'))
const names = { astra:'Astra 6.3', opus:'Opus 5.5', pi:'Fable 5.2 via Pi', neon:'Gemini 4 Neon', claude:'Fable 5.2 via Claude' }
const timeZone = 'America/Los_Angeles'
const date = new Intl.DateTimeFormat('en-US', { timeZone, month:'short', day:'numeric', year:'numeric' })
const time = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle:'h23', hour:'2-digit', minute:'2-digit', second:'2-digit', timeZoneName:'short' })
const when = v => date.format(new Date(v))+' · '+time.format(new Date(v))
const title = id => id[0].toUpperCase()+id.slice(1)
const text = s => String(s).replaceAll('&', '&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const score = v => v == null ? '—' : Number.isInteger(v) ? v.toFixed(1) : String(v)
const median = vals => {
  const sorted = vals.filter(Number.isFinite).sort((a,b) => a-b)
  return sorted.length === 4 ? (sorted[1]+sorted[2])/2 : null
}
const labels = ['Design','Animation','Personality','Walking','Ball play']
const target = 8.6
const summary = row => row.summary + (row.derived ? ' The score is the mean of five reported character scores.' : '')
const reviewName = a => a.status === 'Substituted' ? 'Opus 5.5 for Fable 5.2' : names[a.reviewer]
// Earlier panels have fewer recordings. Only offer clips from the
// round being read, without copying any media into the log or build.
const recordings = [
  ['Turntable','turn'], ['Walking','walking'], ['Group gait','gait'],
  ['Passes','passes'], ['Rally','rally'], ['Ball','desktop-ball'], ['Phone ball','phone-ball'],
  ['Bench','desktop-bench'], ['Drop','desktop-drop'], ['Quiet minute','desktop-quiet'],
]
const seen = new Set()
const times = new Set()
for (const [i,r] of rounds.entries()) {
  assert(/^[a-z]+$/.test(r.id) && !seen.has(r.id) && r.note && r.attempts.length, r.id)
  seen.add(r.id)
  const votes = []
  for (const a of r.attempts) {
    assert(Number.isFinite(Date.parse(a.time)) && a.time.endsWith('Z') && !times.has(a.time), a.time)
    times.add(a.time)
    assert(names[a.reviewer] && a.effort && a.status && a.summary, JSON.stringify(a))
    assert(a.scores.every(v => Number.isFinite(v) && v >= 0 && v <= 10), a.time)
    if (a.source) assert(/^[a-z0-9-]+\.md$/.test(a.source) && existsSync(file('../proof/'+a.source)), a.source)
    if (a.status === 'Scored') {
      assert(a.source && [1,3,5].includes(a.scores.length) && a.reviewer !== 'claude', a.time)
      assert(!votes.some(v => v.reviewer === a.reviewer), 'Duplicate vote '+r.id+' '+a.reviewer)
      votes.push(a)
    } else assert(a.scores.length === 0 || a.status === 'Substituted', a.time)
  }
  r.number = String(i+1).padStart(2,'0')
  r.attempts.sort((a,b)=>a.time.localeCompare(b.time))
  r.start = r.attempts[0].time
  assert(i === 0 || rounds[i-1].start < r.start, r.id)
  r.medians = labels.map((_,j) => median(votes.map(a=>a.scores[j])))
  r.count = votes.length
  const checks = '../verification/stride/'+r.id+'.md'
  if (existsSync(file(checks))) r.checks = checks
  r.clips = recordings.map(([label,name])=>[label,'../proof/'+r.id+'/'+name+'.mp4',
    name==='turn'?24:['walking','gait'].includes(name)?60:30])
    .filter(([,href])=>existsSync(file(href)))
}
const rows = rounds.flatMap(r=>r.attempts)
const full = rounds.filter(r=>r.count===4)
const votes = rows.filter(r=>r.status==='Scored').length
const recent = [...rounds].reverse()
const caption = 'The current target is a median of '+target+'/10 or higher in each of the five categories. Pacific time. Round start is the first dispatch. Each row has its own dispatch time and requested effort. Scores are out of 10. A median needs all four reviewers in that category. A dash means no score. Failed attempts and substitutions stay visible and carry no vote.'
const metrics = rounds.length+' rounds · '+full.length+' complete panels · '+votes+' scored reviews · '+rows.length+' attempts'
const display = r => r.medians.map(m=>m?.toFixed(2) ?? '—')
const source = a => a.source ? '../proof/'+a.source : ''
const md = ['# Resident reviews', '',metrics,'',caption,'','[Interactive view](index.html) · [Source data](rounds.json)','',
  '| Round | First dispatch | Reviews | '+labels.join(' | ')+' |',
  '| --- | --- | ---: |'+labels.map(()=>' ---: |').join(''),
  ...recent.map(r=>'| ['+r.number+' '+title(r.id)+'](#'+r.number+'-'+r.id+') | '+when(r.start)+' | '+r.count+'/4 | '+display(r).join(' | ')+' |'), '']
for (const r of recent) {
  md.push('## '+r.number+' '+title(r.id),'',r.note+(r.checks?' [Local checks]('+r.checks+')':''),'')
  if (r.clips.length) md.push(r.clips.map(([label,href])=>'['+label+']('+href+')').join(' · '),'')
  md.push('| Dispatched | Reviewer | Effort | Status | '+labels.join(' | ')+' | Feedback |',
    '| --- | --- | --- | --- |'+labels.map(()=>' ---: |').join('')+' --- |')
  for (const a of r.attempts) {
    const name = a.source ? '['+reviewName(a)+']('+source(a)+')' : reviewName(a)
    md.push('| '+[when(a.time),name,a.effort,a.status,...labels.map((_,i)=>score(a.scores[i])),summary(a).replaceAll('|','&#124;')].join(' | ')+' |')
  }
  md.push('', '[Back to rounds](#resident-reviews)', '')
}
writeFileSync(file('reviews.md'),md.join('\n'))
const template = readFileSync(new URL('./villager-reviews.html', import.meta.url),'utf8')
const colors = ['#11644f','#994939','#615294','#066e9e','#b36415']
const chart = []
const x = i => 34 + (i*644)/Math.max(1,rounds.length-1)
const available = rounds.flatMap(r=>r.medians).filter(Number.isFinite)
const bottom = Math.min(7.5,Math.floor(Math.min(...available)*2)/2)
const top = Math.max(9.25,Math.ceil(Math.max(...available)*2)/2)
const y = val => 15 + (top-val)*99/(top-bottom)
for(let n=bottom;n<=top;n+=(top-bottom>3 ? 1 : .5)) {
  if (Math.abs(y(n)-y(target)) < 12) continue
  chart.push(`<path d="M34 ${y(n)}H678" stroke="#e7e6de"/><text x="2" y="${y(n)+4}">${n.toFixed(1)}</text>`)
}
chart.push(`<path d="M34 ${y(target)}H678" stroke="#a84320" stroke-dasharray="4 4"/><text style="fill:#a84320" x="2" y="${y(target)+4}">${target}</text>`)
for (const [j,label] of labels.entries()) {
  let prev
  for (const [i,r] of rounds.entries()) {
    const m=r.medians[j]
    if (m!=null) {
      if (prev!=null) chart.push(`<path d="M${x(i-1)} ${y(prev)}L${x(i)} ${y(m)}" stroke="${colors[j]}" stroke-width="2" />`)
      chart.push(`<circle cx="${x(i)}" cy="${y(m)}" r="4.3" stroke="white" fill="${colors[j]}"/>`)
    }
    prev=m
  }
}
// Each round owns a full column so nearby points and connecting lines
// can't intercept taps. One keyboard stop reads every available score.
const gap=644/Math.max(1,rounds.length-1)
for(const [i,r] of rounds.entries()){
  if (!r.medians.some(Number.isFinite)) continue
  const values=r.medians.map((v,j)=>v==null?'':labels[j]+' '+v.toFixed(2)).filter(Boolean)
  const point=[title(r.id),...values].join(' · ')
  const left=Math.max(23,x(i)-gap/2),right=Math.min(691,x(i)+gap/2)
  chart.push(`<a href="#${r.id}" aria-label="${point}" data-jump="${r.id}"><title>${point}</title><rect x="${left}" y="8" width="${right-left}" height="112" fill="transparent"/></a>`)
}
for(const [i,r] of rounds.entries()) if ((i+1)%5===0 || i===0) chart.push(`<text x="${x(i)}" y="134" text-anchor="middle">${r.number}</text>`)
const contents = recent.map((r,i)=>{
  const clips = r.clips.length ? `<div class="clips" role="group" aria-label="Round ${r.number} recordings">
    ${r.clips.map(([label,href,fps])=>`<a href="${href}" data-fps="${fps}">${label}</a>`).join('')}</div>` : ''
  const metric = r.count<4 ? r.count+'/4 scored' : display(r).map((v,j)=>v==='—'?'':labels[j]+' '+v).filter(Boolean).join(' · ')
  const table = r.attempts.map(a=>`<tr data-reviewer="${a.reviewer}" data-status="${text(a.status)}">
<td><strong>${a.source?`<a href="${source(a)}">${reviewName(a)} ↗</a>`:reviewName(a)}</strong>
<time datetime="${a.time}">${when(a.time)}</time><small>${text(a.effort)} effort${a.status==='Scored'?'':' · <b>'+text(a.status)+'</b>'}</small></td>
${labels.map((label,j)=>`<td data-label="${label}">${score(a.scores[j])}</td>`).join('')}<td>${text(summary(a))}</td></tr>`).join('')
  return `<details id="${r.id}" ${i===0?'open':''}><summary><span class="num">${r.number}</span><span><strong>${title(r.id)}</strong>
<time datetime="${r.start}">${when(r.start)}</time></span><span class="stat">${metric}</span></summary>
<p>${text(r.note)}${r.checks?` <a href="${r.checks}">Local checks ↗</a>`:''}</p>${clips}<table><thead><tr><th>Reviewer &amp; dispatch</th>${labels.map(l=>'<th>'+l+'</th>').join('')}<th>Feedback</th></tr></thead><tbody>${table}</tbody></table></details>`
}).join('\n')
const html = template.replace('<!--stats-->',metrics).replace('<!--caption-->',caption).replace('<!--rows-->',()=>contents)
 .replace('<!--target-->',String(target))
 .replace('<!--chart-->',chart.join('')).replace('<!--legend-->',labels.map((l,i)=>available.length&&rounds.some(r=>r.medians[i]!=null)?`<span style="color:${colors[i]}">● ${l}</span>`:'').join(' '))
writeFileSync(file('index.html'),html)
console.log(metrics+' · '+fileURLToPath(file('index.html')))
