// Preview of real cash entries, not a bank transfer. Use recorded, not current, POS rate.
export function refundPlanRc14(parts: ReadonlyArray<{amount:number;fee:number}>, feeRefunded:boolean) {
 const grossCents=parts.reduce((n,p)=>n+Math.round(Number(p.amount)*100),0)
 const feeCents=parts.reduce((n,p)=>n+Math.round(Number(p.fee)*100),0)
 return {gross:grossCents/100,fee:feeCents/100,feeRefund:feeRefunded?feeCents/100:0,
  cashDelta:(-grossCents+(feeRefunded?feeCents:0))/100}
}
