"use client"
import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import { hasTestRecords } from "@/lib/testCleanupState"
import { useRef } from "react"
import { appConfirm } from "@/lib/appDialogs"
export default function TestCleanup() {
  const inFlight=useRef(false)
  const [allowed,setAllowed]=useState(false)
  const [busy,setBusy]=useState(false)
  const [report,setReport]=useState<Record<string,unknown>|null>(null)
  const [error,setError]=useState("")
  useEffect(()=>{void (async()=>{const {data:{user}}=await supabase.auth.getUser(); if(!user)return; const {data}=await supabase.from('profiles').select('role,is_active').eq('id',user.id).maybeSingle();setAllowed(data?.role==='Yönetici' && data?.is_active===true)})()},[])
  async function run(execute:boolean){if(inFlight.current || (execute && (!hasTestRecords(report)||typeof report?.snapshot!=="string")))return;inFlight.current=true;setBusy(true);setError("");if(!execute)setReport(null);try{if(execute && !await appConfirm('İptal edilmiş TEST satışları, bağlı kayıtlar ve işaretli TEST görevleri ve bağımsız TEST randevuları ve bağlantısız TEST tedarikçileri, sıfır maliyetli bağımsız TEST demirbaşları ve sıfır stoklu TEST sarf malzemeleri kalıcı silinecek. Güncel yedeğiniz var mı?'))return;const {data,error}=await supabase.rpc('cleanup_test_v67',{p_execute:execute,p_snapshot:execute?report?.snapshot:null});if(error)throw error;setReport(data); }catch(e){setReport(null);setError(typeof e==='object'&&e!==null&&'message' in e?String(e.message):String(e));}finally{inFlight.current=false;setBusy(false)}}
  if(!allowed)return null
  return <section className="rounded-lg border border-slate-700 bg-slate-800 p-4 space-y-3"><h3 className="text-white font-semibold">Test Verileri Yönetimi</h3><p className="text-sm text-slate-400">İptal edilmiş TEST satışları ve işaretli TEST görevleri ile bağımsız TEST randevuları. Müşteri notu ve ürün barkodu: ERP_TEST_V652. Görev adı: TEST, açıklama: ERP_TEST_V652. Randevu: müşteri bağlantısı olmadan TEST adı ve ERP_TEST_V652 notu. Tedarikçi: TEST adı, ERP_TEST_V652 notu, borç ve bağlantı olmamalı. Demirbaş ve sarf: TEST adı, ERP_TEST_V652 notu, sıfır maliyet ve bağlantısız kayıt; sarf stoğu sıfır olmalı. Tarama sonrası veri değişirse yeniden tarama gerekir. Önce tarayın; desteklenmeyen bağlantılarda işlem durur.</p><div className="flex flex-wrap gap-2"><button disabled={busy} onClick={()=>void run(false)} className="rounded bg-slate-700 px-4 py-2 text-white">Test kayıtlarını tara</button><button disabled={busy||!hasTestRecords(report)||report?.deleted===true||!!error} onClick={()=>void run(true)} className="rounded bg-red-800 px-4 py-2 text-white disabled:opacity-50">Test verilerini temizle</button></div>{error&&<p role="alert" className="text-red-300">{error}</p>}{report&&<div className="text-sm text-slate-200 space-y-1">{Object.entries(report).filter(([k])=>k!=="snapshot").map(([k,v])=><div key={k}>{({fixed_assets:'Demirbaş',consumables:'Sarf malzeme',suppliers:'Tedarikçi',appointments:'Randevu',tasks:'Görev',customers:'Müşteri',inventory:'Envanter',sales:'Satış',debts:'Borç',transactions:'Kasa',stock_movements:'Stok hareketi',warranties:'Garanti',net:'Net kasa etkisi',deleted:'Silindi'} as Record<string,string>)[k]||k}: {typeof v==='boolean'?(v?'Evet':'Hayır'):String(v)}</div>)}</div>}</section>
}
