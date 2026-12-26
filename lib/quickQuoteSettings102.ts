import {decimal} from "./quickQuote102.ts"

type NumericField = {label:string;min:number;max:number;digits:number}
export const settingsFields:readonly NumericField[] = [
 {label:"PDF fiyatına USD farkı",min:0,max:100000,digits:4},
 {label:"Ek alış gideri (%)",min:0,max:1000,digits:2},
 {label:"Sabit gider (TL / parça)",min:0,max:1000000,digits:2},
 {label:"Satışa ek oran (%)",min:0,max:1000,digits:2},
 {label:"Yukarı yuvarlama (TL / işlem)",min:.01,max:100000,digits:2}
]
export const ruleFields:readonly NumericField[] = [
 {label:"İşçilik (TL)",min:0,max:1000000,digits:2},
 {label:"Alış maliyetine kâr ekleme (%)",min:0,max:1000,digits:2},
 {label:"Garanti rezervi (%)",min:0,max:100,digits:2}
]
export type FieldValidation = {ok:true;values:number[];errors:string[]} | {ok:false;errors:string[]}
export function validatePricingFields(inputs:readonly string[],fields:readonly NumericField[]):FieldValidation{
 const values:number[]=[]
 const errors=fields.map((f,i)=>{
  const value=inputs[i]
  if(typeof value!=="string"||!value.trim())return "Bu alan zorunludur."
  try{values[i]=decimal(value,f.min,f.max,f.digits);return ""}
  catch{
   if(!/^\d+(?:[.,]\d+)?$/.test(value.trim()))return "Geçerli, negatif olmayan sayı girin."
   if((value.trim().split(/[.,]/)[1]||"").length>f.digits)return "En fazla "+f.digits+" ondalık basamak girin."
   return f.min.toLocaleString("tr-TR")+" – "+f.max.toLocaleString("tr-TR")+" aralığında değer girin."
  }
 })
 return inputs.length===fields.length&&!errors.some(Boolean)?{ok:true,values,errors}:{ok:false,errors}
}
