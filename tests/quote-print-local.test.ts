import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {customerMessage} from '../lib/quickQuote102.ts'
const source=fs.readFileSync('fixtures/quick-quotes-page.tsx.txt','utf8')
const fn=source.slice(source.indexOf('function printMessage('),source.indexOf('export default function QuickQuotesPage')).replace('message:string','message')
test('customer print output excludes private numeric amounts and source, preserves Turkish and literal text',()=>{
 const lines:any=[{service:'Batarya değişimi',quality:'Belirtilmemiş',total:650,cost:250,labor:300,profit:62.5,supplier:'PRIVATE_TEDARIKCI_987',rate:50},{service:'Ekran değişimi',quality:'Soft OLED',total:1300,cost:650,labor:450,profit:162.5,marketMedian:12345}]
 const msg=customerMessage('Apple iPhone 6S',lines,'TEST_MÜŞTERİ <b>örnek</b>')
 const elements:any[]=[]
 const win={opener:{},document:{title:'',createElement:(tag:string)=>({tag,textContent:'',remove(){}}),head:{appendChild:(el:any)=>elements.push(el)},body:{appendChild:(el:any)=>elements.push(el)}},focus(){},print(){}}
 vm.runInNewContext(fn+'\nprintMessage(message);',{window:{open:()=>win},location:{origin:'https://local.invalid'},message:msg})
 const body=elements.find(e=>e.tag==='pre')
 assert.equal(body.textContent,msg)
 assert.equal(win.opener,null)
 for(const s of ['Yeşiltaş Teknoloji','TEST_MÜŞTERİ <b>örnek</b>','Batarya değişimi','Ekran değişimi','₺650,00','₺1.300,00','₺1.950,00'])assert.ok(body.textContent.includes(s))
 for(const s of ['PRIVATE_TEDARIKCI_987','12345','₺250,00','₺300,00','₺450,00','₺62,50','₺162,50','Alış maliyeti','Kâr'])assert.ok(!body.textContent.includes(s))
 assert.match(source,/output\(customerMessage\(selectedHistory\.device,selectedHistory\.lines,selectedHistory\.customer\)\)/)
 assert.match(source,/copy\(customerMessage\(selectedHistory\.device,selectedHistory\.lines,selectedHistory\.customer\)\)/)
})
