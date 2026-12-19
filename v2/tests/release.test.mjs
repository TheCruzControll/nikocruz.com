import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import worker from '../worker.mjs';

const home=readFileSync('public/index.html','utf8');
const get=(path,env={},method='GET')=>worker.fetch(new Request('https://nikocruz.com'+path,{method}),env);

test('the public entry has every local dependency and Toe Beans in both sizes',()=>{
  for(const [,src] of home.matchAll(/(?:src|href)="(?!https:|mailto:)([^"?]+)/g)){
    assert.ok(existsSync('public/'+src.replace(/^\//,'')),src);
  }
  for(const file of ['mark.svg','favicon.svg']){
    assert.match(readFileSync('public/'+file,'utf8'),/Toe Beans/);
  }
  assert.match(readFileSync('public/shelf.js','utf8'),/mailto:hi@nikocruz\.com/);
  for(let i=1;i<=14;i++){
    for(const size of ['','thumb/'])assert.ok(existsSync('public/photos/'+size+String(i).padStart(2,'0')+'.webp'));
  }
});

test('bookmarks open v2 and old editor paths and writes stay closed',async()=>{
  const env={ASSETS:{fetch:r=>new Response(new URL(r.url).pathname==='/'?home:null,{status:new URL(r.url).pathname==='/'?200:404})}};
  assert.equal(await (await get('/',env)).text(),home);
  for(const [path,hash] of [['/about','#about'],['/contact.html','#contact'],['/projects/','#projects'],['/projects/performance-coach','#performance-coach'],['/projects/boris/','#boris']]){
    assert.equal((await get(path,env)).headers.get('Location'),'https://nikocruz.com/'+hash);
  }
  for(const path of ['/edit','/v1/','/api/owner','/.git/config'])assert.equal((await get(path,env)).status,404);
  assert.equal((await get('/api/github',env,'POST')).status,405);
});

test('GitHub activity has the public calendar shape and ignores visitor input',async t=>{
  const day=86400000;
  const data=Array.from({length:56},(_,i)=>{
    const date=new Date(Date.UTC(2026,0,4)+i*day).toISOString().slice(0,10);
    return '<td data-date="'+date+'" data-level="2" id="d'+i+'"></td><tool-tip for="d'+i+'">3 contributions</tool-tip>';
  }).join('');
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(url,'https://github.com/users/TheCruzControll/contributions');
    assert.equal(new Headers(init.headers).has('cookie'),false);
    return new Response(data);
  });
  const res=await get('/api/github?account=ignored');
  assert.equal(res.status,200);
  const json=await res.json();
  assert.equal(json.levels.length,56);
  assert.equal(json.contributions,168);
});

test('the plain portfolio has direct links even without the shelf scripts',()=>{
  assert.match(home,/<div id="app" hidden>/);
  const basic=home.match(/<main id="basic">([\s\S]+?)<\/main>/)[1];
  assert.match(basic,/Boris/);
  assert.match(basic,/Performance Coach/);
  for(const url of ['mailto:hi@nikocruz.com','https://github.com/TheCruzControll','https://github.com/TheCruzControll/performance-coach']){
    assert.ok(basic.includes('href="'+url+'"'));
  }
});
