export const accountLabels = { unassigned: 'Atanmamış', cash: 'Nakit', bank: 'Banka', pos: 'POS' } as const
export type FinanceAccount = keyof typeof accountLabels
export function accountOf(value: unknown): FinanceAccount {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(accountLabels, value) ? value as FinanceAccount : 'unassigned'
}
export function validManualAmount(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && Number.isSafeInteger(Math.round(value * 100)) && Math.abs(value * 100 - Math.round(value * 100)) < 0.000001
}

// Ayırıcı olarak virgül veya nokta; binlik ayırıcı kabul edilmez.
export function parseManualAmount(raw: string): number | null {
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(raw.trim())) return null
  const value = Number(raw.trim().replace(',', '.'))
  return validManualAmount(value) ? value : null
}
