"use client"
import {useEffect,useRef,useState} from "react"
import MarketSourceCandidates103 from "@/components/MarketSourceCandidates103"
import {supabase} from "@/lib/supabase"
import {money} from "@/lib/quickQuote102"
import type {CatalogPart} from "@/lib/quickQuote102"
import {isFresh,marketSummary,parseMarketImport,recommendations,safeSourceUrl,strategyLabels,todayTR,validateMarket} from "@/lib/marketPrice103"
import type {MarketInput,MarketRow,MarketScope,Strategy,MarketKind,MarketRegion,MarketSelection} from "@/lib/marketPrice103"
const field="w-full min-w-0 rounded-md border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-slate-100"
const btn="inline-flex min-w-0 items-center justify-center rounded-md border border-slate-600 px-3 py-2 text-sm hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
const kindLabels={repair:"Bağımsız teknik servis",authorized:"Yetkili servis",retail:"Perakende parça"}
const regionLabels={ankara:"Ankara",other:"Diğer şehir",online:"Çevrim içi / ulusal"}
const safeLink=(s:string)=>{try{return safeSourceUrl(s)}catch{return ""}}
export default function MarketPrice103({part,base,step,onApply,onReset,selected,busy:parentBusy}:{part:CatalogPart;base:number|null;step:number;onApply:(s:MarketSelection)=>void;onReset:()=>void;selected:MarketSelection|null;busy:boolean}){
 const [rows,setRows]=useState<MarketRow[]>([])
 const [scope,setScope]=useState<MarketScope>(selected?.scope??"ankara")
 const [manualOpen,setManualOpen]=useState(false)
 const [name,setName]=useState("")
 const [url,setUrl]=useState("")
 const [date,setDate]=useState(todayTR)
 const [price,setPrice]=useState("")
 const [kind,setKind]=useState<MarketKind>("repair")
 const [region,setRegion]=useState<MarketRegion>("ankara")
 const [matched,setMatched]=useState(false)
 const [tax,setTax]=useState(false)
 const [loaded,setLoaded]=useState(false)
 const [truncated,setTruncated]=useState(false)
 const [busy,setBusy]=useState(false)
 const [notice,setNotice]=useState("")
 const [preview,setPreview]=useState<MarketInput[]|null>(null)
 const alive=useRef(true)
 const lock=useRef(false)
 const tick=useRef(0)
 const today=todayTR()
 async function load(){
  const n=++tick.current
  setLoaded(false)
  try{
   const {data,error}=await supabase.from("qq103_market_prices").select("id,product_id,source_name,source_url,observed_on,kind,region,price_try,matched,tax_included,created_at").eq("product_id",part.id).order("observed_on",{ascending:false}).order("created_at",{ascending:false}).order("id",{ascending:false}).range(0,999)
   if(!alive.current||n!==tick.current)return
   if(error)throw error
   setRows((data??[]) as MarketRow[]);setTruncated((data??[]).length>=1000);setLoaded(true)
  }catch(e){if(alive.current&&n===tick.current){setRows([]);setNotice("Piyasa kayıtları yüklenemedi. v103 SQL kurulumunu ve yetkiyi kontrol edin.");setLoaded(false)}}
 }
 useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;tick.current++}},[part.id])
 const raw={product_id:part.id,source_name:name,source_url:url,observed_on:date,kind,region,price_try:price,matched,tax_included:tax}
 let valid:MarketInput|null=null, invalid=""
 try{valid=validateMarket(raw,part.id,today)}catch(e){invalid=e instanceof Error?e.message:"Geçersiz veri."}
 const comparableQuality=part.quality.trim().toLocaleLowerCase("tr-TR")!=="belirtilmemiş"&&!!part.quality.trim()
 const summary=marketSummary(comparableQuality?rows:[],part.id,scope,today)
 const proposed=loaded&&!truncated&&comparableQuality&&base!==null?recommendations(summary,base,step):null
 const disabled=busy||parentBusy
 async function act(fn:()=>Promise<void>){if(lock.current||parentBusy)return;lock.current=true;setBusy(true);setNotice("");try{await fn()}catch(e){if(alive.current)setNotice(e instanceof Error?e.message:typeof e==="object"&&e!==null&&"message" in e?String(e.message):"Piyasa işlemi başarısız.")}finally{lock.current=false;if(alive.current)setBusy(false)}}
 async function insert(input:MarketInput[]){
  const checked=input.map(r=>validateMarket(r,part.id,todayTR()))
  const {error}=await supabase.from("qq103_market_prices").insert(checked)
  if(error)throw error
  if(!alive.current)return
  onReset();setPreview(null);setNotice(checked.length+" piyasa gözlemi kaydedildi. Stok ve kasa etkilenmedi.");await load()
 }
 function save(){void act(async()=>{if(!valid)throw Error(invalid);await insert([valid]);if(alive.current){setPrice("");setMatched(false);setTax(false)}})}
 function prepare(file:File){setPreview(null);void act(async()=>{if(file.size>500000)throw Error("Dosya 500 KB sınırını aşıyor.");if(!file.name.toLowerCase().endsWith(".json"))throw Error("JSON dosyası seçin.");const parsed=parseMarketImport(JSON.parse(await file.text()),part.id);if(alive.current)setPreview(parsed)})}
 function template(){
  const example=[{product_id:part.id,source_name:"",source_url:"",observed_on:today,kind:"repair",region:"ankara",price_try:null,matched:false,tax_included:false}]
  const url=URL.createObjectURL(new Blob([JSON.stringify(example,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="Yesiltas-Piyasa-Gozlem-Sablonu.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 const query=part.brand+" "+part.model+" "+part.service+" "+part.quality+" fiyat"
 const searchUrl="https://www.google.com/search?q="+encodeURIComponent(query+(scope==="ankara"?" Ankara":" Türkiye"))
 return <section className="min-w-0 rounded-lg border border-emerald-800 p-3 space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Piyasa fiyat analizi</h3><a className={btn} href={searchUrl} target="_blank" rel="noopener noreferrer">Piyasada ara ↗</a></div>
  <p className="text-xs text-slate-400 break-words">{part.brand} {part.model} • {part.service} • {part.quality}. Otomatik kaynak adayları yalnız yönetici teyidinden sonra gözleme dönüşür.</p>
  <label className="block text-xs space-y-1">Karşılaştırma bölgesi<select className={field} value={scope} disabled={disabled} onChange={e=>{setScope(e.target.value as MarketScope);onReset()}}><option value="ankara">Ankara</option><option value="all">Tüm kayıtlı bölgeler (Türkiye örneklemi)</option></select></label>
  {!loaded?<div className="flex flex-wrap gap-2 items-center text-sm text-amber-300">Piyasa verisi henüz doğrulanmadı.<button className={btn} disabled={disabled} onClick={()=>void load()}>Yenile</button></div>:<>
   <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
    {([["En düşük",summary.min],["Medyan",summary.median],["Ortalama",summary.average],["En yüksek",summary.max]] as const).map(([label,value])=><div className="min-w-0 rounded bg-slate-800 p-2 break-words" key={label}><div className="text-xs text-slate-400">{label}</div><strong>{value===null?"—":money(value)}</strong></div>)}
   </div>
   <p className="text-xs text-slate-400">{summary.count} karşılaştırılabilir farklı kaynak • son 30 gün • bağımsız servis, aynı işlem/kalite ve vergi dahil. Kayıtlı örneklem; garantili piyasa fiyatı değildir.</p>
   {truncated&&<p className="text-xs text-amber-300">Okuma sınırına ulaşıldı; öneriler kapalı. Son 1.000 gözlem görüntüleniyor.</p>}
   {!comparableQuality&&<p className="text-xs text-amber-300">Katalog kalitesi belirtilmemiş; eşdeğerliği doğrulamak mümkün olmadığından fiyat önerisi verilmiyor.</p>}
   {summary.count<3&&<p className="text-xs text-amber-300">En az üç farklı güncel ve karşılaştırılabilir servis kaynağı gerekli.</p>}
   {base!==null&&summary.median!==null&&base>summary.median&&<p className="text-xs text-amber-300">Mevcut hesaplanan teklif piyasa medyanının üzerinde. Maliyet ve kâr hedefi korunur; otomatik indirim yapılmaz.</p>}
   {proposed&&<div className="space-y-2"><p className="text-xs text-slate-300">Öneriler maliyet motorunun hesapladığı mevcut tutarın altına inmez.</p>{(Object.keys(proposed) as Strategy[]).map(s=><button key={s} className={btn+" w-full flex-wrap gap-2 justify-between text-left"+(selected?.strategy===s?" border-emerald-500":"")} disabled={disabled} onClick={()=>onApply({strategy:s,price:proposed[s],count:summary.count,median:summary.median!,scope,date:today})}><span>{strategyLabels[s]}</span><strong>{money(proposed[s])} · uygula</strong></button>)}</div>}
   {selected&&<div className="text-xs text-emerald-300 flex flex-wrap items-center gap-2">{strategyLabels[selected.strategy]} önerisi taslağa uygulandı.<button className={btn} onClick={onReset}>Hesaplanan fiyata dön</button></div>}
  </>}
  {notice&&<p role="status" className="text-sm break-words">{notice}</p>}
  <MarketSourceCandidates103 part={part} disabled={disabled} onDraft={r=>{setName(r.source_name);setUrl(r.source_url);setDate(r.observed_on);setPrice(String(r.price_try));setKind(r.kind==="authorized"?"authorized":"repair");setRegion("other");setMatched(false);setTax(false);setNotice("Kaynak gözlem formuna alındı; kaydedilmedi. Cihaz, parça kalitesi, işçilik ve vergi durumunu teyit edin.");setManualOpen(true)}}/>
  <details open={manualOpen} onToggle={e=>setManualOpen(e.currentTarget.open)} className="border border-slate-700 rounded-md p-2">
   <summary className="cursor-pointer text-sm">Piyasa fiyatı kaydet</summary>
   <div className="mt-3 grid gap-2 sm:grid-cols-2">
    <label className="text-xs min-w-0">Servis / kaynak adı<input className={field} value={name} onChange={e=>setName(e.target.value)} maxLength={120}/></label>
    <label className="text-xs min-w-0">HTTPS bağlantısı (varsa)<input className={field} value={url} onChange={e=>setUrl(e.target.value)} maxLength={500}/></label>
    <label className="text-xs min-w-0">Gözlem tarihi<input className={field} type="date" value={date} max={today} onChange={e=>setDate(e.target.value)}/></label>
    <label className="text-xs min-w-0">Fiyat (TL)<input className={field} inputMode="decimal" value={price} onChange={e=>setPrice(e.target.value)} maxLength={20}/></label>
    <label className="text-xs min-w-0">Kaynak türü<select className={field} value={kind} onChange={e=>setKind(e.target.value as MarketKind)}>{Object.entries(kindLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label className="text-xs min-w-0">Bölge<select className={field} value={region} onChange={e=>setRegion(e.target.value as MarketRegion)}>{Object.entries(regionLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label className="flex gap-2 items-start text-xs sm:col-span-2"><input type="checkbox" checked={matched} onChange={e=>setMatched(e.target.checked)}/>Aynı cihaz, işlem ve parça kalitesi teyit edildi; servis fiyatına işçilik dahil.</label>
    <label className="flex gap-2 items-start text-xs sm:col-span-2"><input type="checkbox" checked={tax} onChange={e=>setTax(e.target.checked)}/>Fiyat vergi dahil.</label>
    {!valid&&<p className="text-xs text-amber-300 sm:col-span-2">{invalid}</p>}
    <button className={btn} disabled={disabled||!loaded||!valid} onClick={save}>Gözlemi kaydet</button>
   </div>
  </details>
  <details className="border border-slate-700 rounded-md p-2"><summary className="cursor-pointer text-sm">Piyasa fiyatı JSON aktarımı</summary><div className="mt-2 space-y-2">
   <button className={btn} onClick={template}>Boş JSON şablonunu indir</button>
   <input className={field} type="file" accept=".json" disabled={disabled||!loaded} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)prepare(f)}}/>
   {preview&&<div className="space-y-2"><p className="text-sm">{preview.length} gözlem hazır. Henüz kayıt yapılmadı.</p><div className="max-h-48 overflow-y-auto">{preview.map((r,i)=><p key={i} className="text-xs break-words">{r.source_name} • {r.observed_on} • {kindLabels[r.kind]} • {regionLabels[r.region]} • {money(r.price_try)} • {r.matched?"eşleşti":"teyitsiz"} • {r.tax_included?"vergi dahil":"vergi belirsiz/hariç"}</p>)}</div><div className="flex gap-2 flex-wrap"><button className={btn} disabled={disabled} onClick={()=>void act(()=>insert(preview))}>Aktarımı onayla</button><button className={btn} disabled={disabled} onClick={()=>setPreview(null)}>Vazgeç</button></div></div>}
  </div></details>
  <details className="border border-slate-700 rounded-md p-2"><summary className="cursor-pointer text-sm">Fiyat geçmişi ({rows.length})</summary><div className="mt-2 max-h-80 overflow-y-auto space-y-2">
   {rows.length===0&&<p className="text-xs text-slate-400">Henüz gözlem yok.</p>}
   {rows.map(r=><div key={r.id} className="rounded bg-slate-800 p-2 text-xs break-words"><div className="flex flex-wrap justify-between gap-2"><strong>{r.source_name}</strong><strong>{money(Number(r.price_try))}</strong></div><p>{r.observed_on} • {kindLabels[r.kind]} • {regionLabels[r.region]}</p><p>{isFresh(r.observed_on,today)?"Güncel":"Eski"} • {r.matched?"Eşleşme teyitli":"Eşleşme teyitsiz"} • {r.tax_included?"Vergi dahil":"Vergi hariç/belirsiz"}</p>{safeLink(r.source_url)&&<a className="text-emerald-300 underline" href={safeLink(r.source_url)} target="_blank" rel="noopener noreferrer">Kaynağı aç ↗</a>}</div>)}
  </div></details>
 </section>
}
