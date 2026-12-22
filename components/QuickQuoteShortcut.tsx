"use client"
import { useEffect,useState } from "react"
import Link from "next/link"
import { Calculator } from "lucide-react"
import { supabase } from "@/lib/supabase"
export default function QuickQuoteShortcut(){
 const [allowed,setAllowed]=useState(false)
 useEffect(()=>{let live=true;const check=()=>{supabase.rpc("v101_active_manager").then(({data,error})=>{if(live)setAllowed(!error&&data===true)})};check();const {data}=supabase.auth.onAuthStateChange(()=>{setAllowed(false);setTimeout(check,0)});return()=>{live=false;data.subscription.unsubscribe()}},[])
 if(!allowed)return null
 return <Link href="/dashboard/quick-quotes" className="flex min-w-0 items-center justify-center gap-2 rounded-md bg-emerald-700 px-2 py-3 text-xs font-semibold text-white hover:bg-emerald-600 lg:text-sm"><Calculator className="h-4 w-4 shrink-0"/>Hızlı Fiyat Teklifi</Link>
}
