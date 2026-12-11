// Parça fiyatı geçmiş kayıtta yoksa güncel fiyatı geçmiş fiyat diye kullanmayız.
export const roundMoney = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
export function partFeeChange(gross: number, delta: number, discount: number, paid: number, gift: boolean) {
  const total = roundMoney(Math.max(0, gross + delta))
  const rebate = roundMoney(Math.min(total, Math.max(0, discount)))
  const cost = roundMoney(total - rebate)
  return { gross: total, discount: rebate, cost, remaining: gift ? 0 : roundMoney(cost - paid) }
}
export function savedPartValue(part: { salePrice?: number; quantity: number }): number | null {
  return typeof part.salePrice === "number" && Number.isFinite(part.salePrice) && part.salePrice >= 0 ? roundMoney(part.salePrice * part.quantity) : null
}
