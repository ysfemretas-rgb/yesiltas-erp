import test from "node:test"
import assert from "node:assert/strict"
import { hasTestRecords } from "../lib/testCleanupState.ts"
test("empty scan disables cleanup",()=>{assert.equal(hasTestRecords(null),false);assert.equal(hasTestRecords({customers:0,tasks:0,deleted:false}),false)})
test("marked records enable cleanup",()=>{assert.equal(hasTestRecords({tasks:1}),true);assert.equal(hasTestRecords({sales:2}),true);assert.equal(hasTestRecords({net:100}),false)})

test("appointment scan enables cleanup",()=>{assert.equal(hasTestRecords({appointments:1}),true);assert.equal(hasTestRecords({appointments:0}),false)})

test("supplier scan enables cleanup",()=>{assert.equal(hasTestRecords({suppliers:1}),true);assert.equal(hasTestRecords({suppliers:0}),false)})

test("asset and consumable counters",()=>{assert.equal(hasTestRecords({fixed_assets:1}),true);assert.equal(hasTestRecords({consumables:1}),true);assert.equal(hasTestRecords({fixed_assets:0,consumables:0}),false)})
