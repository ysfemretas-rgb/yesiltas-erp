export type PaymentPayload = {
  p_supplier_name: string
  p_amount: number
  p_allocations: { id: string; new_paid: number }[]
  p_leftover: number
  p_description: string
}
export type Intent = { scope: string; amount: number }
export type Pending = { id: string; intent: Intent; payload: PaymentPayload }
type Result = { applied: boolean; replayed: boolean }
type RpcError = { code?: string; message?: string }
export type Port = {
  read: () => Pending | null
  save: (p: Pending) => void
  clear: () => void
  uuid: () => string
  apply: (p: Pending) => Promise<{ data: unknown; error: RpcError | null }>
  status: (id: string) => Promise<{ data: unknown; error: RpcError | null }>
}
export async function runPayment(port: Port, intent: Intent, build: () => Promise<PaymentPayload>) {
  if (!Number.isFinite(intent.amount) || intent.amount <= 0 || intent.amount > 999999999 || Math.round(intent.amount * 100) / 100 !== intent.amount)
    throw Error("Geçerli, en fazla iki ondalıklı pozitif tutar girin.")
  let p = port.read()
  if (p && (p.intent.scope !== intent.scope || p.intent.amount !== intent.amount)) {
    const check = await port.status(p.id)
    if (!check.error && check.data === true) {
      port.clear()
      throw Error("Önceki ödeme kaydedilmiş. Bakiyeleri yenileyip yeni ödemeyi ayrıca onaylayın.")
    }
    throw Error("Önceki ödemenin sonucu belirsiz (" + p.payload.p_supplier_name + ", " + p.intent.amount + " TL). Önce aynı ödeme isteğini yeniden deneyin.")
  }
  if (!p) {
    const payload = await build()
    if (payload.p_amount !== intent.amount) throw Error("Ödeme tutarı uyuşmuyor.")
    p = { id: port.uuid(), intent, payload }
    port.save(p)
  }
  let response: Awaited<ReturnType<Port["apply"]>>
  try { response = await port.apply(p) }
  catch { throw Error("Ödeme sonucu doğrulanamadı. Aynı işlem ve tutarı tekrar deneyin; yeni ödeme başlatmayın.") }
  if (response.error) {
    // Sunucunun açık, işlemi geri alan iş kuralı reddi. Önceki başarı varsa aynı
    // payload replay edilir; anahtar uyuşmazlığı özel bir SQLSTATE ile ayrılır.
    if (response.error.code === "P0001") {
      const check = await port.status(p.id).catch(() => null)
      if (check && !check.error && check.data === false) {
        port.clear()
        throw Error(response.error.message || "Ödeme sunucu tarafından reddedildi.")
      }
    }
    throw Error("Ödeme sonucu doğrulanamadı. Aynı işlem ve tutarı tekrar deneyin; yeni ödeme başlatmayın.")
  }
  const result = response.data as Result | null
  if (!result || !((result.applied === true && result.replayed === false) || (result.applied === false && result.replayed === true)))
    throw Error("Ödeme sonucu doğrulanamadı. Aynı işlem ve tutarı tekrar deneyin.")
  // Başarılı sonuçtan önce anahtar silinmez; silme başarısızsa anahtar korunur.
  try { port.clear() } catch { /* tekrar aynı anahtarla güvenli */ }
  return { payload: p.payload, ...result }
}
