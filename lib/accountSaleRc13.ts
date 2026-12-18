import { supabase, fetchAllRows } from "@/lib/supabase"
import { logActivity } from "@/lib/activityLog"
import type { Sale, SalePayment } from "@/lib/sales"

export type AccountMethod = "cash" | "card" | "transfer"
export type SaleAccount = { id: string; name: string; kind: string; rate: number }
export type AccountPart = { method: AccountMethod; amount: number; accountId: string; rate: number }
export type RecordedPart = SalePayment & { rc13: true; accountId: string; accountName: string; rate: number; fee: number }
export const methodLabel: Record<AccountMethod, string> = { cash: "Nakit", card: "Kart", transfer: "Havale/EFT" }
export const accountKind: Record<AccountMethod, string> = { cash: "cash", card: "pos", transfer: "bank" }
export function recordedParts(sale: Sale): RecordedPart[] {
  return (sale.payments || []).filter((p): p is RecordedPart => (p as RecordedPart).rc13 === true)
}
export function isRC13Sale(sale: Sale): boolean { return recordedParts(sale).length > 0 }
export async function loadSaleAccounts(): Promise<SaleAccount[]> {
  const [accounts, rates] = await Promise.all([
    fetchAllRows("finance_named_accounts", "created_at", true),
    fetchAllRows("finance_pos_rates_rc11", "updated_at", true, undefined, "account_id"),
  ])
  return accounts.map(a => ({ id: String(a.id), name: String(a.name), kind: String(a.kind), rate: Number(rates.find(r => r.account_id === a.id)?.rate ?? 0) }))
}
export async function createAccountSale(input: Omit<Sale, "id" | "saleCode">, id: string, parts: AccountPart[], note: string): Promise<Sale> {
  // Same column mapping as lib/sales.ts, without replacing the existing legacy module.
  const row = {
    customer_id: input.customerId, customer_name: input.customerName, customer_code: input.customerCode || null,
    customer_phone: input.customerPhone, items: input.items,
    item_name: input.items.map(i => `${i.name} x${i.quantity}`).join(", ").slice(0,250) || "Satış",
    quantity: input.items.reduce((n,i) => n+i.quantity,0), total_price: input.totalAmount, unit_price: input.totalAmount,
    discount: input.discount, paid_amount: input.paid, remaining_amount: input.remaining, payment_method: input.paymentMethod,
    sale_date: input.date, sale_status: input.status, payments: input.payments || [], installment_plan: input.installments || [],
    trade_in: input.tradeIn || null, extra_cost: input.extraCost ?? 0, extra_cost_note: input.extraCostNote || "",
  }
  const { data, error } = await supabase.rpc("create_account_sale_rc13", { p_id: id, p_row: row, p_parts: parts, p_finance_note: note })
  if (error) throw error
  if (!data || data.id !== id) throw new Error("Satış sonucu doğrulanamadı.")
  try { logActivity("Satışlar", "created", `Hesaplı satış — ${input.customerName} — ${input.totalAmount} TL`) } catch (e) { console.error("Satış aktivite kaydı", e) }
  return { ...input, id, saleCode: data.sale_code ?? "", payments: data.payments, extraCost: Number(data.extra_cost), extraCostNote: data.extra_cost_note ?? "" }
}
