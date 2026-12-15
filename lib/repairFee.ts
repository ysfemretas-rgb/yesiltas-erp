export function repairFeeError(raw: string): string | null {
  const t = raw.trim()
  if (!t) return "Servis ücreti zorunludur. Ücretsiz işlem için 0 giriniz."
  if (t.startsWith("-")) return "Servis ücreti negatif olamaz."
  if (/^\d+[.,]\d{3,}$/.test(t)) return "En fazla iki ondalık basamak giriniz."
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(t)) return "Geçerli bir servis ücreti giriniz."
  const n = Number(t.replace(",", "."))
  return !Number.isFinite(n) || n > 999999999 ? "Maksimum servis ücretini aştınız." : null
}
export function parseRepairFee(raw: string): number | null {
  return repairFeeError(raw) === null ? Number(raw.trim().replace(",", ".")) : null
}

// Kuruş cinsinden aşağı yuvarlanır: %5 sınırı hiçbir zaman aşılmaz.
export function repairDiscountLimit(gross: number): number {
  return Math.floor(Math.round(gross * 100) * 5 / 100) / 100
}
export function parseRepairDiscount(raw: string): number | null {
  return raw.trim() === "" ? 0 : parseRepairFee(raw)
}
export function repairDiscountError(raw: string, gross: number | null): string | null {
  const value = parseRepairDiscount(raw)
  if (value === null) return "Geçerli, negatif olmayan ve en fazla iki ondalıklı iskonto giriniz."
  if (gross === null) return "Önce geçerli servis ücreti giriniz."
  return value > repairDiscountLimit(gross) ? "İskonto maksimum %5 sınırını aşıyor, kaydedilemez." : null
}
