import { fetchAllRows } from "@/lib/supabase"
export type NamedMovement = { name: string; kind: "cash" | "bank" | "pos" }
export type FinanceMeta = { names: Record<string, NamedMovement>; protectedIds: Set<string> }
export async function fetchFinanceMetaRc14(): Promise<FinanceMeta> {
 const [accounts, allocations, parts, reversals] = await Promise.all([
  fetchAllRows("finance_named_accounts","created_at",true),
  fetchAllRows("finance_account_allocations","created_at",true,undefined,"transaction_id"),
  fetchAllRows("finance_sale_parts_rc13","created_at",true,undefined,"income_id"),
  fetchAllRows("finance_reversal_movements_rc14","created_at",true,undefined,"original_id"),
 ])
 const accountMap = new Map<string, NamedMovement>()
 for (const a of accounts) if (["cash","bank","pos"].includes(a.kind)) accountMap.set(a.id,{name:String(a.name),kind:a.kind as NamedMovement["kind"]})
 const names: Record<string,NamedMovement> = {}
 for (const a of allocations) {
  const n=accountMap.get(a.account_id)
  if (!n) throw new Error("Hesap eşleştirmesi okunamadı.")
  names[a.transaction_id]=n
 }
 const protectedIds = new Set<string>()
 for(const p of parts) {protectedIds.add(p.income_id);if(p.expense_id)protectedIds.add(p.expense_id)}
 for(const r of reversals) {protectedIds.add(r.original_id);protectedIds.add(r.reversal_id)}
 return {names,protectedIds}
}
