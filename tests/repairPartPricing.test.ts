import test from 'node:test'
import assert from 'node:assert/strict'
import { partFeeChange, savedPartValue } from '../lib/repairPartPricing.ts'
test('işçilik korunur, iskonto ve ödeme düşülür', () => assert.deepEqual(partFeeChange(500, 300, 50, 200, false), {gross:800,discount:50,cost:750,remaining:550}))
test('parça çıkarılır, fazla ödeme müşteri alacağıdır', () => assert.deepEqual(partFeeChange(800,-300,50,750,false), {gross:500,discount:50,cost:450,remaining:-300}))
test('sıfır ücret ve iskonto sınırı', () => assert.deepEqual(partFeeChange(100,-100,50,0,false), {gross:0,discount:0,cost:0,remaining:0}))
test('bedelsiz işlem borç oluşturmaz', () => assert.equal(partFeeChange(0,300,0,0,true).remaining,0))
test('eski fiyat tahmin edilmez, sıfır fiyat geçerlidir', () => {assert.equal(savedPartValue({quantity:2}),null); assert.equal(savedPartValue({quantity:2,salePrice:0}),0); assert.equal(savedPartValue({quantity:2,salePrice:12.34}),24.68)})
