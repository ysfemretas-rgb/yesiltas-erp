import { supabase } from "@/lib/supabase"
import { runPayment, type Pending, type PaymentPayload } from "@/lib/supplierPaymentRc7"
import { isSettlementAmount } from "@/lib/settlementAmountRc8"
import { r2, type SettlementPlan } from "@/lib/settlementMath"

type RC8Payload = PaymentPayload & { rc8_pay: number; rc8_discount: number; rc8_debt: number }
const prefix = "settlement-rc8:"
type Summary = Pick<SettlementPlan, "payTotal" | "discountTotal" | "remainingAfter" | "totalOpen">
function validPayload(p: PaymentPayload): p is RC8Payload {
  const x = p as RC8Payload
  return typeof x.p_supplier_name === "string" && x.p_supplier_name.trim().length>0 && x.p_supplier_name.length<=500 && typeof x.p_description === "string" && x.p_description.length<=2000 &&
    [x.rc8_pay,x.rc8_discount,x.rc8_debt,x.p_amount].every(isSettlementAmount) &&
    x.p_amount > 0 && r2(x.rc8_pay+x.rc8_discount)===x.p_amount && x.p_amount<=x.rc8_debt
}
async function transact(params?: { supplier: string; debt: number; pay: number; discount: number; note: string }): Promise<{ plan: Summary }> {
  const { data, error } = await supabase.auth.getSession()
  const uid = data.session?.user.id
  if (error || !uid) throw Error("Oturum doğrulanamadı.")
  if (!navigator.locks || !globalThis.crypto?.randomUUID) throw Error("Güvenli ödeme için güncel tarayıcı kullanın.")
  // Same lock and pending storage as RC7: do not start a second payment in another tab.
  const key = "yt-rc7-pending-payment:" + uid
  return navigator.locks.request(key, { ifAvailable: true }, async lock => {
    if (!lock) throw Error("Başka bir ödeme işleniyor. Sonucunu bekleyin.")
    const read = (): Pending | null => {
      const raw = localStorage.getItem(key)
      if (!raw) return null
      const p = JSON.parse(raw) as Pending
      if (!p.id || !p.intent?.scope || !p.payload || p.intent.amount !== p.payload.p_amount) throw Error("Bekleyen ödeme doğrulanamadı. Yeni ödeme başlatmayın.")
      return p
    }
    const existing = read()
    const intent = params ? { scope: prefix + JSON.stringify([params.supplier,params.pay,params.discount,params.note]), amount:r2(params.pay+params.discount) } : existing?.intent
    if (!intent || (!params && !intent.scope.startsWith(prefix))) throw Error("Bekleyen RC8 tedarikçi kapatma işlemi yok.")
    const result = await runPayment({
      read, save: p => localStorage.setItem(key,JSON.stringify(p)), clear: () => localStorage.removeItem(key),
      uuid: () => crypto.randomUUID(),
      apply: async p => {
        if (!validPayload(p.payload) || !p.intent.scope.startsWith(prefix)) throw Error("Bekleyen işlem içeriği doğrulanamadı.")
        const v = p.payload
        return await supabase.rpc("settle_supplier_rc8", {
          p_request_id:p.id,p_supplier_name:v.p_supplier_name,p_pay:v.rc8_pay,p_discount:v.rc8_discount,
          p_expected_debt:v.rc8_debt,p_note:v.p_description,
        })
      },
      status: async id => await supabase.rpc("get_supplier_payment_status_rc7",{p_request_id:id}),
    },intent,async () => {
      if (!params) throw Error("Bekleyen işlem bulunamadı.")
      const {supplier,debt,pay,discount,note}=params
      const p: RC8Payload={p_supplier_name:supplier,p_amount:r2(pay+discount),p_allocations:[],p_leftover:0,p_description:note,
        rc8_pay:pay,rc8_discount:discount,rc8_debt:debt}
      if (!validPayload(p)) throw Error("Geçersiz ödeme/indirim tutarı.")
      return p
    })
    if (!validPayload(result.payload)) throw Error("Ödeme sonucu doğrulanamadı.")
    const p=result.payload
    return {plan:{payTotal:p.rc8_pay,discountTotal:p.rc8_discount,totalOpen:p.rc8_debt,remainingAfter:r2(p.rc8_debt-p.p_amount)}}
  })
}
export const atomicSupplierSettlement = (supplier: string,debt: number,pay: number,discount: number,note: string) =>
  transact({supplier,debt,pay,discount,note})
export const resumeSupplierSettlement = () => transact()
