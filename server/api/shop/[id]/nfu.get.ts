import {getRequestIP} from 'h3'
import {rows} from '../../../utils/community-db'
import {getLiveNfuItem} from '../../../utils/nfu-reference'

let windowStart=0,total=0
const clients=new Map<string,number>()
export default defineEventHandler(async event=>{
  setResponseHeader(event,'Cache-Control','no-store')
  const raw=getRouterParam(event,'id')??''
  if(!/^[1-9]\d{0,9}$/.test(raw)||Number(raw)>4294967295)throw createError({statusCode:404})
  const now=Date.now(),ip=getRequestIP(event)||'local'
  if(now-windowStart>=10000){windowStart=now;total=0;clients.clear()}
  const count=clients.get(ip)??0
  if(total>=72||count>=16)throw createError({statusCode:429,statusMessage:'Reference lookup rate limited'})
  total++;clients.set(ip,count+1)
  const [product]=await rows<{game_item_id:number|null;game_service:string|null}>(
    'SELECT game_item_id,game_service FROM shop_products WHERE id=? AND active=TRUE LIMIT 1',[Number(raw)])
  if(!product?.game_item_id||product.game_service)throw createError({statusCode:404})
  return {reference:await getLiveNfuItem(product.game_item_id)}
})
