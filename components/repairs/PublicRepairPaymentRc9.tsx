import { formatCurrency } from "./RepairBadges"

// No bank/payment method data is required to show the financial status.
export function publicCustomerMaskRc9(name: string): string {
  const text = name.trim()
  const first = Array.from(text)[0]
  return first ? first + "***" : "—"
}

export function PublicRepairPaymentRc9({ paid, remaining, cost }: { paid: number; remaining: number; cost: number }) {
  if (!Number.isFinite(paid) || !Number.isFinite(remaining) || !Number.isFinite(cost)) {
    return <span className="text-slate-400">Teyit gerekli</span>
  }
  if (remaining < 0) return <span className="text-cyan-400 font-medium">Alacaklı ({formatCurrency(-remaining)})</span>
  if (remaining > 0) return <span className="text-amber-400 font-medium">{paid > 0 ? "Kısmi ödeme" : "Ödenmedi"} ({formatCurrency(remaining)} kaldı)</span>
  if (paid > 0) return <span className="text-emerald-400 font-medium">Ödendi</span>
  if (cost === 0) return <span className="text-slate-300">Ücret yok</span>
  return <span className="text-slate-300">Kalan borç yok</span>
}
