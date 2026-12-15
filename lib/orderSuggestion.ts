export function suggestedOrderQuantity(quantity: number, minimum: number, multiplier = 2, maximum?: number | null): number {
  if (![quantity, minimum, multiplier].every(Number.isFinite) || minimum <= 0 || quantity < 0 || quantity > minimum || ![1,2,3].includes(multiplier)) return 0
  const target = maximum != null && Number.isInteger(maximum) && maximum > 0 ? Math.min(minimum * multiplier, maximum) : minimum * multiplier
  return Math.max(0, Math.ceil(target - quantity))
}
