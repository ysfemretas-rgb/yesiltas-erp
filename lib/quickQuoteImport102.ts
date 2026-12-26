import {decimal} from "./quickQuote102.ts"
import type {CatalogPart,SupplierQuote} from "./quickQuote102.ts"
function str(v:unknown,max:number){if(typeof v!=="string"||!v.trim()||v.trim().length>max)throw Error("Geçersiz metin alanı.");return v.trim()}
function date(v:unknown){const s=str(v,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)throw Error("Tarih YYYY-AA-GG biçiminde olmalı.");return s}
function amount(v:unknown){return decimal(String(v),.0001,100000,4)}
export function parseCatalog(raw:unknown,services:string[]):CatalogPart[]{
 if(!raw||typeof raw!=="object"||!("products" in raw)||!("source" in raw)||!Array.isArray(raw.products)||raw.products.length<1||raw.products.length>2000)throw Error("Katalog JSON biçimi geçersiz (1–2000 satır).")
 const source=raw.source as {date?:unknown};const d=date(source?.date)
 const used=new Set<string>()
 return raw.products.map((p:Record<string,unknown>)=>{
  const id=str(p.id,16);if(!/^YTQ-[A-F0-9]{12}$/.test(id)||used.has(id))throw Error("Katalog kodu geçersiz veya yineleniyor: "+id);used.add(id)
  const service=str(p.service,100);if(!services.includes(service))throw Error("Tanımlanmamış işlem: "+service)
  const min=p.reference_min_usd===null?null:amount(p.reference_min_usd),max=p.reference_max_usd===null?null:amount(p.reference_max_usd)
  if(min!==null&&max!==null&&min>max)throw Error("Referans aralığı geçersiz: "+id)
  return {id,brand:str(p.brand,100),model:str(p.model,150),category:str(p.category,100),service,quality:str(p.quality,150),product:str(p.product,250),reference_min_usd:min,reference_max_usd:max,source_date:d}
 })
}
export function parseOffers(raw:unknown,ids:Set<string>):SupplierQuote[]{
 if(!Array.isArray(raw)||raw.length<1||raw.length>1000)throw Error("Tedarikçi tablosu 1–1000 satır olmalı.")
 const used=new Set<string>()
 return raw.map((p:Record<string,unknown>)=>{
  const product_id=str(p.product_id,16);if(!ids.has(product_id))throw Error("Katalogda bulunamadı: "+product_id)
  const supplier=str(p.supplier,120),key=JSON.stringify([product_id,supplier]);if(used.has(key))throw Error("Yinelenen tedarikçi ve ürün: "+product_id);used.add(key)
  const availability=str(p.availability,20);if(availability!=="unknown"&&availability!=="available"&&availability!=="unavailable")throw Error("Stok durumu unknown / available / unavailable olmalı.")
  return {product_id,supplier,usd:amount(p.usd),quoted_on:date(p.quoted_on),availability}
 })
}

// Şablon yalnızca katalog satırı ve kaynak tarihi taşır; teklif/tedarikçi verisi içermez.
export function catalogTemplate(part:CatalogPart) {
 const {source_date,...product}=part
 return {source:{date:source_date},products:[product]}
}
