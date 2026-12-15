import { rows } from '../../utils/community-db'
import { itemTooltip } from '../../utils/item-tooltip'
import { getRequestIP } from 'h3'

// Anonymous catalog only; bounded in-process limits. Do not trust client XFF.
const clients=new Map<string,{since:number;count:number}>()
let total={since:0,count:0}
export default defineEventHandler(async event=>{
  const id=getRouterParam(event,'id')??''
  if(!/^\d{1,10}$/.test(id) || Number(id)<1 || Number(id)>4294967295)
    throw createError({statusCode:404,statusMessage:'Product not found'})
  const now=Date.now(), ip=getRequestIP(event)||'local'
  if(now-total.since>=10000) total={since:now,count:0}
  let client=clients.get(ip)
  if(!client || now-client.since>=10000) {
    if(clients.size>=1000) clients.delete(clients.keys().next().value!)
    client={since:now,count:0};clients.set(ip,client)
  }
  if(client.count>=25 || total.count>=100) {
    setResponseHeader(event,'Retry-After',10)
    throw createError({statusCode:429,statusMessage:'Tooltip request limit'})
  }
  client.count++;total.count++
  const [product]=await rows<{game_item_id:number|null}>('SELECT game_item_id FROM shop_products WHERE id=? AND active=TRUE LIMIT 1',[Number(id)])
  if(!product) throw createError({statusCode:404,statusMessage:'Product not found'})
  const item=product.game_item_id && product.game_item_id<=16777215 ? await itemTooltip(product.game_item_id) : null
  setResponseHeader(event,'Cache-Control',item?'public, max-age=60':'no-store')
  return {item}
})
