// Dış kaynak kayıtları yalnız inceleme kuyruğudur. Kaynak kalitesi ve vergi asla varsayılmaz.
export const sources103 = [
 {id:'alpatel-screen',name:'Alpatel',url:'https://www.alpatel.com.tr/iphone-ekran-ve-on-cam-degisimi-fiyat-listesi/',kind:'repair',region:'other',columns:[['ön cam değişimi','ignore',''],['a kalite ekran','screen','A kalite / muadil (OLED türü belirsiz)'],['orijinal ekran','screen','Orijinal (kaynak beyanı)']]},
 {id:'alpatel-battery',name:'Alpatel',url:'https://www.alpatel.com.tr/iphone-batarya-pil-degisimi-fiyat-listesi/',kind:'repair',region:'other',columns:[['batarya değişim fiyatı','battery','Kalite belirtilmemiş']]},
 {id:'egemek-iphone',name:'Egemek',url:'https://egemek.com.tr/iphone-servis-ucretleri/',kind:'authorized',region:'other',columns:[['ekran değişimi','screen','Yetkili servis referansı'],['pil değişimi','battery','Yetkili servis referansı'],['cihaz değişimi','ignore','']]}
] as const
export type Source103=(typeof sources103)[number]
export type RawPrice103={source_id:string;source_name:string;source_url:string;kind:string;region:string;model:string;model_key:string;service:'screen'|'battery';quality_label:string;price_try:number;observed_on:string}
export const modelKey103=(s:string)=>s.normalize('NFKC').toLocaleLowerCase('tr-TR').replace(/ı/g,'i').replace(/^apple\s+/,'').replace(/\s+/g,' ').trim()
function decode(s:string){return s.replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160|#xA0);/gi,' ').replace(/&amp;/gi,'&').replace(/&#(\d{1,6});/g,(_,n)=>{const v=Number(n);return v>0&&v<=0x10ffff?String.fromCodePoint(v):''}).replace(/&#x([0-9a-f]{1,6});/gi,(_,n)=>{const v=parseInt(n,16);return v>0&&v<=0x10ffff?String.fromCodePoint(v):''}).replace(/\s+/g,' ').trim()}
const norm=(s:string)=>s.toLocaleLowerCase('tr-TR').replace(/ı/g,'i').replace(/\s+/g,' ').trim()
export function parseTRY103(value:string):number|null{
 const s=value.trim().replace(/\u00a0/g,' ')
 // Yalnız para birimi açık ve tek değer olan hücre; aralık, 'itibaren', USD, Sorunuz atlanır.
 const m=s.match(/^(?:₺\s*)?((?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?)\s*(TL|₺)?$/i)
 if(!m||(!s.startsWith('₺')&&!m[2])||(s.startsWith('₺')&&m[2]))return null
 const n=Number(m[1].replace(/\./g,'').replace(',','.'))
 return Number.isFinite(n)&&n>0&&n<=999999999?n:null
}
export function parseSource103(html:string,source:Source103,today:string):RawPrice103[]{
 // Sabit izinli tablolardan katı başlık/kolon eşleşmesi; değişen şemada veri üretmez.
 const clean=html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'')
 const matches:RawPrice103[][]=[]
 for(const table of Array.from(clean.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table\s*>/gi))){
  const rows=Array.from(table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)).map(r=>Array.from(r[1].matchAll(/<(th|td)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi)).map(c=>({text:decode(c[3]),spanned:/\b(?:colspan|rowspan)\s*=/i.test(c[2])})))
  const header=rows.findIndex(r=>r.length===1+source.columns.length&&!r.some(c=>c.spanned)&&norm(r[0].text)==='iphone modeli'&&source.columns.every((col,i)=>{const t=norm(r[i+1].text),h=norm(col[0]);return t===h||t.startsWith(h+' (')}))
  if(header<0)continue
  const out:RawPrice103[]=[]
  const keys=new Set<string>()
  for(const r of rows.slice(header+1)){
   if(r.length!==source.columns.length+1||r.some(c=>c.spanned))continue
   const model=r[0].text,key=modelKey103(model)
   if(!/^iphone (?:\d{1,2}(?:s|c|e)?(?: (?:pro max|pro|plus|mini|air))?|x[rs]?(?: max)?|se(?:\s*\([1-3]\.\s*nesil\))?|air|duo)$/.test(key))continue
   source.columns.forEach((c,i)=>{if(c[1]==='ignore')return;const p=parseTRY103(r[i+1].text);if(p===null)return
    const k=[key,c[1],c[2]].join('|');if(keys.has(k))throw Error('Tekrarlanan model/kalite; tablo belirsiz.');keys.add(k)
    out.push({source_id:source.id,source_name:source.name,source_url:source.url,kind:source.kind,region:source.region,model,model_key:key,service:c[1],quality_label:c[2],price_try:p,observed_on:today})
   })
  }
  if(out.length)matches.push(out)
 }
 if(matches.length!==1||matches[0].length>250)throw Error('Beklenen tekil fiyat tablosu bulunamadı veya şema değişti.')
 return matches[0]
}
export function latestPrices103(rows:RawPrice103[]){
 const groups=new Map<string,RawPrice103[]>()
 for(const r of rows){const k=[r.source_id,r.model_key,r.service,r.quality_label].join('|');const a=groups.get(k)||[];a.push(r);groups.set(k,a)}
 return Array.from(groups.values()).map(a=>{a.sort((x,y)=>y.observed_on.localeCompare(x.observed_on));return {current:a[0],previous:a.find(r=>r.observed_on<a[0].observed_on)??null}}).sort((a,b)=>a.current.source_name.localeCompare(b.current.source_name,'tr'))
}
// Muhafazakâr robots kontrolü: herhangi bir grubun yasakladığı yol engellenir; belirsiz Crawl-delay uygulanmaz.
export function robotsAllows103(txt:string,path:string):boolean{
 for(const raw of txt.split(/\r?\n/)){const line=raw.split('#')[0].trim();if(/^crawl-delay\s*:/i.test(line)&&Number(line.split(':')[1])>0)return false;if(!/^disallow\s*:/i.test(line))continue;const rule=line.slice(line.indexOf(':')+1).trim();if(!rule)continue
  const end=rule.endsWith('$');const base=end?rule.slice(0,-1):rule;const pattern=base.split('*').map(s=>s.replace(/[.*+?^{}()|[\]\\]/g,'\\$&')).join('.*')
  if(new RegExp('^'+pattern+(end?'$':'')).test(path))return false
 }
 return true
}
