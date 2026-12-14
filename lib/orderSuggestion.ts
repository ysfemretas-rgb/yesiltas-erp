export function suggestedOrderQuantity(quantity: number, minimum: number, multiplier = 2): number {
  if (![quantity, minimum, multiplier].every(Number.isFinite) || minimum <= 0 || quantity < 0 || quantity > minimum || ![1,2,3].includes(multiplier)) return 0
  return Math.max(0, Math.ceil(minimum * multiplier - quantity))
}
