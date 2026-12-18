import assert from 'node:assert/strict'
import { saleRecordCounts, splitRecordedExtraCost } from '../lib/saleHistoryRc141.ts'
const sales = Array.from({length:30}, (_,i)=>({status:i<4?'cancelled':'completed'}))
assert.deepEqual(saleRecordCounts(sales),{total:30,active:26,cancelled:4})
assert.deepEqual(saleRecordCounts([]),{total:0,active:0,cancelled:0})
assert.deepEqual(saleRecordCounts([{status:'pending'},{status:'cancelled'}]),{total:2,active:1,cancelled:1})
assert.deepEqual(splitRecordedExtraCost(15.5,[{fee:0},{fee:3},{fee:0}]),{manual:12.5,fee:3,total:15.5})
assert.deepEqual(splitRecordedExtraCost(7,[{fee:7}]),{manual:0,fee:7,total:7})
assert.deepEqual(splitRecordedExtraCost(0,[{fee:0}]),{manual:0,fee:0,total:0})
assert.equal(splitRecordedExtraCost(2,[{fee:3}]),null)
assert.equal(splitRecordedExtraCost(12.5,[]),null)
assert.equal(splitRecordedExtraCost(15.5,[{fee:NaN}]),null)
console.log('9 RC14.1 sayaç ve geçmiş maliyet kontrolü başarılı.')
