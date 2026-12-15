export const catalogCategories = [
  {key:'mount', label:'坐骑', mark:'✦', color:'#f6c86f'},
  {key:'consumable', label:'消耗品', mark:'✧', color:'#74caff'},
  {key:'service', label:'服务', mark:'✷', color:'#70ddcb'},
  {key:'heirloom', label:'传家宝', mark:'✸', color:'#baa0ff'},
  {key:'container', label:'容器', mark:'◆', color:'#78e1ac'},
  {key:'equipment', label:'装备', mark:'✦', color:'#9ebdff'},
  {key:'other', label:'其他', mark:'◇', color:'#8eb0c6'},
] as const
export type CatalogCategory = typeof catalogCategories[number]['key']
export function catalogCategory(key:unknown) {
  return catalogCategories.find(item=>item.key===key) ?? catalogCategories[catalogCategories.length-1]!
}
export function isCatalogCategory(value:unknown):value is CatalogCategory {
  return catalogCategories.some(c=>c.key===value)
}
export function validShopImage(value:unknown):value is string {
  return typeof value==='string' && value.length<=240 &&
    /^\/shop-art\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:png|jpe?g|webp|avif)$/i.test(value)
}
