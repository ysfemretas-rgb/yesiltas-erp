import test from 'node:test'
import assert from 'node:assert/strict'
import {settingsFields,ruleFields,validatePricingFields} from '../lib/quickQuoteSettings102.ts'
const settings=['3,5','0','0','0','50']
const rule=['300','25','5']
test('general valid defaults and Turkish decimal',()=>{assert.deepEqual(validatePricingFields(settings,settingsFields),{ok:true,values:[3.5,0,0,0,50],errors:['','','','','']})})
test('negative, blank, alphabetic and exponent blocked in all general fields',()=>{for(let i=0;i<settings.length;i++)for(const val of ['-1','','abc','1e2','NaN','Infinity','1,2.3']){const x=[...settings];x[i]=val;const res=validatePricingFields(x,settingsFields);assert.equal(res.ok,false);assert.ok(res.errors[i])}})
test('precision and min max for all general fields',()=>{for(const [i,val] of [[0,'3.12345'],[0,'100001'],[1,'1000.01'],[2,'1000000.01'],[3,'1001'],[4,'0'],[4,'0.001'],[4,'100000.01']] as const){const x=[...settings];x[i]=val;assert.equal(validatePricingFields(x,settingsFields).ok,false)}assert.equal(validatePricingFields(['0','1000','1000000','1000','0,01'],settingsFields).ok,true)})
test('valid repair pricing boundary and decimal',()=>{assert.equal(validatePricingFields(['0','1000','100'],ruleFields).ok,true);assert.equal(validatePricingFields(['100,25','25.50','0'],ruleFields).ok,true)})
test('invalid repair pricing rejected per field',()=>{for(let i=0;i<rule.length;i++)for(const v of ['-1','x','','1.234']){const x=[...rule];x[i]=v;const result=validatePricingFields(x,ruleFields);assert.equal(result.ok,false);assert.ok(result.errors[i])}assert.equal(validatePricingFields(['1000001','1001','101'],ruleFields).ok,false)})
test('incomplete or excessive array blocked before update',()=>{assert.equal(validatePricingFields([],settingsFields).ok,false);assert.equal(validatePricingFields([...rule,'4'],ruleFields).ok,false)})
