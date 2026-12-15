// Salt okunur maliyet dağıtımı; kuruş farkları en büyük kalan yöntemiyle paylaştırılır.
export function allocateLandedCost(lines: {quantity:number; unitCostTRY:number}[], expense:number) {
  const cents = Math.round(expense * 100)
  if (!Number.isSafeInteger(cents) || cents < 0 || Math.abs(expense*100-cents)>0.0001 || !lines.length) return null
  if (lines.some(l=>!Number.isSafeInteger(l.quantity)||l.quantity<=0||!Number.isFinite(l.unitCostTRY)||l.unitCostTRY<0)) return null
  const weights=lines.map(l=>l.quantity*l.unitCostTRY)
  const total=weights.reduce((a,b)=>a+b,0)
  if (!Number.isFinite(total)||total<=0) return null
  const raw=weights.map(w=>w/total*cents)
  const shares=raw.map(Math.floor)
  const remaining=cents-shares.reduce((a,b)=>a+b,0)
  if(remaining<0||remaining>lines.length) return null
  const order=raw.map((v,i)=>({i,f:v-shares[i]})).sort((a,b)=>b.f-a.f||a.i-b.i)
  for(let j=0;j<remaining;j++) shares[order[j].i]++
  return lines.map((l,i)=>({share:shares[i]/100,total:weights[i]+shares[i]/100,unit:l.unitCostTRY+shares[i]/100/l.quantity}))
}
