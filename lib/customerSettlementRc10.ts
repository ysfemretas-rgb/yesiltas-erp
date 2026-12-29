import { supabase } from "@/lib/supabase"
import { runPayment, type Pending, type PaymentPayload } from "@/lib/supplierPaymentRc7"
import { isSettlementAmount } from "@/lib/settlementAmountRc8"
import { r2, type SettlementPlan } from "@/lib/settlementMath"

export type CustomerSnapshot = {kind:"sale"|"repair"|"manual";id:string;remaining:number}
type Payload = PaymentPayload & { rc10_pay:number; rc10_discount:number; rc10_debt:number; rc10_items:CustomerSnapshot[]; rc10_single?:boolean }
type Summary = Pick<SettlementPlan,"payTotal"|"discountTotal"|"remainingAfter"|"totalOpen">
type Input = {customer:string;debt:number;pay:number;discount:number;items:CustomerSnapshot[];note:string;single?:boolean}
const prefix="customer-rc10:"
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function validPayload(p:PaymentPayload):p is Payload {
 const x=p as Payload
 return typeof x.p_supplier_name==="string" && uuidPattern.test(x.p_supplier_name) && typeof x.p_description==="string" && x.p_description.length<=2000 &&
 [x.rc10_pay,x.rc10_discount,x.rc10_debt,x.p_amount].every(isSettlementAmount) &&
 x.p_amount>0 && x.p_amount===r2(x.rc10_pay+x.rc10_discount) && x.p_amount<=x.rc10_debt &&
 (x.rc10_single===undefined || typeof x.rc10_single==="boolean") && (!x.rc10_single || x.rc10_items?.length===1) &&
 Array.isArray(x.rc10_items) && x.rc10_items.length>0 && x.rc10_items.length<=500 &&
 x.rc10_items.every(i=>i && ["sale","repair","manual"].includes(i.kind) && typeof i.id==="string" && uuidPattern.test(i.id) && isSettlementAmount(i.remaining) && i.remaining>0) &&
 new Set(x.rc10_items.map(i=>i.kind+":"+i.id)).size===x.rc10_items.length &&
 r2(x.rc10_items.reduce((s,i)=>s+i.remaining,0))===x.rc10_debt
}
async function transact(input?:Input):Promise<{plan:Summary;warning?:string}> {
 const {data,error}=await supabase.auth.getSession()
 const uid=data.session?.user.id
 if(error||!uid)throw Error("Oturum doğrulanamadı.")
 if(!navigator.locks||!globalThis.crypto?.randomUUID)throw Error("Güvenli tahsilat için güncel tarayıcı kullanın.")
 // Shared lock and pending key with supplier RC7/RC8.
 const key="yt-rc7-pending-payment:"+uid
 return navigator.locks.request(key,{ifAvailable:true},async lock=>{
  if(!lock)throw Error("Başka bir ödeme işleniyor. Sonucunu bekleyin.")
  const read=():Pending|null=>{
   const raw=localStorage.getItem(key)
   if(!raw)return null
   const p=JSON.parse(raw) as Pending
   if(!p.id||!p.intent?.scope||!p.payload||p.intent.amount!==p.payload.p_amount)throw Error("Bekleyen işlem doğrulanamadı. Yeni işlem başlatmayın.")
   return p
  }
  const existing=read()
  const intent=input?{scope:prefix+JSON.stringify([input.customer,input.pay,input.discount,input.note,input.single?input.items[0]?.kind:null,input.single?input.items[0]?.id:null]),amount:r2(input.pay+input.discount)}:existing?.intent
  if(!intent||(!input&&!intent.scope.startsWith(prefix)))throw Error("Bekleyen RC10 müşteri işlemi yok.")
  const result=await runPayment({
   read,save:p=>localStorage.setItem(key,JSON.stringify(p)),clear:()=>localStorage.removeItem(key),uuid:()=>crypto.randomUUID(),
   apply:async p=>{
    if(!validPayload(p.payload)||!p.intent.scope.startsWith(prefix))throw Error("Bekleyen tahsilat içeriği doğrulanamadı.")
    const x=p.payload
    return await supabase.rpc(x.rc10_single?"settle_customer_row_rc10":"settle_customer_rc10",{p_request_id:p.id,p_customer:x.p_supplier_name,p_pay:x.rc10_pay,p_discount:x.rc10_discount,p_expected_debt:x.rc10_debt,p_expected_items:x.rc10_items,p_note:x.p_description})
   },
   status:async id=>await supabase.rpc("get_supplier_payment_status_rc7",{p_request_id:id})
  },intent,async()=>{
   if(!input)throw Error("Bekleyen tahsilat bulunamadı.")
   const {customer,debt,pay,discount,items,note,single}=input
   const p:Payload={p_supplier_name:customer,p_amount:r2(pay+discount),p_allocations:[],p_leftover:0,p_description:note,rc10_pay:pay,rc10_discount:discount,rc10_debt:debt,rc10_items:items,rc10_single:!!single}
   if(!validPayload(p))throw Error("Borç listesi veya tutar doğrulanamadı.")
   return p
  })
  if(!validPayload(result.payload))throw Error("Tahsilat sonucu doğrulanamadı.")
  const p=result.payload
  return {plan:{payTotal:p.rc10_pay,discountTotal:p.rc10_discount,totalOpen:p.rc10_debt,remainingAfter:r2(p.rc10_debt-p.p_amount)}}
 })
}
export const atomicCustomerSettlement=(input:Input)=>transact(input)
export const resumeCustomerSettlement=()=>transact()

// Legacy single-row entry points use the same pending UUID and atomic RPC.
// Never allocate to another debt or silently clamp a caller's amount.
export async function atomicCustomerRow(kind:CustomerSnapshot["kind"],id:string,pay?:number,discount=0) {
 const {data,error}=await supabase.rpc("customer_preview_rc10")
 if(error)throw error
 if(!Array.isArray(data))throw Error("Borç listesi doğrulanamadı.")
 const matches=data.filter((r:any)=>r.kind===kind&&r.id===id)
 if(matches.length!==1)throw Error("Açık borç bulunamadı veya eşleşme belirsiz. Bekleyen işlem varsa Tahsilat ekranından doğrulayın.")
 const row=matches[0];const debt=Number(row.remaining);const amount=pay===undefined?debt:pay
 const result=await transact({customer:row.customer,debt,pay:amount,discount,items:[{kind,id,remaining:debt}],note:"Tekil tahsilat/indirim",single:true})
 return {remaining:result.plan.remainingAfter,collected:result.plan.payTotal,discounted:result.plan.discountTotal}
}
export type CustomerReceipt={id:string;pay:number;discount:number;at:string;reversed:boolean}
export async function customerReceiptHistory(customer:string):Promise<CustomerReceipt[]>{
 const {data,error}=await supabase.rpc("customer_history_rc10",{p_customer:customer})
 if(error)throw error
 if(!Array.isArray(data))throw Error("Tahsilat geçmişi doğrulanamadı.")
 return data.map((r:any)=>{
  if(!uuidPattern.test(r.id)||!isSettlementAmount(Number(r.pay))||!isSettlementAmount(Number(r.discount))||typeof r.reversed!=="boolean")throw Error("Geçmiş kaydı doğrulanamadı.")
  return {id:r.id,pay:Number(r.pay),discount:Number(r.discount),at:String(r.at),reversed:r.reversed}
 })
}
export async function reverseCustomerReceipt(id:string,reason:string){
 if(!uuidPattern.test(id)||!reason.trim()||reason.trim().length>1000)throw Error("Geçerli iptal nedeni girin.")
 const {data,error}=await supabase.auth.getSession()
 const uid=data.session?.user.id
 if(error||!uid||!navigator.locks)throw Error("Güvenli oturum doğrulanamadı.")
 const key="yt-rc7-pending-payment:"+uid
 return navigator.locks.request(key,{ifAvailable:true},async lock=>{
  if(!lock)throw Error("Başka bir ödeme işleniyor.")
  if(localStorage.getItem(key))throw Error("Önce bekleyen ödeme sonucunu doğrulayın.")
  const r=await supabase.rpc("reverse_customer_rc10",{p_request_id:id,p_reason:reason.trim()})
  if(r.error)throw r.error
  if(r.data?.reversed!==true&&r.data?.replayed!==true)throw Error("İptal sonucu doğrulanamadı; aynı kaydı yeniden kontrol edin.")
  return r.data
 })
}
