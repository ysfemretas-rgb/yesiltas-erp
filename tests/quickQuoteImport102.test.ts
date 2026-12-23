import test from 'node:test'
import assert from 'node:assert/strict'
import {parseCatalog,parseOffers,catalogTemplate} from '../lib/quickQuoteImport102.ts'
import type {CatalogPart} from '../lib/quickQuote102.ts'
const part:CatalogPart={id:'YTQ-3515195483A6',brand:'Apple',model:'iPhone 6S',category:'Batarya',service:'Batarya değişimi',quality:'Standart',product:'Batarya',reference_min_usd:5,reference_max_usd:5,source_date:'2026-12-21'}
const allowed=[part.service]
test('katalog şablonu JSON gidiş dönüş',()=>{assert.deepEqual(parseCatalog(JSON.parse(JSON.stringify(catalogTemplate(part))),allowed),[part])})
test('katalog mükerrer kod',()=>{const t=catalogTemplate(part);assert.throws(()=>parseCatalog({...t,products:[...t.products,...t.products]},allowed))})
test('bozuk katalog, bilinmeyen işlem, tarih ve fiyat',()=>{const t=catalogTemplate(part);assert.throws(()=>parseCatalog({},allowed));assert.throws(()=>parseCatalog(t,[]));assert.throws(()=>parseCatalog({...t,source:{date:'2026-02-31'}},allowed));assert.throws(()=>parseCatalog({...t,products:[{...t.products[0],reference_max_usd:-2}]},allowed))})
test('tedarikçi fiyatı ve tekrar engeli',()=>{const o={product_id:part.id,supplier:'TEST A',usd:'5,00',quoted_on:'2026-12-23',availability:'available'};const ids=new Set([part.id]);assert.equal(parseOffers([o],ids)[0].usd,5);assert.throws(()=>parseOffers([o,o],ids));assert.throws(()=>parseOffers([o],new Set()));assert.throws(()=>parseOffers([{...o,usd:'0'}],ids))})
