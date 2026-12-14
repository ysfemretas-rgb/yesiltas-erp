import { supabase } from '@/lib/supabase'
export type DeviceCost = {id:string; product_id:string; imei:string; category:string; amount:number; note:string; created_at:string}
export const costCategories = ['Ekran','Batarya','Yedek Parça','İşçilik','Diğer']
export function parseCost(value:string):number|null {
 const s=value.trim().replace(',','.'); if(!/^\d+(\.\d{1,2})?$/.test(s)) return null
 const n=Number(s); return Number.isFinite(n)&&n>0&&n<=999999999?n:null
}
export function totalDeviceCost(base:number, amounts:number[]):number {return (Math.round(base*100)+amounts.reduce((s,n)=>s+Math.round(n*100),0))/100}
export async function fetchDeviceCosts(productId:string):Promise<DeviceCost[]> {
 const {data,error}=await supabase.from('device_cost_entries').select('*').eq('product_id',productId).order('created_at',{ascending:false}); if(error) throw error; return (data||[]).map(r=>({...r,amount:Number(r.amount)}))
}
export async function addDeviceCost(id:string,productId:string,category:string,amount:number,note:string){
 const {error}=await supabase.rpc('v79_add_device_cost',{p_id:id,p_product:productId,p_category:category,p_amount:amount,p_note:note}); if(error) throw error
}
