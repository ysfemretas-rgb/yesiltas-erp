// Blank is a legitimate zero; an explicitly invalid value is never rounded into a valid one.
export function parseSettlementAmount(raw: string): number | null {
  const s = raw.trim()
  if (!s) return 0
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(s)) return null
  const n = Number(s.replace(",", "."))
  return Number.isFinite(n) && n <= 999999999 && Math.round(n * 100) / 100 === n ? n : null
}
export function isSettlementAmount(n: number): boolean {
  return Number.isFinite(n) && n >= 0 && n <= 999999999 && Math.round(n * 100) / 100 === n
}
