import { cents } from "./stockMoney"
export function inventoryContribution(base:number,extra:number,price:number){
 const cost=(cents(base)+cents(extra))/100
 const contribution=(cents(price)-cents(cost))/100
 return {cost,contribution,markup:cost>0?contribution/cost*100:null,margin:price>0?contribution/price*100:null}
}
