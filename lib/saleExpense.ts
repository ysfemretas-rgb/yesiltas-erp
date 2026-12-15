// Satış ek maliyeti: boş = 0, Türkçe veya noktalı ondalık.
export function parseSaleExpense(raw: string): number | null {
  const text = raw.trim()
  if (!text) return 0
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) return null
  const value = Number(text.replace(",", "."))
  return Number.isFinite(value) && value <= 999999999 ? value : null
}
