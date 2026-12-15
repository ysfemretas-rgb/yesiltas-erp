// Satış ek maliyeti: boş = 0, Türkçe veya noktalı ondalık.
export function saleExpenseError(raw: string): string | null {
  const text = raw.trim()
  if (!text) return null
  if (/^-\d+(?:[.,]\d+)?$/.test(text)) return "Ek maliyet negatif olamaz."
  if (/^\d+[.,]\d{3,}$/.test(text)) return "En fazla iki ondalık basamak giriniz."
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) return "Geçerli bir tutar giriniz."
  const value = Number(text.replace(",", "."))
  return !Number.isFinite(value) || value > 999999999 ? "İzin verilen maksimum tutarı aştınız." : null
}
export function parseSaleExpense(raw: string): number | null {
  return saleExpenseError(raw) ? null : Number(raw.trim().replace(",", "."))
}
