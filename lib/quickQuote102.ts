export interface CatalogPart {
 id:string; brand:string; model:string; category:string; service:string; quality:string; product:string
 reference_min_usd:number|null; reference_max_usd:number|null; source_date:string
}
export interface SupplierQuote { product_id:string; supplier:string; usd:number; quoted_on:string; availability:'unknown'|'available'|'unavailable' }
export interface PricingRule { service:string; labor:number; profit_pct:number; warranty_pct:number }
export interface PricingSettings { id:number; markup_usd:number; extra_pct:number; fixed_try:number; sale_extra_pct:number; round_try:number }
export interface QuoteLine {
 product_id:string; brand:string; model:string; service:string; quality:string; product:string
 supplier:string; quoted_on:string; usd:number; source:'reference'|'supplier'|'manual'
 marketAdjustment?:number; marketStrategy?:string; marketSampleCount?:number; marketMedian?:number; marketScope?:string; marketDate?:string
 rate:number; cost:number; labor:number; profit:number; warranty:number; saleExtra:number; rounding:number; total:number
}
export const money = (v:number) => new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(v)
export const fold = (v:string) => v.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('tr-TR').replace(/ı/g,'i').trim()
export function decimal(text:string, min=0, max=1000000, digits=2):number {
 const s=text.trim()
 if(!new RegExp('^\\d+(?:[.,]\\d{1,'+digits+'})?$').test(s)) throw Error('Geçerli bir sayı girin.')
 const n=Number(s.replace(',','.'))
 if(!Number.isFinite(n)||n<min||n>max) throw Error('Sayı izin verilen aralıkta değil.')
 return n
}
const within=(v:number,min:number,max:number)=>{if(!Number.isFinite(v)||v<min||v>max) throw Error('Fiyatlandırma parametresi geçersiz.');return v}
const cents=(v:number)=>Math.round((v+Number.EPSILON)*100)
const tl=(v:number)=>cents(v)/100
export function calculateLine(p:CatalogPart, rule:PricingRule, settings:PricingSettings, rate:number, supplier?:SupplierQuote, manual?:number):QuoteLine {
 within(rate,0.0001,100000)
 if(rule.service!==p.service) throw Error('İşçilik kuralı bulunamadı.')
 const source=manual!==undefined?'manual':supplier?'supplier':'reference'
 if(supplier && (supplier.product_id!==p.id||supplier.availability==='unavailable')) throw Error('Tedarikçi teklifi kullanılamaz.')
 if(source==='reference' && (p.reference_max_usd===null || p.reference_max_usd<=0)) throw Error('Bu parçada teyitli alış fiyatı girilmesi gerekli.')
 const usd=within(manual??supplier?.usd??(Number(p.reference_max_usd)+within(settings.markup_usd,0,100000)),0.0001,200000)
 const cost=tl(usd*rate*(1+within(settings.extra_pct,0,1000)/100)+within(settings.fixed_try,0,1000000))
 const labor=tl(within(rule.labor,0,1000000)), profit=tl(cost*within(rule.profit_pct,0,1000)/100), warranty=tl(cost*within(rule.warranty_pct,0,100)/100)
 const subtotal=cost+labor+profit+warranty
 const saleExtra=tl(subtotal*within(settings.sale_extra_pct,0,1000)/100)
 const step=cents(within(settings.round_try,.01,100000))
 const raw=cents(subtotal+saleExtra), total=Math.ceil(raw/step)*step/100
 within(total,.01,999999999)
 return {product_id:p.id,brand:p.brand,model:p.model,service:p.service,quality:p.quality,product:p.product,
 supplier:source==='manual'?'Manuel fiyat':supplier?.supplier??'PDF referansı (tedarikçi belirsiz)',
 quoted_on:source==='manual'?'Manuel':supplier?.quoted_on??p.source_date,usd,source,rate,cost,labor,profit,warranty,saleExtra,rounding:tl(total-raw/100),total}
}
export function sumLines(lines:QuoteLine[]) { return lines.reduce((n,l)=>n+cents(l.total),0)/100 }
export function customerMessage(device:string,lines:QuoteLine[],customer='') {
 return ['Yeşiltaş Teknoloji • Taş Gibi Güven',customer?'Sayın '+customer:'', 'Cihaz: '+device,...lines.map(l=>l.service+' – '+l.quality+': '+money(l.total)), 'Tahmini toplam: '+money(sumLines(lines)), 'Parça ve işçilik dahil. Stok, alış fiyatı ve vergi durumu teyit edilmelidir.'].filter(Boolean).join('\n')
}
