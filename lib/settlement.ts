// İndirimli borç kapatma: müşteri tahsilatı ve tedarikçi ödemesinde "300 öde, kalan 50'yi indirim say".
// Kasaya yalnızca GERÇEK ödenen yazılır; indirim satış/tamir/alış kaydının tutarını düşürür ve ayrıca
// settlement_discounts tablosunda izlenir (SQL: supabase-fixes-v12-migration.sql).
import { supabase } from "@/lib/supabase"
import { r2, OpenItem, SettlementPlan } from "@/lib/settlementMath"
import { atomicCustomerSettlement } from "@/lib/customerSettlementRc10"
import { atomicSupplierSettlement } from "@/lib/supplierSettlementRc8"
import { isSettlementAmount } from "@/lib/settlementAmountRc8"

export interface SettlementDiscount {
  id: string
  kind: "customer" | "supplier"
  partyName: string
  amount: number
  note: string
  ref: string
  date: string
  createdBy: string
}

function discountFromRow(r: any): SettlementDiscount {
  return {
    id: r.id,
    kind: r.kind === "supplier" ? "supplier" : "customer",
    partyName: r.party_name ?? "",
    amount: Number(r.amount) || 0,
    note: r.note ?? "",
    ref: r.ref ?? "",
    date: String(r.date ?? "").slice(0, 10),
    createdBy: r.created_by ?? "",
  }
}

export async function fetchSettlementDiscounts(): Promise<SettlementDiscount[]> {
  const { data, error } = await supabase.from("settlement_discounts").select("*").order("date", { ascending: false }).limit(2000)
  if (error) throw error
  return (data || []).map(discountFromRow)
}

// ---------- Müşteri ----------
// Müşterinin borcu, Müşteriler sayfasıyla AYNI kaynaktan hesaplanır: satışların + tamirlerin kalanı + elle eklenen borçlar
// (hediye ve iptal edilen satışlar hariç). Tahsilat/indirim bu kayıtların üzerinden yapılır, kasaya tahsilat yazılır.
export interface CustomerOpenItem extends OpenItem {
  kind: "sale" | "repair" | "manual"
  sourceId: string
  label: string
  date: string
}

type SaleLike = { id: string; saleCode?: string; customerId?: string; customerCode?: string; customerName?: string; remaining: number; paymentMethod: string; status: string; date: string }
type RepairLike = { id: string; repairCode?: string; customerCode?: string; customerName?: string; remaining: number; paymentType: string; createdAt: string }
type CustomerLike = { id: string; name: string; customerCode: string; debts?: { id: string; amount: number; description: string; date: string; status: string; source?: string }[] }

export function computeCustomerOpenItems(customers: CustomerLike[], sales: SaleLike[], repairs: RepairLike[]): Map<string, CustomerOpenItem[]> {
  const nameCounts = new Map<string, number>()
  customers.forEach((c) => { const k = (c.name || "").trim().toLowerCase(); if (k) nameCounts.set(k, (nameCounts.get(k) || 0) + 1) })
  // Müşteriler sayfasıyla aynı eşleştirme: önce müşteri id'si, sonra müşteri kodu, en son (benzersizse) ad
  const belongs = (c: CustomerLike, rec: { customerId?: string; customerCode?: string; customerName?: string }) => {
    if (rec.customerId) return rec.customerId === c.id
    if (rec.customerCode) return rec.customerCode === c.customerCode
    const key = (c.name || "").trim().toLowerCase()
    return !!key && (rec.customerName || "").trim().toLowerCase() === key && (nameCounts.get(key) || 0) === 1
  }
  const map = new Map<string, CustomerOpenItem[]>()
  for (const c of customers) {
    const items: CustomerOpenItem[] = []
    for (const s of sales) {
      if (s.status === "cancelled" || s.paymentMethod === "gift" || !(s.remaining > 0.004) || !belongs(c, s)) continue
      items.push({ id: `sale:${s.id}`, kind: "sale", sourceId: s.id, remaining: r2(s.remaining), label: `Satış ${s.saleCode || ""}`.trim(), date: s.date })
    }
    for (const r of repairs) {
      if (r.paymentType === "gift" || !(r.remaining > 0.004) || !belongs(c, r)) continue
      items.push({ id: `repair:${r.id}`, kind: "repair", sourceId: r.id, remaining: r2(r.remaining), label: `Tamir ${r.repairCode || ""}`.trim(), date: r.createdAt })
    }
    for (const d of c.debts || []) {
      if (d.status !== "unpaid" || (d.source ?? "manual") !== "manual" || !(d.amount > 0.004)) continue
      items.push({ id: `manual:${d.id}`, kind: "manual", sourceId: d.id, remaining: r2(d.amount), label: d.description || "Elle borç", date: d.date })
    }
    items.sort((a, b) => String(a.date).localeCompare(String(b.date)))
    map.set(c.id, items)
  }
  return map
}

export async function loadCustomerOpenItems(customers: CustomerLike[]): Promise<Map<string, CustomerOpenItem[]>> {
  const {data,error}=await supabase.rpc("customer_preview_rc10")
  if(error) throw error
  if(!Array.isArray(data)) throw Error("Borç listesi doğrulanamadı.")
  const map=new Map<string,CustomerOpenItem[]>(customers.map(c=>[c.id,[]]))
  const known=new Set<string>()
  const kinds={sale:"Satış",repair:"Tamir",manual:"Elle borç"} as const
  for(const row of data) {
    const kind=row.kind as keyof typeof kinds
    if(!Object.prototype.hasOwnProperty.call(kinds,kind) || typeof row.id!=="string" || !map.has(row.customer) || !isSettlementAmount(Number(row.remaining)) || Number(row.remaining)<=0) throw Error("Borç satırı doğrulanamadı.")
    const id=kind+":"+row.id
    if(known.has(id)) throw Error("Bir borç birden fazla müşteriyle eşleşiyor.")
    known.add(id)
    map.get(row.customer)!.push({id,kind,sourceId:row.id,remaining:Number(row.remaining),label:kinds[kind],date:row.date||""})
  }
  return map
}

export async function settleCustomerDebts(
  customer: CustomerLike,
  items: CustomerOpenItem[],
  debt: number,
  pay: number,
  discount: number,
  note = ""
) {
  // The snapshot must be the one visible to the user, not a refreshed list after confirmation.
  return atomicCustomerSettlement({customer:customer.id,debt,pay,discount,note,
    items:items.map(i=>({kind:i.kind,id:i.sourceId,remaining:i.remaining}))})
}

// ---------- Tedarikçi ----------
// Ödeme, indirim ve makbuz tek sunucu transaction'ında. Fallback yok.
export async function settleSupplierDebt(supplierName: string, netDebt: number, pay: number, discount: number, note = ""): Promise<{ plan: Pick<SettlementPlan, "payTotal" | "discountTotal" | "remainingAfter" | "totalOpen">; warning?: string }> {
  if (![netDebt,pay,discount].every(isSettlementAmount)) throw Error("Geçersiz ödeme/indirim tutarı.")
  return atomicSupplierSettlement(supplierName,netDebt,pay,discount,note)
}
