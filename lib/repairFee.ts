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
