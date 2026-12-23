export type MarketKind = 'repair'|'authorized'|'retail'
export type MarketRegion = 'ankara'|'other'|'online'
export type MarketScope = 'ankara'|'all'
export type Strategy = 'competitive'|'balanced'|'premium'
export interface MarketSelection {strategy:Strategy; price:number; count:number; median:number; scope:MarketScope; date:string}
import type {QuoteLine} from './quickQuote102'

export interface MarketInput {
 product_id:string; source_name:string; source_url:string; observed_on:string;
 kind:MarketKind; region:MarketRegion; price_try:number; matched:boolean; tax_included:boolean
}
export interface MarketRow extends MarketInput { id:string; created_at:string }
export const strategyLabels:Record<Strategy,string>={competitive:'Rekabetçi',balanced:'Dengeli',premium:'Premium'}
export function todayTR(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
const day=(s:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error('Geçerli tarih girin.');const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s)throw Error('Geçerli tarih girin.');return d.getTime()/86400000}
export function sourceKey(name:string){return name.trim().replace(/\s+/g,' ').toLocaleLowerCase('tr-TR')}
export function safeSourceUrl(input:string){if(!input.trim())return '';if(input.length>500||/[\s\\]/.test(input))throw Error('Geçerli HTTPS kaynak bağlantısı girin.');let u:URL;try{u=new URL(input)}catch{throw Error('Geçerli HTTPS kaynak bağlantısı girin.')};if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.'))throw Error('Yalnız kimlik bilgisi içermeyen HTTPS bağlantısı kabul edilir.');return u.href.length<=500?u.href:(()=>{throw Error('Bağlantı çok uzun.')})()}
export function validateMarket(raw:unknown,productId:string,today=todayTR()):MarketInput{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Geçersiz kayıt.')
 const r=raw as Record<string,unknown>
 if(r.product_id!==productId||!/^YTQ-[A-F0-9]{12}$/.test(productId))throw Error('Ürün kodu seçili katalog ile eşleşmiyor.')
 if(typeof r.source_name!=='string'||typeof r.source_url!=='string'||typeof r.observed_on!=='string')throw Error('Kaynak adı ve tarih gerekli.')
 const name=r.source_name.trim().replace(/\s+/g,' ')
 if(!name||name.length>120)throw Error('Kaynak adı 1–120 karakter olmalı.')
 const url=safeSourceUrl(r.source_url)
 if(day(r.observed_on)>day(today)||r.observed_on<'2000-01-01')throw Error('Gözlem tarihi geçersiz veya gelecekte.')
 if(!['repair','authorized','retail'].includes(String(r.kind))||!['ankara','other','online'].includes(String(r.region)))throw Error('Kaynak türü veya bölge geçersiz.')
 if(typeof r.matched!=='boolean'||typeof r.tax_included!=='boolean')throw Error('Eşleşme ve vergi durumu belirtilmeli.')
 if(typeof r.price_try!=='string'&&typeof r.price_try!=='number')throw Error('Fiyat gerekli.')
 const p=String(r.price_try).trim()
 if(!/^\d+(?:[.,]\d{1,2})?$/.test(p))throw Error('TL fiyatı en fazla iki ondalıklı pozitif sayı olmalı.')
 const price=Number(p.replace(',','.'))
 if(!Number.isFinite(price)||price<=0||price>999999999)throw Error('TL fiyatı sınır dışında.')
 return {product_id:productId,source_name:name,source_url:url,observed_on:r.observed_on,kind:r.kind as MarketKind,region:r.region as MarketRegion,price_try:price,matched:r.matched,tax_included:r.tax_included}
}
export function parseMarketImport(raw:unknown,productId:string,today=todayTR()){
 if(!Array.isArray(raw)||raw.length<1||raw.length>100)throw Error('JSON dizisinde 1–100 kayıt olmalı.')
 const seen=new Set<string>()
 return raw.map((r,i)=>{const row=validateMarket(r,productId,today);const key=[sourceKey(row.source_name),row.kind,row.region,row.observed_on].join('|');if(seen.has(key))throw Error((i+1)+'. satır mükerrer.');seen.add(key);return row})
}
export function isFresh(observed:string,today=todayTR()){try{const age=day(today)-day(observed);return age>=0&&age<=30}catch{return false}}
export function marketSummary(rows:MarketRow[],productId:string,scope:MarketScope,today=todayTR()){
 // En yeni gözlem önce; aynı kaynağın eski fiyatı istatistiğe ikinci kere girmez.
 const eligible=rows.filter(r=>r.product_id===productId&&r.kind==='repair'&&(scope==='all'||r.region==='ankara'))
 const latest=new Map<string,MarketRow>()
 for(const r of [...eligible].sort((a,b)=>b.observed_on.localeCompare(a.observed_on)||b.created_at.localeCompare(a.created_at))){const key=sourceKey(r.source_name);if(!latest.has(key))latest.set(key,r)}
 const comparable=[...latest.values()].filter(r=>r.matched&&r.tax_included&&isFresh(r.observed_on,today)&&Number.isFinite(Number(r.price_try))&&Number(r.price_try)>0)
 const values=comparable.map(r=>Number(r.price_try)).sort((a,b)=>a-b),n=values.length
 const median=n?Math.round((n%2?values[(n-1)/2]:(values[n/2-1]+values[n/2])/2)*100)/100:null
 return {count:n,min:n?values[0]:null,median,max:n?values[n-1]:null,average:n?Math.round(values.reduce((a,b)=>a+b,0)/n*100)/100:null}
}
export function recommendations(summary:ReturnType<typeof marketSummary>,base:number,step:number):Record<Strategy,number>|null{
 if(summary.count<3||summary.min===null||summary.median===null||summary.max===null||!Number.isFinite(base)||base<=0||!Number.isFinite(step)||step<.01)return null
 // Mevcut maliyet + işçilik + kâr + garanti hedefi altına düşülmez.
 const round=(n:number)=>Math.max(base,Math.ceil(Math.round(n*100)/Math.round(step*100))*Math.round(step*100)/100)
 const prices={competitive:round(summary.min),balanced:round(summary.median),premium:round(summary.max)}
 return Object.values(prices).every(v=>v<=999999999&&Number.isFinite(v))?prices:null
}

export function applyMarketSelection(base:QuoteLine,selection:MarketSelection):QuoteLine{
 if(!Object.prototype.hasOwnProperty.call(strategyLabels,selection.strategy)||!Number.isSafeInteger(selection.count)||selection.count<3||!Number.isFinite(selection.median)||selection.median<=0||!['ankara','all'].includes(selection.scope)||!Number.isFinite(selection.price)||selection.price<base.total||selection.price>999999999||Math.abs(selection.price*100-Math.round(selection.price*100))>0.00001)throw Error('Geçersiz piyasa önerisi.')
 day(selection.date)
 return {...base,total:selection.price,marketAdjustment:Math.round((selection.price-base.total)*100)/100,marketStrategy:selection.strategy,marketSampleCount:selection.count,marketMedian:selection.median,marketScope:selection.scope,marketDate:selection.date}
}
