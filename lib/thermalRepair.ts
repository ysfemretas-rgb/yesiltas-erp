import { esc, money, openPrintWindow } from '@/lib/printTheme'
type Repair = {id:string;repairCode?:string;brand:string;model:string;issue:string;cost:number;paid:number;remaining:number}
export function printThermalRepair(r:Repair,width:58|80) {
 const row=(label:string,value:string)=>`<div><b>${esc(label)}:</b> ${esc(value)}</div>`
 const html=`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Servis özeti</title><style>@page{margin:3mm}body{font:12px Arial,sans-serif;width:${width-8}mm;margin:0;overflow-wrap:anywhere}h2{font-size:14px}div{margin:5px 0}@media print{button{display:none}}</style></head><body><button onclick="window.print()">Yazdır</button><h2>Yeşiltaş Teknoloji</h2><p>Servis özeti — mali belge değildir</p>${row('Servis no',r.repairCode||r.id.slice(0,8))}${row('Cihaz',r.brand+' '+r.model)}${row('Arıza',r.issue)}${row('Ücret',money(r.cost))}${row('Ödenen',money(r.paid))}${row(r.remaining<0?'Fazla ödeme':'Kalan',money(Math.abs(r.remaining)))}<p>Taş Gibi Güven</p></body></html>`
 openPrintWindow(html,420,650,-1)
}
