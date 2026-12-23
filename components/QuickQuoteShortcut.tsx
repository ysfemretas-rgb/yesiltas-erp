"use client"
import { useEffect,useState } from "react"
import Link from "next/link"
import { Calculator } from "lucide-react"
import { supabase } from "@/lib/supabase"
export default function QuickQuoteShortcut(){
 const [allowed,setAllowed]=useState(false)
 useEffect(()=>{
  let live=true, generation=0
  const check=async()=>{const g=++generation;try{
   const {data,error}=await supabase.rpc("v101_active_manager")
   if(live&&g===generation)setAllowed(!error&&data===true)
  }catch{if(live&&g===generation)setAllowed(false)}}
  void check()
  const {data}=supabase.auth.onAuthStateChange(()=>{generation++;setAllowed(false);setTimeout(()=>{if(live)void check()},0)})
  const visible=()=>{if(document.visibilityState==="visible")void check()}
  document.addEventListener("visibilitychange",visible)
  const timer=window.setInterval(check,180000)
  return()=>{live=false;generation++;data.subscription.unsubscribe();document.removeEventListener("visibilitychange",visible);window.clearInterval(timer)}
 },[])
 if(!allowed)return null
 return <Link href="/dashboard/quick-quotes" className="flex min-w-0 items-center justify-center gap-2 rounded-md bg-emerald-700 px-2 py-3 text-xs font-semibold text-white hover:bg-emerald-600 lg:text-sm"><Calculator className="h-4 w-4 shrink-0"/>Hızlı Fiyat Teklifi</Link>
}
