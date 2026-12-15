// Tek politika: TL birim maliyeti kuruşa yuvarla, ardından adetle çarp.
export const cents = (value:number) => Math.round(value * 100 + 1e-8)
export const stockLineCents = (unit:number, quantity:number) => cents(unit) * quantity
export const internalBarcode = () => `YT-${crypto.randomUUID().replace(/-/g, '').toUpperCase()}`
