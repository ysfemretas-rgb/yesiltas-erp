export function hasTestRecords(report: Record<string, unknown> | null): boolean {
  return !!report && ["customers", "inventory", "sales", "debts", "transactions", "stock_movements", "warranties", "tasks"].some(key => typeof report[key] === "number" && Number(report[key]) > 0)
}
