export const memory={claims:new Map<string,any>(), candidates:[] as any[], calls:0}
export function reset(){memory.claims.clear();memory.candidates.length=0;memory.calls=0}
export function getSupabaseAdmin(){
 memory.calls++
 return {from(table:string){
  if(table==='qq103_source_runs')return {
    insert(row:any){return {select(){return {async single(){const key=row.source_id+'|'+row.observed_on;if(memory.claims.has(key))return {error:{code:'23505'},data:null};memory.claims.set(key,row);return {data:{source_id:row.source_id},error:null}}}}}},
    update(patch:any){return {eq(_:string,source:string){return {async eq(_:string,day:string){Object.assign(memory.claims.get(source+'|'+day),patch);return {error:null}}}}}}
  }
  if(table==='qq103_source_candidates')return {async insert(rows:any[]){memory.candidates.push(...rows);return {error:null}}}
  throw Error('Forbidden table: '+table)
 }}
}
