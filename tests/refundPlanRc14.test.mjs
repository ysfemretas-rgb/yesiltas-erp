import assert from 'node:assert/strict'
import {refundPlanRc14 as plan} from '../lib/refundPlanRc14.ts'
assert.deepEqual(plan([{amount:350,fee:7}],true),{gross:350,fee:7,feeRefund:7,cashDelta:-343})
assert.deepEqual(plan([{amount:350,fee:7}],false),{gross:350,fee:7,feeRefund:0,cashDelta:-350})
assert.deepEqual(plan([{amount:100,fee:0},{amount:150,fee:3},{amount:100,fee:0}],true),{gross:350,fee:3,feeRefund:3,cashDelta:-347})
assert.equal(plan([{amount:100,fee:0},{amount:150,fee:3},{amount:100,fee:0}],false).cashDelta,-350)
assert.equal(plan([{amount:130,fee:0}],false).cashDelta,-130)
assert.equal(plan([{amount:12.50,fee:0.25},{amount:0.01,fee:0}],true).cashDelta,-12.26)
console.log('6 RC14 iade önizleme hesabı başarılı.')
