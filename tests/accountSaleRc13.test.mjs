import assert from 'node:assert/strict'
import { accountCommissionRc13 as fee } from '../lib/accountSaleMathRc13.ts'
assert.equal(fee(350,2),7)
assert.equal(fee(150,2),3)
assert.equal(fee(130,0),0)
assert.equal(fee(150,2.75),4.13)
assert.equal(fee(0.25,2),0.01)
assert.equal(fee(0.24,2),0)
assert.equal(fee(999999999,100),999999999)
assert.equal(100+150+100-fee(150,2),347)
assert.equal(350-269-12.5-fee(150,2),65.5)
console.log('9 hesap ve yuvarlama kontrolü başarılı.')
