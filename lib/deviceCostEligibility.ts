// Keep the category aliases aligned with supabase-v100-rc5.sql.
export type DeviceCostCandidate = {category:string; purchaseCurrency:string; imei?:string; quantity:number}
export function deviceCostReason(i:DeviceCostCandidate):string|null {
 if (!['İkinci El','Telefon (İkinci El)'].includes(i.category.trim())) return 'Kategori ikinci el telefon değil'
 if (i.purchaseCurrency !== 'TRY') return 'Alış para birimi TL değil'
 if (!i.imei?.trim()) return 'IMEI eksik'
 if (i.quantity !== 0 && i.quantity !== 1) return 'Tekil cihaz stok adedi 0 veya 1 olmalı'
 return null
}
export const eligibleDeviceCost = (i:DeviceCostCandidate) => deviceCostReason(i) === null
