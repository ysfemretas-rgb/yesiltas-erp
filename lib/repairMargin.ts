// Yalnız kayıtlı parça maliyetine göre katkı; net işletme kârı değildir.
export function repairMargin(r: { cost: number; paymentType: string; partsCost?: number; laborCost?: number | null; parts?: { unitCost: number; quantity: number }[] }) {
  const parts = r.parts || []
  const round = (n: number) => Math.round(n * 100) / 100
  if (!parts.length || parts.some(p => !Number.isFinite(p.unitCost) || p.unitCost < 0 || !Number.isInteger(p.quantity) || p.quantity <= 0)) return null
  const cost = round(parts.reduce((n,p) => n + p.unitCost * p.quantity, 0))
  if (!Number.isFinite(r.partsCost) || round(r.partsCost!) !== cost || !Number.isFinite(r.cost) || r.cost < 0) return null
  return { cost, margin: round((r.paymentType === "gift" ? 0 : r.cost) - cost - (r.laborCost ?? 0)) }
}
