"use client"
import {useEffect,useRef,useState} from "react"
import {supabase} from "@/lib/supabase"
import {money} from "@/lib/quickQuote102"
import type {CatalogPart} from "@/lib/quickQuote102"
import {latestPrices103,modelKey103,sources103} from "@/lib/marketSources103"
import type {RawPrice103} from "@/lib/marketSources103"
import {todayTR,isFresh,safeSourceUrl} from "@/lib/marketPrice103"
const btn="inline-flex min-w-0 items-center justify-center rounded-md border border-slate-600 px-3 py-2 text-sm hover:bg-slate-700 disabled:opacity-40"
type Run={source_id:string;observed_on:string;status:string;count:number}
export default function MarketSourceCandidates103({part,onDraft,disabled}:{part:CatalogPart;onDraft:(r:RawPrice103)=>void;disabled:boolean}){
 const [rows,setRows]=useState<RawPrice103[]>([]),[runs,setRuns]=useState<Run[]>([]),[notice,setNotice]=useState(''),[loading,setLoading]=useState(false)
 const counter=useRef(0)
 const service=part.service==='Ekran değişimi'?'screen':part.service==='Batarya değişimi'?'battery':null
 const key=modelKey103(part.model)
 async function load(){
  const n=++counter.current;setLoading(true);setNotice('');setRows([]);setRuns([])
  try{
   const [a,b]=await Promise.all([supabase.from('qq103_source_candidates').select('*').eq('model_key',key).eq('service',service??'unsupported').order('observed_on',{ascending:false}).limit(500),supabase.from('qq103_source_runs').select('source_id,observed_on,status,count').order('observed_on',{ascending:false}).limit(10)])
   if(n!==counter.current)return
   if(a.error||b.error)throw Error('Otomatik kaynak verileri okunamadı. SQL ve yetkiyi kontrol edin.')
   setRows((a.data??[]) as RawPrice103[]);setRuns((b.data??[]) as Run[])
   if((a.data??[]).length>=500)setNotice('Son 500 kaynak gözlemi gösteriliyor.')
  }catch(e){if(n===counter.current)setNotice(e instanceof Error?e.message:'Kaynaklar okunamadı.')}finally{if(n===counter.current)setLoading(false)}
 }
 useEffect(()=>{void load();return()=>{counter.current++}},[part.id])
 const day=todayTR(),latest=latestPrices103(rows)
 return <details className="rounded-md border border-slate-700 p-2 space-y-2">
  <summary className="cursor-pointer text-sm font-medium">Otomatik internet kaynakları · İnceleme</summary>
  <p className="text-xs text-slate-400">İzin verilen sitelerin günlük listelenen fiyatları. Vergi, kalite ve işçilik teyit edilene kadar piyasa istatistiğine katılmaz. Otomatik satış fiyatı değişmez.</p>
  <button type="button" className={btn} onClick={()=>void load()} disabled={loading||disabled}>Kayıtları yenile</button>
  {notice&&<p role="status" className="text-xs text-amber-300 break-words">{notice}</p>}
  {loading&&<p className="text-xs">Yükleniyor…</p>}
  {!service&&<p className="text-xs text-amber-300">Bu sürümde yalnız iPhone ekran ve batarya kaynakları desteklenir.</p>}
  {sources103.map(s=>{const r=runs.find(r=>r.source_id===s.id);return <div className="text-xs break-words" key={s.id}><a href={s.url} target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">{s.name} · {s.id.includes('battery')?'Batarya':s.id.includes('screen')?'Ekran':'Ekran / pil'} ↗</a> · {r?r.observed_on+' '+(r.status==='ok'?r.count+' aday':r.status==='running'?'Başladı / tamamlanmadı':'Alınamadı'):'Henüz tarama yok'}</div>})}
  {!loading&&!latest.length&&<p className="text-xs text-slate-400">Bu ürün için alınmış kaynak fiyatı yok.</p>}
  {latest.map(({current:r,previous:p})=>{let href='';try{href=safeSourceUrl(r.source_url)}catch{}const diff=p?Number(r.price_try)-Number(p.price_try):null
   return <div key={[r.source_id,r.quality_label].join('|')} className="rounded bg-slate-800 p-2 space-y-1 text-xs break-words">
    <div className="flex flex-wrap justify-between gap-1"><strong>{r.source_name}</strong><strong>{money(Number(r.price_try))}</strong></div>
    <p>{r.model} • {r.quality_label} • {r.kind==='authorized'?'Yetkili servis referansı':'Bağımsız servis'}</p>
    <p>Alınma tarihi: {r.observed_on} · {isFresh(r.observed_on,day)?'Kaynak teyidi gerekli':'Eski gözlem'}</p>
    {diff!==null&&<p className={diff>0?'text-amber-300':diff<0?'text-emerald-300':'text-slate-400'}>Önceki gözleme göre {diff>0?'+':''}{money(diff)} ({p?.observed_on})</p>}
    {href&&<a href={href} target="_blank" rel="noopener noreferrer" className="underline text-emerald-300">Sayfayı doğrula ↗</a>}
    <button type="button" disabled={disabled||!isFresh(r.observed_on,day)} onClick={()=>onDraft(r)} className={btn+' w-full'}>Gözlem formuna al (kaydetmez)</button>
   </div>})}
 </details>
}
