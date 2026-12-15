"use client"
import {useState,useRef} from 'react'
import {supabase} from '@/lib/supabase'
import {appConfirm} from '@/lib/appDialogs'
export default function LandedCostTest(){
 const [id,setId]=useState(''),[busy,setBusy]=useState(false),[result,setResult]=useState(''); const lock=useRef(false)
 const valid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim())
 async function run(){if(lock.current||!valid)return;lock.current=true;setBusy(true);setResult('');try{if(!await appConfirm('Güncel yedek var mı? Seçilen alışta geçici masraf belgesi oluşturulup aynı veritabanı işlemi içinde geri alınacak.'))return;const {data,error}=await supabase.rpc('v94_check_landed_cost',{p_purchase:id.trim()});if(error)throw error;setResult(JSON.stringify(data,null,2))}catch(e){setResult('Test durdu: '+(typeof e==='object'&&e!==null&&'message' in e?String(e.message):String(e)))}finally{lock.current=false;setBusy(false)}}
 return <div className="border-t border-slate-700 pt-3 space-y-2 min-w-0"><h4 className="text-white font-semibold">v94 Masraf belgesi geri alma denetimi</h4><p className="text-sm text-slate-400">Belgesiz tedarikçi alışının UUID kimliğini girin. 60 TL kargo ve 40 TL gümrük denetimi tek işlemde geri alınır. Alış, stok ve kasa kaydı oluşturmaz. Genel test temizliği değildir.</p><input aria-label="Alış UUID" value={id} onChange={e=>{setId(e.target.value);setResult('')}} disabled={busy} className="w-full min-w-0 rounded bg-slate-900 border border-slate-600 p-2 text-white" placeholder="Alış UUID"/><button disabled={!valid||busy} onClick={()=>void run()} className="rounded bg-emerald-700 px-3 py-2 text-white disabled:opacity-50">{busy?'Denetleniyor…':'Geri alınabilir denetimi çalıştır'}</button>{result&&<pre className="whitespace-pre-wrap break-all text-xs text-slate-200" role="status">{result}</pre>}</div>
}
