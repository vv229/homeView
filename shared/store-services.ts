export const storeServices = {
  customize:{command:'customize',name:'角色外观重置',flag:8,price:50,compare:100},
  race:{command:'changerace',name:'改变角色种族',flag:128,price:75,compare:150},
  faction:{command:'changefaction',name:'改变角色阵营',flag:64,price:100,compare:200},
  rename:{command:'rename',name:'改变角色名字',flag:1,price:50,compare:100},
} as const
export type StoreService=keyof typeof storeServices
export const serviceFlags=1|8|64|128
export function isStoreService(value:unknown):value is StoreService {
  return typeof value==='string' && Object.hasOwn(storeServices,value)
}
