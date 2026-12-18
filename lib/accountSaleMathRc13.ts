// Integer cents and basis points: match PostgreSQL round(numeric, 2) for positive payments.
export function accountCommissionRc13(amount: number, rate: number): number {
  return Math.round(Math.round(amount * 100) * Math.round(rate * 100) / 10000) / 100
}
