"use client"
import Link from "next/link"
import { Calculator } from "lucide-react"
import { useOwnerAccess103 } from "@/hooks/useOwnerAccess103"

export default function QuickQuoteShortcut(){
 const allowed=useOwnerAccess103()
 if(!allowed)return null
 return <Link href="/dashboard/quick-quotes" className="flex min-w-0 items-center justify-center gap-2 rounded-md bg-emerald-700 px-2 py-3 text-xs font-semibold text-white hover:bg-emerald-600 lg:text-sm"><Calculator className="h-4 w-4 shrink-0"/>Hızlı Fiyat Teklifi</Link>
}
