export function appendPresetPreservingText(previous: string, preset: string): string {
  if (previous.split(/\r?\n/).some(line => line.trim() === preset)) return previous
  return previous + (previous && !previous.endsWith("\n") ? "\n" : "") + preset
}
export function dailyRepairSummary(rows: readonly {createdAt: string; cost: number; remaining: number}[], day: string) {
  const selected = rows.filter(r => r.createdAt === day)
  return { count: selected.length, cost: selected.reduce((sum,r) => sum + r.cost, 0), remaining: selected.reduce((sum,r) => sum + Math.max(0,r.remaining), 0) }
}
