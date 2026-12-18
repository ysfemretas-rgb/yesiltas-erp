/** Count records independently from the financial aggregates. */
export function saleRecordCounts(sales: readonly { status: string }[]) {
  const cancelled = sales.filter(s => s.status === "cancelled").length
  return { total: sales.length, active: sales.length - cancelled, cancelled }
}

/** RC13 stores manual expense + original POS commission together in extra_cost.
 * Return null rather than invent a split when a historical amount is inconsistent.
 */
export function splitRecordedExtraCost(total: number, parts: readonly { fee: number }[]) {
  if (!parts.length || !Number.isFinite(total) || total < 0 ||
      parts.some(p => !Number.isFinite(p.fee) || p.fee < 0)) return null
  const cents = Math.round(total * 100)
  const fee = parts.reduce((sum, p) => sum + Math.round(p.fee * 100), 0)
  if (!Number.isSafeInteger(cents) || !Number.isSafeInteger(fee) || fee > cents) return null
  return { manual: (cents - fee) / 100, fee: fee / 100, total: cents / 100 }
}
