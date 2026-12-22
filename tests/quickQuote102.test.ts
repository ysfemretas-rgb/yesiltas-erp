import test from 'node:test'
import assert from 'node:assert/strict'
import {calculateLine,decimal,sumLines,customerMessage,fold} from '../lib/quickQuote102.ts'
import type {CatalogPart,PricingRule,PricingSettings,SupplierQuote} from '../lib/quickQuote102.ts'
const p:CatalogPart={id:'YTQ-3515195483A6',brand:'Apple',model:'iPhone 6S',category:'Batarya',service:'Batarya değişimi',quality:'Standart',product:'Batarya',reference_min_usd:5,reference_max_usd:5,source_date:'2026-12-21'}
const rule:PricingRule={service:p.service,labor:300,profit_pct:25,warranty_pct:5}
const cfg:PricingSettings={id:1,markup_usd:3.5,extra_pct:0,fixed_try:0,sale_extra_pct:0,round_try:50}
test('referans fiyat + fark ve örnek kuru',()=>{const l=calculateLine(p,rule,cfg,50);assert.equal(l.cost,425);assert.equal(l.total,900);assert.equal(l.profit,106.25);assert.equal(l.warranty,21.25)})
test('kesin tedarikçi fiyatında fark uygulanmaz',()=>{const o:SupplierQuote={product_id:p.id,supplier:'TEST A',usd:5,quoted_on:'2026-12-21',availability:'unknown'};const l=calculateLine(p,rule,cfg,50,o);assert.equal(l.cost,250);assert.equal(l.total,650);assert.equal(calculateLine(p,rule,cfg,50,undefined,4).cost,200)})
test('fiyat yoksa hesaplama yok, manuel ile mümkün',()=>{const missing={...p,reference_max_usd:null};assert.throws(()=>calculateLine(missing,rule,cfg,50));assert.equal(calculateLine(missing,rule,cfg,50,undefined,5).total,650)})
test('uygunsuz tedarikçi ve parametre engelleri',()=>{assert.throws(()=>calculateLine(p,rule,cfg,0));assert.throws(()=>calculateLine(p,rule,{...cfg,round_try:0},50));assert.throws(()=>calculateLine(p,rule,cfg,50,{product_id:p.id,supplier:'A',usd:5,quoted_on:'2026-12-21',availability:'unavailable'}))})
test('sayı doğrulama',()=>{for(const s of ['-1','1.234','1,234','abc','','1e2','Infinity'])assert.throws(()=>decimal(s));assert.equal(decimal('12,50'),12.5);assert.equal(decimal('12.50'),12.5);assert.equal(decimal('1.2345',0,10,4),1.2345)})
test('çoklu satır ve müşteri mesajı',()=>{const l=calculateLine(p,rule,cfg,50);const m=calculateLine(p,rule,cfg,50,undefined,5);assert.equal(sumLines([l,m]),1550);const s=customerMessage('Apple iPhone 6S',[l,m]);assert.ok(s.includes('Tahmini toplam'));assert.ok(!s.includes('425'));assert.ok(!s.includes('PDF referansı'))})
test('Türkçe arama',()=>{assert.equal(fold('İPHONE'),fold('iphone'));assert.equal(fold('Şarj'),fold('şarj'))})
