import { esc, money, readCompany, logoUrl, docStyles, toolbarHtml, openPrintWindow } from '@/lib/printTheme'

type Repair = {id:string; repairCode?:string; brand:string; model:string; issue:string; cost:number; paid:number; remaining:number; createdAt?:string}

// CODE128-B: standart sembol genişlikleri (1–4 modül), çevrimdışı oluşturulur.
const patterns = ["212222","222122","222221","121223","121322","131222","122213","122312","132212","221213","221312","231212","112232","122132","122231","113222","123122","123221","223211","221132","221231","213212","223112","312131","311222","321122","321221","312212","322112","322211","212123","212321","232121","111323","131123","131321","112313","132113","132311","211313","231113","231311","112133","112331","132131","113123","113321","133121","313121","211331","231131","213113","213311","213131","311123","311321","331121","312113","312311","332111","314111","221411","431111","111224","111422","121124","121421","141122","141221","112214","112412","122114","122411","142112","142211","241211","221114","413111","241112","134111","111242","121142","121241","114212","124112","124211","411212","421112","421211","212141","214121","412121","111143","111341","131141","114113","114311","411113","411311","113141","114131","311141","411131","211412","211214","211232","2331112"]

export function thermalServiceBarcode(code:string):string {
  if (!/^[\x20-\x7e]{1,24}$/.test(code)) return ''
  const values = Array.from(code, c => c.charCodeAt(0)-32)
  const check = (104 + values.reduce((sum,v,i)=>sum+v*(i+1),0)) % 103
  const symbols = [104,...values,check,106]
  let x=10
  const bars:string[]=[]
  for (const symbol of symbols) {
    for (const [i,n] of Array.from(patterns[symbol], Number).entries()) {
      if (i%2===0) bars.push(`<rect x="${x}" y="0" width="${n}" height="44" fill="#000"/>`)
      x+=n
    }
  }
  // Her iki yanda 10 modül sessiz alan; insan tarafından okunabilir kod ayrıca yazılır.
  return `<svg xmlns="http://www.w3.org/2000/svg" class="service-barcode" role="img" aria-label="${esc(code)} servis barkodu" viewBox="0 0 ${x+10} 44" preserveAspectRatio="none" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/>${bars.join('')}</svg>`
}

export function buildThermalRepairHtml(r:Repair,width:58|80):string {
  const paper = width===80 ? 80 : 58
  const inner = paper-8
  const company = readCompany()
  const no = r.repairCode || r.id.slice(0,8)
  const row=(label:string,value:string)=>`<div class="receipt-row"><strong>${esc(label)}</strong><span>${esc(value)}</span></div>`
  const toolbar=toolbarHtml().replace('window.close(); setTimeout(function(){ history.back(); }, 150);', `window.close(); setTimeout(function(){ if (!window.closed) window.location.replace('${esc(window.location.origin)}/dashboard/repairs'); }, 150);`)
  const barcode=thermalServiceBarcode(no)
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Servis özeti - ${esc(no)} - ${paper} mm</title><style>
  @page{margin:3mm}
  ${docStyles()}
  body{background:#f1f5f9;color:#000;font:12px/1.4 Arial,sans-serif;padding:0 0 20px}
  .toolbar{flex-wrap:wrap;gap:6px;padding:10px 8px;top:0; padding-top:max(10px,env(safe-area-inset-top));margin-bottom:0}
  .toolbar button{padding:10px 12px;font-size:13px;min-height:44px;white-space:nowrap}
  #iosDocHint{max-width:620px;margin:8px auto!important}
  .receipt{width:${inner}mm;max-width:calc(100% - 16px);margin:12px auto;padding:2mm;background:white;overflow-wrap:anywhere}
  .receipt-header{text-align:center;border-bottom:1px solid #000;padding-bottom:6px;margin-bottom:6px}
  .receipt-header img{display:block;max-width:15mm;height:12mm;object-fit:contain;margin:0 auto 4px}
  .receipt-header h1{font-size:14px;margin:0 0 2px;line-height:1.2}
  .receipt-header p{margin:2px 0;font-size:10px}
  .receipt-row{display:flex;justify-content:space-between;gap:7px;margin:4px 0;align-items:flex-start}
  .receipt-row strong{flex:0 0 33%}
  .receipt-row span{flex:1;min-width:0;text-align:right;white-space:pre-wrap}
  .amounts{border-top:1px dashed #000;border-bottom:1px dashed #000;margin:6px 0;padding:3px 0}
  .barcode-block{text-align:center;margin:8px 0 4px;break-inside:avoid;page-break-inside:avoid}
  .service-barcode{width:100%;height:14mm;display:block;background:#fff}
  .barcode-text{font:700 12px monospace;letter-spacing:.8px;margin-top:4px}
  .receipt-footer{text-align:center;font-size:10px;margin:8px 0 0}
  @media print{html,body{background:#fff;padding:0;margin:0;width:auto;height:auto}.receipt{margin:0;width:${inner}mm;max-width:100%;padding:1mm;box-shadow:none}.no-print{display:none!important} .service-barcode{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
  </style></head><body>
  ${toolbar}
  <main class="receipt" data-share-target="1">
    <header class="receipt-header"><img src="${esc(logoUrl())}" alt="" onerror="this.style.display='none'"><h1>${esc(company.name||'Yeşiltaş Teknoloji')}</h1>${company.phone?`<p>${esc(company.phone)}</p>`:''}<p><b>Servis özeti · ${paper} mm</b></p><p>Mali belge değildir</p></header>
    ${row('Servis no',no)}
    ${r.createdAt?row('Tarih',r.createdAt):''}
    ${row('Cihaz',[r.brand,r.model].filter(Boolean).join(' ')||'-')}
    ${row('Arıza',r.issue||'-')}
    <section class="amounts">${row('Ücret',money(r.cost))}${row('Ödenen',money(r.paid))}${row(r.remaining<0?'Fazla ödeme':'Kalan',money(Math.abs(r.remaining)))}</section>
    <div class="barcode-block">${barcode}<div class="barcode-text">${esc(no)}</div></div>
    <p class="receipt-footer">Taş Gibi Güven</p>
  </main></body></html>`
}

export function printThermalRepair(r:Repair,width:58|80) {
  openPrintWindow(buildThermalRepairHtml(r,width),420,650,-1)
}
