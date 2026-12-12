import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const sql = readFileSync('supabase-v65-sale-create.sql','utf8')
const page = readFileSync('app/dashboard/sales/page.tsx','utf8')
test('new sale RPC includes stock, debt and finance in one function',()=>{
 for(const part of ['pg_advisory_xact_lock','update public.inventory','insert into public.sales','insert into public.debts','insert into public.transactions','security invoker']) assert.ok(sql.includes(part),part)
})
test('new sale UI does not separately reserve stock or write finance',()=>{
 const block=page.slice(page.indexOf('const doCompleteSale'),page.indexOf('const handleDeleteSale'))
 assert.ok(block.includes('saleRequestRef.current.id'))
 assert.ok(!block.includes('adjustInventoryQuantity('))
 assert.ok(!block.includes('writeSaleFinance('))
})
