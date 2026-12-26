import {getSupabaseAdmin} from "./supabaseAdmin.mock.ts"
import {sources103,parseSource103,robotsAllows103} from "./marketSources103.ts"
export const dynamic="force-dynamic"
export const runtime="nodejs"
export const maxDuration=60
const dateTR=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
async function getText(url:string,maxBytes:number,allow404=false):Promise<string>{
 const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),6500)
 try{
  const r=await fetch(url,{cache:'no-store',redirect:'error',signal:controller.signal,headers:{'User-Agent':'YesiltasMarketMonitor/1.0','Accept':'text/html,text/plain;q=0.9'}})
  if(allow404&&r.status===404)return ''
  if(!r.ok||!r.body)throw Error('HTTP '+r.status)
  const type=r.headers.get('content-type')||''
  if(!/text\/(?:html|plain)|application\/xhtml\+xml/i.test(type))throw Error('Beklenmeyen içerik türü')
  const reader=r.body.getReader();let n=0;const decoder=new TextDecoder();let text=''
  while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>maxBytes){await reader.cancel();throw Error('Boyut sınırı')}text+=decoder.decode(value,{stream:true})}
  return text+decoder.decode()
 }finally{clearTimeout(timeout)}
}
export async function GET(req:Request){
 const secret=process.env.CRON_SECRET
 if(!secret||req.headers.get('authorization')!=='Bearer '+secret)return Response.json({error:'unauthorized'},{status:401})
 const enabled=(process.env.MARKET103_ENABLED_SOURCES||'').split(',').map(s=>s.trim()).filter(Boolean)
 if(!enabled.length)return Response.json({status:'disabled',message:'Kaynak izni verilmedi.'})
 if(enabled.some(id=>!sources103.some(s=>s.id===id)))return Response.json({error:'Bilinmeyen kaynak kodu'},{status:400})
 const admin=getSupabaseAdmin();if(!admin)return Response.json({error:'Sunucu bağlantısı yok'},{status:503})
 const today=dateTR(),results:{source:string;status:string;count:number}[]=[]
 // Sabit URL, yönlendirme yok, dışarıdan URL verilmez. Kaynak başına günde en çok bir deneme.
 for(const source of sources103.filter(s=>enabled.includes(s.id))){
  const {data:claim,error:claimError}=await admin.from('qq103_source_runs').insert({source_id:source.id,observed_on:today,status:'running',count:0}).select('source_id').single()
  if(claimError||!claim){results.push({source:source.id,status:claimError?.code==='23505'?'already_attempted':'claim_failed',count:0});continue}
  let status='failed',count=0
  try{
   const u=new URL(source.url)
   const robots=await getText(u.origin+'/robots.txt',128000,true)
   if(!robotsAllows103(robots,u.pathname))throw Error('robots policy')
   const html=await getText(source.url,2000000)
   const prices=parseSource103(html,source,today)
   const {error}=await admin.from('qq103_source_candidates').insert(prices)
   if(error)throw Error('insert failed')
   status='ok';count=prices.length
  }catch{status='failed'}
  const {error:finish}=await admin.from('qq103_source_runs').update({status,count,finished_at:new Date().toISOString()}).eq('source_id',source.id).eq('observed_on',today)
  results.push({source:source.id,status:finish?'log_failed':status,count})
 }
 return Response.json({date:today,results},{status:results.some(r=>['failed','log_failed','claim_failed'].includes(r.status))?502:200})
}
