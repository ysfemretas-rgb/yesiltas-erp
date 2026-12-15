export function inventoryContribution(base:number,extra:number,price:number){
 const cost=(Math.round(base*100)+Math.round(extra*100))/100
 const contribution=(Math.round(price*100)-Math.round(cost*100))/100
 return {cost,contribution,markup:cost>0?contribution/cost*100:null,margin:price>0?contribution/price*100:null}
}
