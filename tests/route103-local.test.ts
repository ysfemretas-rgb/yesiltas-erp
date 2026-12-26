import test from 'node:test'
import assert from 'node:assert/strict'
import {GET} from '../lib/route.mocked.ts'
import {memory,reset} from '../lib/supabaseAdmin.mock.ts'
const request=(secret?:string)=>new Request('https://local.invalid/api/cron/market-prices',{headers:secret?{authorization:'Bearer '+secret}:{}})
let fetchCalls:string[]=[]
const html='<table><thead><tr><th>iPhone Modeli</th><th>Batarya Değişim Fiyatı</th></tr></thead><tbody><tr><td>iPhone 14 Pro</td><td>2.000 TL</td></tr></tbody></table>'
function setup(mode='ok'){
 reset();fetchCalls=[];process.env.CRON_SECRET='LOCAL_SYNTHETIC_ONLY';delete process.env.MARKET103_ENABLED_SOURCES
 globalThis.fetch=async(url:any,options:any)=>{assert.equal(options.redirect,'error');fetchCalls.push(String(url));if(String(url).endsWith('/robots.txt'))return new Response(mode==='robots'?'User-agent: *\nDisallow: /':'User-agent: *\nDisallow:',{headers:{'content-type':'text/plain'}});if(mode==='http')return new Response('failed',{status:503});if(mode==='redirect')throw new TypeError('redirect');if(mode==='schema')return new Response('<html>invalid</html>',{headers:{'content-type':'text/html'}});if(mode==='size')return new Response('x'.repeat(2000001),{headers:{'content-type':'text/html'}});return new Response(html,{headers:{'content-type':'text/html'}})}
}
const enable=()=>{process.env.MARKET103_ENABLED_SOURCES='alpatel-battery'}
test('secret missing and wrong: 401, no db or network',async()=>{setup();enable();for(const s of [undefined,'wrong'])assert.equal((await GET(request(s))).status,401);delete process.env.CRON_SECRET;assert.equal((await GET(request('LOCAL_SYNTHETIC_ONLY'))).status,401);assert.equal(memory.calls+fetchCalls.length,0)})
test('disabled: no external requests or writes',async()=>{setup();const r=await GET(request('LOCAL_SYNTHETIC_ONLY'));assert.equal(r.status,200);assert.equal((await r.json()).status,'disabled');assert.equal(memory.calls+fetchCalls.length,0)})
test('unknown source: rejected before database/network',async()=>{setup();process.env.MARKET103_ENABLED_SOURCES='unknown';assert.equal((await GET(request('LOCAL_SYNTHETIC_ONLY'))).status,400);assert.equal(memory.calls+fetchCalls.length,0)})
test('allowed mock, exact candidate, duplicate and parallel repeat',async()=>{setup();enable();const rs=await Promise.all([GET(request('LOCAL_SYNTHETIC_ONLY')),GET(request('LOCAL_SYNTHETIC_ONLY'))]);const status=(await Promise.all(rs.map(r=>r.json()))).flatMap(r=>r.results.map((s:any)=>s.status));assert.deepEqual(status.sort(),['already_attempted','ok']);assert.equal(memory.claims.size,1);assert.equal(memory.candidates.length,1);assert.equal(memory.candidates[0].model_key,'iphone 14 pro');assert.equal(memory.candidates[0].price_try,2000);assert.equal(memory.candidates[0].service,'battery');assert.equal(fetchCalls.length,2);assert.equal((await (await GET(request('LOCAL_SYNTHETIC_ONLY'))).json()).results[0].status,'already_attempted');assert.equal(fetchCalls.length,2)})
for(const mode of ['robots','http','redirect','schema','size'])test('fail closed '+mode,async()=>{setup(mode);enable();const r=await GET(request('LOCAL_SYNTHETIC_ONLY'));assert.equal(r.status,502);assert.equal(memory.candidates.length,0);assert.equal([...memory.claims.values()][0].status,'failed');assert.equal([...memory.claims.values()][0].count,0);if(mode==='robots')assert.equal(fetchCalls.length,1)})
