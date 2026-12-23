"use client"
import { useState,useEffect,useMemo,useRef } from "react"
import type { ReactNode } from "react"
import Link from "next/link"
import MarketPrice103 from "@/components/MarketPrice103"
import {applyMarketSelection,strategyLabels} from "@/lib/marketPrice103"
import type {MarketSelection,Strategy} from "@/lib/marketPrice103"
import { Calculator, Plus, Trash2, Copy, Printer, Save, Search, Settings, History, Eye, RefreshCw } from "lucide-react"
import { supabase,fetchAllRows } from "@/lib/supabase"
import { useExchangeRates } from "@/hooks/useExchangeRates"
import { calculateLine,customerMessage,decimal,fold,money,sumLines } from "@/lib/quickQuote102"
import { settingsFields,ruleFields,validatePricingFields } from "@/lib/quickQuoteSettings102"
import { catalogTemplate,parseCatalog,parseOffers } from "@/lib/quickQuoteImport102"
import type { CatalogPart,PricingRule,PricingSettings,SupplierQuote,QuoteLine } from "@/lib/quickQuote102"

type SavedQuote={id:string;created_at:string;customer:string;device:string;rate:number;rate_source:string;lines:QuoteLine[];total:number;status:'pending'|'accepted'|'rejected'}
const panel="min-w-0 rounded-xl border border-slate-700 bg-slate-900 p-3 sm:p-5 space-y-3"
const field="w-full min-w-0 rounded-md border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-slate-100"
const btn="inline-flex min-w-0 items-center justify-center gap-2 rounded-md border border-slate-600 px-3 py-2 text-sm font-medium hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
const primary=btn+" bg-emerald-700 border-emerald-600 text-white hover:bg-emerald-600"
const statusLabel={pending:"Bekliyor",accepted:"Kabul edildi",rejected:"Reddedildi"}
function errorMessage(e:unknown){return e instanceof Error?e.message:typeof e==="object"&&e!==null&&"message" in e?String(e.message):"İşlem başarısız."}
function Field({label,children}:{label:string;children:ReactNode}){return <label className="block min-w-0 space-y-1"><span className="text-xs text-slate-300">{label}</span>{children}</label>}
function Input({value,onChange,placeholder="",maxLength=150}:{value:string;onChange:(v:string)=>void;placeholder?:string;maxLength?:number}){return <input className={field} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} maxLength={maxLength}/>}
function PricingInput({label,value,onChange,error,disabled}:{label:string;value:string;onChange:(v:string)=>void;error:string;disabled:boolean}){
 return <Field label={label}><input type="text" inputMode="decimal" className={field+(error?" border-red-500":"")} value={value} disabled={disabled} onChange={e=>onChange(e.target.value)} aria-invalid={!!error} maxLength={32}/>{error&&<span className="block text-xs text-red-300 break-words" role="alert">{error}</span>}</Field>
}
function printMessage(message:string){
 const w=window.open("","_blank","width=700,height=850")
 if(!w)throw Error("Yazdırma penceresi engellendi.")
 w.opener=null
 w.document.title="Yeşiltaş Teknoloji – Fiyat Teklifi"
 const style=w.document.createElement("style");style.textContent="body{font:16px Arial,sans-serif;color:#172522;padding:30px}img{max-width:160px;max-height:80px;object-fit:contain}pre{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.7;font:inherit;border-top:3px solid #16834f;padding-top:20px}";w.document.head.appendChild(style)
 const image=w.document.createElement("img");image.alt="Yeşiltaş Teknoloji";w.document.body.appendChild(image)
 const pre=w.document.createElement("pre");pre.textContent=message;w.document.body.appendChild(pre)
 image.onload=()=>{w.focus();w.print()};image.onerror=()=>{image.remove();w.focus();w.print()};image.src=location.origin+"/header-logo.png"
}
export default function QuickQuotesPage(){
 const {rates,isFallback,fetchRates}=useExchangeRates()
 const [access,setAccess]=useState<'loading'|'denied'|'ok'>('loading')
 const [catalog,setCatalog]=useState<CatalogPart[]>([])
 const [rules,setRules]=useState<PricingRule[]>([])
 const [settings,setSettings]=useState<PricingSettings|null>(null)
 const [offers,setOffers]=useState<SupplierQuote[]>([])
 const [history,setHistory]=useState<SavedQuote[]>([])
 const [tab,setTab]=useState<'quote'|'settings'|'history'>('quote')
 const [search,setSearch]=useState("")
 const [device,setDevice]=useState("")
 const [service,setService]=useState("")
 const [partId,setPartId]=useState("")
 const [supplier,setSupplier]=useState("")
 const [manual,setManual]=useState("")
 const [manualRate,setManualRate]=useState("")
 const [lines,setLines]=useState<QuoteLine[]>([])
 const [marketChoice,setMarketChoice]=useState<{baseKey:string; selection:MarketSelection}|null>(null)
 const [frozenRate,setFrozenRate]=useState<{value:number;source:string}|null>(null)
 const [customer,setCustomer]=useState("")
 const [notice,setNotice]=useState("")
 const [busy,setBusy]=useState(false)
 const [customerView,setCustomerView]=useState(false)
 const [supplierName,setSupplierName]=useState("")
 const [supplierUSD,setSupplierUSD]=useState("")
 const [supplierDate,setSupplierDate]=useState(()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'}))
 const [availability,setAvailability]=useState<SupplierQuote['availability']>('unknown')
 const [ruleService,setRuleService]=useState("")
 const [ruleInputs,setRuleInputs]=useState<string[]>([])
 const [settingInputs,setSettingInputs]=useState<string[]>([])
 const [importKind,setImportKind]=useState<"catalog"|"offers">("offers")
 const [importPreview,setImportPreview]=useState<{kind:"catalog";rows:CatalogPart[]} | {kind:"offers";rows:SupplierQuote[]} | null>(null)
 const [selectedHistory,setSelectedHistory]=useState<SavedQuote|null>(null)
 const request=useRef<{id:string;payload:string}|null>(null)
 const lock=useRef(false)
 const alive=useRef(true)
 const generation=useRef(0)
 const sessionOwner=useRef<string|null>(null)
 async function readData(){
  const tick=++generation.current
  const {data:allowed,error}=await supabase.rpc("v101_active_manager")
  if(!alive.current||tick!==generation.current)return
  if(error||allowed!==true){setAccess('denied');setMarketChoice(null);setCatalog([]);setOffers([]);setHistory([]);setLines([]);setCustomer("");setDevice("");setFrozenRate(null);setSelectedHistory(null);setImportPreview(null);setSettings(null);setRules([]);request.current=null;return}
  try{
   const [c,r,s,o,h]=await Promise.all([
    fetchAllRows("qq102_catalog","id",true),
    fetchAllRows("qq102_rates","service",true,undefined,"service"),
    supabase.from("qq102_settings").select("*").eq("id",1).single(),
    fetchAllRows("qq102_supplier_quotes","product_id",true,undefined,"supplier"),
    supabase.from("qq102_quotes").select("*").order("created_at",{ascending:false}).order("id").limit(200)
   ])
   if(s.error||h.error)throw s.error||h.error
   if(!alive.current||tick!==generation.current)return
   setCatalog(c as CatalogPart[]);setRules(r as PricingRule[]);setSettings(s.data as PricingSettings);setOffers(o as SupplierQuote[]);setHistory((h.data||[]) as SavedQuote[])
   setSettingInputs([s.data.markup_usd,s.data.extra_pct,s.data.fixed_try,s.data.sale_extra_pct,s.data.round_try].map(String));setAccess('ok')
  }catch(e){if(alive.current&&tick===generation.current){setAccess('denied');setNotice("Modül yüklenemedi: "+errorMessage(e))}}
 }
 useEffect(()=>{alive.current=true;void readData();const {data}=supabase.auth.onAuthStateChange((event,session)=>{const id=session?.user.id??null;if(event==="INITIAL_SESSION"){sessionOwner.current=id;return}if(event==="SIGNED_OUT"||sessionOwner.current!==id||event==="USER_UPDATED"){sessionOwner.current=id;generation.current++;setMarketChoice(null);setLines([]);setFrozenRate(null);setCustomer("");setDevice("");setSelectedHistory(null);setImportPreview(null);request.current=null;setAccess('loading');setTimeout(()=>{if(alive.current)void readData()},0)}});return()=>{alive.current=false;generation.current++;data.subscription.unsubscribe()}},[])
 const models=useMemo(()=>Array.from(new Set(catalog.filter(p=>fold(p.brand+" "+p.model).includes(fold(search))).map(p=>p.brand+" "+p.model))).sort((a,b)=>a.localeCompare(b,'tr')).slice(0,100),[catalog,search])
 const parts=useMemo(()=>catalog.filter(p=>p.brand+" "+p.model===device&&(!service||p.service===service)),[catalog,device,service])
 const part=parts.find(p=>p.id===partId)
 const partOffers=offers.filter(o=>o.product_id===partId).sort((a,b)=>a.usd-b.usd)
 const picked=partOffers.find(o=>o.supplier===supplier)
 const rateInfo=useMemo(()=>{try{
  if(frozenRate)return frozenRate
  if(manualRate.trim())return {value:decimal(manualRate,.0001,100000,4),source:"Manuel kur"}
  if(!isFallback&&rates.USD>0)return {value:rates.USD,source:"ERP kuru – "+rates.lastUpdated}
 }catch{}return null},[frozenRate,manualRate,isFallback,rates.USD,rates.lastUpdated])
 const calculated=useMemo(()=>{if(!part||!settings||!rateInfo)return {line:null,error:"Parça ve geçerli kur seçin."}
 try{const rule=rules.find(r=>r.service===part.service);if(!rule)throw Error("İşçilik kuralı yok.")
 const override=manual.trim()?decimal(manual,.0001,100000,4):undefined
 return {line:calculateLine(part,rule,settings,rateInfo.value,override===undefined?picked:undefined,override),error:""}
 }catch(e){return {line:null,error:errorMessage(e)}}
 },[part,settings,rules,rateInfo,manual,picked])
 const baseKey=calculated.line?JSON.stringify(calculated.line):""
 useEffect(()=>{setMarketChoice(null)},[baseKey])
 const activeMarket=baseKey&&marketChoice?.baseKey===baseKey?marketChoice.selection:null
 const quoteLine=calculated.line && activeMarket ? applyMarketSelection(calculated.line,activeMarket):calculated.line
 const settingValidation=validatePricingFields(settingInputs,settingsFields)
 const ruleValidation=validatePricingFields(ruleInputs,ruleFields)
 const selectedRule=rules.find(r=>r.service===ruleService)
 const total=sumLines(lines)
 const msg=customerMessage(device,lines,customer)
 function resetPart(){setMarketChoice(null);setPartId("");setSupplier("");setManual("")}
 function clearDraft(){setMarketChoice(null);setLines([]);setFrozenRate(null);setCustomer("");request.current=null}
 async function action(fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setNotice("");try{await fn()}catch(e){setNotice(errorMessage(e))}finally{lock.current=false;setBusy(false)}}
 function addLine(){if(!quoteLine||!rateInfo||lines.length>=30)return;if(lines.some(l=>l.service===quoteLine?.service)){setNotice("Aynı işlem zaten teklifte var; önce mevcut satırı kaldırın.");return}if(total+quoteLine.total>999999999){setNotice("Teklif tutarı sınırı aşıldı.");return}setFrozenRate(rateInfo);setLines([...lines,quoteLine]);setNotice("");resetPart()}
 async function saveQuote(){if(!lines.length||!frozenRate||!device)return;await action(async()=>{
  const payload={customer:customer.trim(),device,rate:frozenRate.value,rate_source:frozenRate.source,lines,total}
  const serialized=JSON.stringify(payload)
  if(!request.current||request.current.payload!==serialized)request.current={id:crypto.randomUUID(),payload:serialized}
  const id=request.current.id
  const {error}=await supabase.from("qq102_quotes").insert({id,...payload})
  if(error){
   const {data:found,error:readError}=await supabase.from("qq102_quotes").select("id,customer,device,rate,rate_source,lines,total").eq("id",id).maybeSingle()
   if(readError||!found||found.device!==payload.device||found.customer!==payload.customer||Number(found.total)!==payload.total||Number(found.rate)!==payload.rate||found.rate_source!==payload.rate_source||JSON.stringify(found.lines.map((l:QuoteLine)=>Object.keys(l).sort().map(k=>l[k as keyof QuoteLine])))!==JSON.stringify(payload.lines.map(l=>Object.keys(l).sort().map(k=>l[k as keyof QuoteLine]))))throw error
  }
  setNotice("Teklif kaydedildi.");await readData()
 })}
 async function saveOffer(){if(!part)return;await action(async()=>{
  const name=supplierName.trim();if(!name||!/^\d{4}-\d{2}-\d{2}$/.test(supplierDate))throw Error("Tedarikçi adı ve tarih gerekli.")
  const row={product_id:part.id,supplier:name,usd:decimal(supplierUSD,.0001,100000,4),quoted_on:supplierDate,availability}
  const {error}=await supabase.from("qq102_supplier_quotes").upsert(row,{onConflict:"product_id,supplier"});if(error)throw error
  await readData();setSupplier(name);setNotice("Tedarikçi fiyatı kaydedildi.")
 })}
 async function saveRule(){await action(async()=>{
  const validated=validatePricingFields(ruleInputs,ruleFields)
  if(access!=="ok"||!selectedRule||!validated.ok)throw Error("Geçersiz işlem ayarı; alanları kontrol edin.")
  const [labor,profit_pct,warranty_pct]=validated.values
  const {error}=await supabase.from("qq102_rates").update({labor,profit_pct,warranty_pct}).eq("service",ruleService);if(error)throw error
  await readData();setNotice("İşçilik ve kâr kuralı güncellendi.")
 })}
 async function saveSettings(){await action(async()=>{
  const validated=validatePricingFields(settingInputs,settingsFields)
  if(access!=="ok"||!settings||!validated.ok)throw Error("Geçersiz fiyat ayarı; alanları kontrol edin.")
  const [markup_usd,extra_pct,fixed_try,sale_extra_pct,round_try]=validated.values
  const {error}=await supabase.from("qq102_settings").update({markup_usd,extra_pct,fixed_try,sale_extra_pct,round_try}).eq("id",1);if(error)throw error
  await readData();setNotice("Fiyat ayarları güncellendi.")
 })}
 async function prepareImport(file:File){
  setImportPreview(null)
  await action(async()=>{
   if(file.size>3_000_000)throw Error("Dosya 3 MB sınırını aşıyor.")
   let raw:unknown
   if(file.name.toLowerCase().endsWith(".xlsx")){
    if(importKind!=="offers")throw Error("Ana katalog için JSON kullanın.")
    const XLSX=await import("xlsx");const book=XLSX.read(await file.arrayBuffer(),{type:"array"})
    if(!book.SheetNames.length)throw Error("Excel sayfası yok.")
    raw=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{defval:null,raw:false})
   }else if(file.name.toLowerCase().endsWith(".json"))raw=JSON.parse(await file.text())
   else throw Error("JSON veya tedarikçi için XLSX seçin.")
   if(importKind==="catalog")setImportPreview({kind:"catalog",rows:parseCatalog(raw,rules.map(r=>r.service))})
   else setImportPreview({kind:"offers",rows:parseOffers(raw,new Set(catalog.map(p=>p.id)))})
  })
 }
 async function commitImport(){const preview=importPreview;if(!preview)return;await action(async()=>{
  const result=preview.kind==="catalog"?await supabase.from("qq102_catalog").upsert(preview.rows,{onConflict:"id"}):await supabase.from("qq102_supplier_quotes").upsert(preview.rows,{onConflict:"product_id,supplier"})
  if(result.error)throw result.error
  setImportPreview(null);await readData();setNotice(preview.rows.length+" fiyat kaydı aktarıldı. İşletme stok ve kasa kayıtları etkilenmedi.")
 })}
 function downloadCatalogTemplate(){
  try {
   const example=catalog.find(p=>rules.some(r=>r.service===p.service))
   if(!example)throw Error("Şablon için geçerli katalog satırı bulunamadı.")
   const blob=new Blob([JSON.stringify(catalogTemplate(example),null,2)+"\n"],{type:"application/json;charset=utf-8"})
   const url=URL.createObjectURL(blob)
   const a=document.createElement("a");a.href=url;a.download="Yesiltas-Katalog-Sablonu.json"
   document.body.appendChild(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(url),1000)
  }catch(e){setNotice(errorMessage(e))}
 }
 async function downloadTemplate(){await action(async()=>{
  const XLSX=await import("xlsx");const book=XLSX.utils.book_new()
  const sheet=XLSX.utils.json_to_sheet([{product_id:"YTQ-1AFC50A91186",supplier:"ÖRNEK – değiştirin",usd:4.5,quoted_on:"2026-12-21",availability:"unknown"}])
  XLSX.utils.book_append_sheet(book,sheet,"Tedarikçi fiyatları");XLSX.writeFile(book,"Yesiltas-Tedarikci-Fiyat-Sablonu.xlsx")
 })}
 async function setStatus(q:SavedQuote,status:SavedQuote['status']){await action(async()=>{
  const {data,error}=await supabase.from("qq102_quotes").update({status}).eq("id",q.id).eq("status",q.status).select("*").single();if(error)throw error
  setSelectedHistory(data as SavedQuote);await readData();setNotice("Teklif durumu güncellendi. Stok ve kasa değişmedi.")
 })}
 async function copy(message:string){try{await navigator.clipboard.writeText(message);setNotice("Teklif kopyalandı.")}catch{setNotice("Kopyalama yapılamadı; metni seçip kopyalayın.")}}
 function output(message:string){try{printMessage(message)}catch(e){setNotice(errorMessage(e))}}
 if(access!=="ok")return <section className={panel}><h1 className="text-xl font-bold text-white">Hızlı Fiyat Teklifi</h1><p>{access==="loading"?"Yetki ve katalog doğrulanıyor…":notice||"Yalnızca aktif yönetici erişebilir."}</p><Link href="/dashboard" className={btn}>Ana sayfaya dön</Link><button className={btn} onClick={()=>{setAccess('loading');void readData()}}>Yeniden kontrol et</button></section>
 return <div className="min-w-0 space-y-4 text-slate-100">
  <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="flex items-center gap-2 text-2xl font-bold"><Calculator className="text-emerald-400"/>Hızlı Fiyat Teklifi</h1><span className="text-xs text-slate-400">{catalog.length} katalog kaydı</span></header>
  <nav className="flex flex-wrap gap-2">{([["quote","Yeni teklif"],["history","Teklif geçmişi"],["settings","Fiyat ayarları"]] as const).map(([key,label])=><button key={key} disabled={busy} className={tab===key?primary:btn} onClick={()=>{setTab(key);setNotice("")}}>{label}</button>)}</nav>
  {notice&&<div role="status" className="break-words rounded-md border border-slate-600 bg-slate-800 p-3 text-sm">{notice}</div>}
  {tab==="quote"&&<>
   <div className="grid min-w-0 gap-4 xl:grid-cols-2">
    <section className={panel}>
     <h2 className="font-semibold">Cihaz ve işlem</h2>
     <Field label="Marka / model ara"><div className="flex gap-2"><Search className="h-5 w-5 shrink-0 self-center text-slate-400"/><Input value={search} onChange={setSearch} placeholder="Örn. iPhone 14 Pro"/></div></Field>
     <Field label="Cihaz modeli"><select className={field} value={device} disabled={lines.length>0||busy} onChange={e=>{setDevice(e.target.value);setService("");resetPart()}}><option value="">Model seçin</option>{device&&!models.includes(device)&&<option>{device}</option>}{models.map(m=><option key={m}>{m}</option>)}</select></Field>
     <Field label="İşlem"><select className={field} value={service} onChange={e=>{setService(e.target.value);resetPart()}}><option value="">Tüm işlemler</option>{Array.from(new Set(catalog.filter(p=>p.brand+" "+p.model===device).map(p=>p.service))).sort().map(s=><option key={s}>{s}</option>)}</select></Field>
     <Field label="Parça / kalite"><select className={field} value={partId} onChange={e=>{resetPart();setPartId(e.target.value)}}><option value="">Parça seçin</option>{parts.map(p=><option key={p.id} value={p.id}>{p.quality} – {p.product}</option>)}</select></Field>
     {!customerView&&<><Field label="Manuel USD/TRY (boşsa ERP kuru)"><input className={field} inputMode="decimal" value={manualRate} disabled={lines.length>0} onChange={e=>setManualRate(e.target.value)} placeholder="Örn. 51,31"/></Field>
     <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300"><span>{rateInfo?rateInfo.value+" TL • "+rateInfo.source:"Geçerli kur yok. Manuel kur girin."}</span><button className={btn} onClick={()=>void fetchRates()}><RefreshCw size={14}/>Kur yenile</button></div>
     {!!lines.length&&<p className="text-xs text-amber-300">Kur ilk satırda sabitlendi. Yeni kur için taslağı temizleyin.</p>}</>}
     {part&&<div className="space-y-2">
      {!customerView&&<><p className="text-xs text-slate-400 break-words">{part.id} • {part.source_date} • Referans: {part.reference_max_usd===null?"fiyat yok":part.reference_max_usd+" USD"} (kesin tedarikçi fiyatı değil)</p>
      <Field label="Tedarikçi fiyatı"><select className={field} value={supplier} onChange={e=>{setSupplier(e.target.value);setManual("")}}><option value="">PDF referansı + fark</option>{partOffers.map(o=><option key={o.supplier} value={o.supplier} disabled={o.availability==="unavailable"}>{o.supplier} — {o.usd} USD — {o.quoted_on} ({o.availability==="available"?"stok bildirildi":o.availability==="unavailable"?"yok":"teyit gerekli"})</option>)}</select></Field>
      {partOffers.length>0&&<div className="space-y-1"><p className="text-xs text-slate-400">Tedarikçi karşılaştırması (USD, düşükten yükseğe)</p>{partOffers.map(o=><button key={o.supplier} className={btn+" w-full justify-between break-words text-left"} disabled={o.availability==="unavailable"} onClick={()=>{setSupplier(o.supplier);setManual("")}}><span className="min-w-0 break-words">{o.supplier} • {o.quoted_on}<span className="block text-xs text-slate-400">{o.availability==="available"?"Stok bildirildi":o.availability==="unavailable"?"Stok yok":"Stok teyidi gerekli"}</span></span><strong className="shrink-0">{o.usd} USD</strong></button>)}</div>}
      <Field label="Kesin manuel USD alış fiyatı (isteğe bağlı)"><Input value={manual} onChange={v=>{setManual(v);if(v)setSupplier("")}} placeholder="Örn. 25,50"/></Field>
      <details className="rounded-md border border-slate-700 p-3"><summary className="cursor-pointer text-sm">Tedarikçi fiyatlarını ekle / güncelle</summary><div className="mt-3 space-y-2">
       <Field label="Tedarikçi"><Input value={supplierName} onChange={setSupplierName} maxLength={120}/></Field><Field label="Nihai USD alış fiyatı"><Input value={supplierUSD} onChange={setSupplierUSD}/></Field><Field label="Teklif tarihi"><input type="date" className={field} value={supplierDate} onChange={e=>setSupplierDate(e.target.value)}/></Field>
       <Field label="Stok durumu"><select className={field} value={availability} onChange={e=>setAvailability(e.target.value as SupplierQuote['availability'])}><option value="unknown">Teyit gerekli</option><option value="available">Tedarikçi stok bildirdi</option><option value="unavailable">Stok yok</option></select></Field>
       <button className={btn} disabled={busy} onClick={()=>void saveOffer()}>Tedarikçi fiyatını kaydet</button>
      </div></details></>}
      {!customerView&&<MarketPrice103 key={part.id} part={part} base={calculated.line?.total??null} step={settings?.round_try??50} selected={activeMarket} busy={busy} onReset={()=>setMarketChoice(null)} onApply={selection=>{if(calculated.line&&selection.price>=calculated.line.total)setMarketChoice({baseKey,selection})}}/>}
      {quoteLine?<div className="rounded-md bg-slate-800 p-3"><div className="text-sm text-slate-300">Tahmini teklif</div><strong className="text-xl text-emerald-400">{money(quoteLine.total)}</strong>{!customerView&&<div className="mt-2 grid grid-cols-2 gap-2 text-xs"><span>Alış {money(quoteLine.cost)}</span><span>İşçilik {money(quoteLine.labor)}</span><span>Kâr ekleme {money(quoteLine.profit)}</span><span>Garanti payı {money(quoteLine.warranty)}</span><span>Satış eki {money(quoteLine.saleExtra)}</span><span>Yuvarlama {money(quoteLine.rounding)}</span>{quoteLine.marketAdjustment!==undefined&&<span>Piyasa fiyat farkı {money(quoteLine.marketAdjustment)}</span>}</div>}</div>:<p className="text-sm text-amber-300">{calculated.error}</p>}
      <button disabled={!quoteLine||busy} className={primary+" w-full"} onClick={addLine}><Plus size={16}/>Teklife ekle</button>
     </div>}
    </section>
    <section className={panel}>
     <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Teklif sepeti</h2><button className={btn} onClick={()=>setCustomerView(v=>!v)}><Eye size={16}/>{customerView?"Maliyeti göster":"Müşteri görünümü"}</button></div>
     <Field label="Müşteri adı (isteğe bağlı)"><Input value={customer} onChange={setCustomer}/></Field>
     {!lines.length&&<p className="text-sm text-slate-400">Teklife henüz işlem eklenmedi.</p>}
     {lines.map((l,i)=><div key={l.product_id} className="rounded-lg border border-slate-700 p-3 space-y-1"><div className="flex gap-2 justify-between"><div className="min-w-0 break-words"><strong>{l.service}</strong><p className="text-xs text-slate-400">{l.quality}</p></div><button className={btn} aria-label="Satırı kaldır" onClick={()=>{const next=lines.filter((_,idx)=>idx!==i);setLines(next);if(!next.length)setFrozenRate(null)}}><Trash2 size={15}/></button></div><p className="text-emerald-400 font-semibold">{money(l.total)}</p>{!customerView&&<p className="break-words text-xs text-slate-400">{l.supplier} • {l.quoted_on} • alış {money(l.cost)} • işçilik {money(l.labor)}</p>}</div>)}
     <div className="rounded-lg border border-emerald-700 p-3"><p className="text-sm text-slate-300">Toplam tahmini fiyat</p><strong className="text-2xl text-emerald-400">{money(total)}</strong></div>
     <p className="text-xs text-amber-300">Stok ve vergi durumu teyit edilmelidir. Bu işlem stok, kasa, satış veya borç kaydı oluşturmaz.</p>
     <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <button className={primary} disabled={!lines.length||busy} onClick={()=>void saveQuote()}><Save size={16}/>Teklifi kaydet</button>
      <button className={btn} disabled={!lines.length} onClick={()=>void copy(msg)}><Copy size={16}/>Mesajı kopyala</button>
      <a className={btn+(lines.length?"":" pointer-events-none opacity-40")} href={lines.length?"https://wa.me/?text="+encodeURIComponent(msg):undefined} target="_blank" rel="noopener noreferrer">WhatsApp'ta aç</a>
      <button className={btn} disabled={!lines.length} onClick={()=>output(msg)}><Printer size={16}/>Yazdır / PDF</button>
      <button className={btn} disabled={busy||!lines.length} onClick={clearDraft}>Taslağı temizle</button>
     </div>
    </section>
   </div>
  </>}
  {tab==="settings"&&<div className="grid gap-4 lg:grid-cols-2">
   <section className={panel}><h2 className="font-semibold flex gap-2"><Settings size={18}/>Genel fiyatlandırma</h2>{settingsFields.map((f,i)=><PricingInput key={f.label} label={f.label} value={settingInputs[i]||""} disabled={busy} error={settingValidation.errors[i]||""} onChange={v=>setSettingInputs(a=>settingsFields.map((_,j)=>j===i?v:(a[j]||"")))}/>)}<button className={primary} disabled={busy||!settings||!settingValidation.ok} onClick={()=>void saveSettings()}>Ayarları kaydet</button><p className="text-xs text-slate-400">Kesin tedarikçi fiyatında PDF farkı uygulanmaz. Vergi oranı otomatik varsayılmaz. Ayar değişikliği mevcut teklif satırlarını veya kayıtlı geçmişi değiştirmez.</p></section>
   <section className={panel}><h2 className="font-semibold">İşleme göre işçilik ve kâr</h2><Field label="İşlem"><select className={field} value={ruleService} disabled={busy} onChange={e=>{setRuleService(e.target.value);const r=rules.find(x=>x.service===e.target.value);setRuleInputs(r?[r.labor,r.profit_pct,r.warranty_pct].map(String):[])}}><option value="">İşlem seçin</option>{rules.map(r=><option key={r.service}>{r.service}</option>)}</select></Field>{selectedRule&&ruleFields.map((f,i)=><PricingInput key={f.label} label={f.label} value={ruleInputs[i]||""} disabled={busy} error={ruleValidation.errors[i]||""} onChange={v=>setRuleInputs(a=>ruleFields.map((_,j)=>j===i?v:(a[j]||"")))}/>)}<button className={primary} disabled={!selectedRule||busy||!ruleValidation.ok} onClick={()=>void saveRule()}>İşlem ayarını kaydet</button></section>
   <section className={panel+" lg:col-span-2"}>
    <h2 className="font-semibold">Katalog ve tedarikçi fiyat aktarımı</h2>
    <Field label="Aktarılacak veri"><select className={field} disabled={busy} value={importKind} onChange={e=>{setImportPreview(null);setImportKind(e.target.value as "catalog"|"offers")}}><option value="offers">Tedarikçi fiyatları (Excel / JSON)</option><option value="catalog">Ana katalog (JSON)</option></select></Field>
    <p className="text-xs text-slate-400">Aynı kodlu katalog kaydı veya aynı ürün/tedarikçi ikilisi güncellenir. Eksik satırlar silinmez. İşletme stok ve finans tablolarına kayıt yapılmaz.</p>
    <div className="flex flex-wrap gap-2">
     <button className={btn} disabled={busy} onClick={()=>void downloadTemplate()}>Tedarikçi Excel şablonunu indir</button>
     <button className={btn} disabled={busy||!catalog.length} onClick={downloadCatalogTemplate}>Ana katalog JSON şablonunu indir</button>
    </div>
    <p className="text-xs text-slate-400">JSON şablonu mevcut katalogdan bir örnek satır içerir. Kaynak tarihini ve ilgili alanları düzenleyin. Aynı kodun onaylı aktarımı mevcut fiyatı günceller; yalnız indirme veya önizleme kayıt değiştirmez.</p>
    <input className={field} type="file" accept={importKind==="offers"?".xlsx,.json":".json"} disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void prepareImport(file)}}/>
    {importPreview&&<div className="rounded-md border border-amber-600 p-3 space-y-2"><p>{importPreview.rows.length} geçerli kayıt. Henüz aktarılmadı.</p><ul className="text-xs break-words">{importPreview.rows.slice(0,3).map((row,i)=><li key={i}>{"product_id" in row?row.product_id+" • "+row.supplier+" • "+row.usd+" USD":row.id+" • "+row.product}</li>)}</ul><div className="flex flex-wrap gap-2"><button className={primary} disabled={busy} onClick={()=>void commitImport()}>Aktarımı onayla</button><button className={btn} disabled={busy} onClick={()=>setImportPreview(null)}>Vazgeç</button></div></div>}
   </section>
  </div>}
  {tab==="history"&&<section className={panel}><h2 className="flex gap-2 font-semibold"><History size={18}/>Teklif geçmişi (son 200 kayıt)</h2>{!history.length&&<p className="text-sm text-slate-400">Henüz kayıt yok.</p>}
   {history.map(q=><button key={q.id} className="block w-full rounded-lg border border-slate-700 p-3 text-left hover:bg-slate-800" onClick={()=>setSelectedHistory(q)}><div className="flex flex-wrap gap-2 justify-between"><strong>{q.device}</strong><span className="text-emerald-400">{money(q.total)}</span></div><p className="break-words text-xs text-slate-400">{q.customer||"İsimsiz müşteri"} • {new Date(q.created_at).toLocaleString("tr-TR")} • {statusLabel[q.status]}</p></button>)}
   {selectedHistory&&<div className="rounded-lg border border-emerald-700 p-3 space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><strong>Kaydedilmiş teklif</strong><div className="flex flex-wrap gap-2"><button className={btn} onClick={()=>setCustomerView(v=>!v)}><Eye size={16}/>{customerView?"Maliyeti göster":"Müşteri görünümü"}</button><button className={btn} onClick={()=>setSelectedHistory(null)}>Kapat</button></div></div><pre className="whitespace-pre-wrap break-words text-sm [overflow-wrap:anywhere]">{customerMessage(selectedHistory.device,selectedHistory.lines,selectedHistory.customer)}</pre>{!customerView&&<div className="space-y-2">
    <p className="text-xs text-slate-400 break-words">Kur: {selectedHistory.rate} • {selectedHistory.rate_source}</p>
    <h3 className="text-sm font-semibold">Teklif anındaki kayıtlı maliyetler</h3>
    {selectedHistory.lines.map(l=><div key={l.product_id} className="min-w-0 rounded-md border border-slate-700 p-3 space-y-2">
     <p className="text-sm font-medium break-words">{l.service} – {l.quality}</p>
     <p className="text-xs text-slate-400 break-words">{l.supplier} • {l.quoted_on} • {l.usd} USD</p>
     <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs break-words">
      {([["Alış maliyeti",l.cost],["İşçilik",l.labor],["Kâr ekleme",l.profit],["Garanti payı",l.warranty],["Satış eki",l.saleExtra],["Yuvarlama",l.rounding],["Teklif tutarı",l.total]] as const).map(([label,value])=><div key={label}><dt className="text-slate-400">{label}</dt><dd className="font-medium">{typeof value==="number"&&Number.isFinite(value)?money(value):"Kayıtlı değil"}</dd></div>)}
     </dl>{l.marketAdjustment!==undefined&&<p className="text-xs text-slate-300 break-words">Piyasa fiyat farkı: {money(l.marketAdjustment)} • {strategyLabels[l.marketStrategy as Strategy]||"Kayıtlı öneri"} • {l.marketScope==="ankara"?"Ankara":"Tüm bölgeler"} • {l.marketSampleCount} kaynak • Medyan {l.marketMedian!==undefined?money(l.marketMedian):"—"} • {l.marketDate}</p>}
    </div>)}
   </div>}<div className="flex flex-wrap gap-2">{(["pending","accepted","rejected"] as const).map(s=><button key={s} className={selectedHistory.status===s?primary:btn} disabled={busy||selectedHistory.status===s} onClick={()=>void setStatus(selectedHistory,s)}>{statusLabel[s]}</button>)}</div><div className="flex flex-wrap gap-2"><button className={btn} onClick={()=>void copy(customerMessage(selectedHistory.device,selectedHistory.lines,selectedHistory.customer))}>Mesajı kopyala</button><button className={btn} onClick={()=>output(customerMessage(selectedHistory.device,selectedHistory.lines,selectedHistory.customer))}>Yazdır / PDF</button>{selectedHistory.status==="accepted"&&<Link className={btn} href="/dashboard/repairs">Teknik servisi aç (manuel kayıt)</Link>}</div></div>}
  </section>}
 </div>
}
