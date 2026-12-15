import type {H3Event} from 'h3'
import { change, rows, transaction } from '../utils/community-db'
import { requireUser, sessionUser, passwordMatches, authLimit } from '../utils/community-auth'
import { gameProvisionConfigured } from '../utils/ac-provision'
import { bindStoreLegacyIdentity, readStoreIdentity, getStoreCharacters, getStoreItems } from '../utils/store-game-data'
import { sendCheckoutMail } from '../utils/store-soap'

function reject(statusCode:number,message:string):never { throw createError({statusCode,data:{message}}) }
function integer(value:unknown,min:number,max:number) {
  if(typeof value!=='number'||!Number.isSafeInteger(value)||value<min||value>max) reject(400,'编号或数量不正确。')
  return value
}
type Order={id:number;character_guid:number;character_name:string;total_cost:number;state:'pending'|'sending'|'sent'|'review';created_at:string}
type Line={id:number;name:string;cost:number;stock:number;active:boolean;quantity:number;game_item_id:number|null;game_item_count:number}
const cartSql=`SELECT p.id,p.name,p.cost,p.stock,p.active,c.quantity,p.game_item_id,p.game_item_count
  FROM shop_cart c JOIN shop_products p ON p.id=c.product_id WHERE c.user_id=? ORDER BY p.id`
const shippingEnabled=()=>process.env.AC_SHOP_DELIVERY_ENABLED==='true'&&gameProvisionConfigured()
async function read(event:H3Event) {
  const products=await rows('SELECT id,name,description,cost,stock,game_item_id,game_item_count,category,catalog_tag,catalog_image,compare_cost,listed_at FROM shop_products WHERE active=TRUE ORDER BY listed_at DESC,id DESC LIMIT 500')
  const user=await sessionUser(event)
  const common={products,shippingEnabled:shippingEnabled()}
  if(!user) return {...common,user:null,balance:null,cart:[],characters:[],orders:[],gameLinkRequired:false,characterError:null}
  const [[balance],cart,identity,orders]=await Promise.all([
    rows<{balance:number}>('SELECT balance FROM points_accounts WHERE user_id=?',[user.id]),
    rows<Line>(cartSql,[user.id]),readStoreIdentity(user.id),
    rows<Order>('SELECT id,character_name,total_cost,state,created_at FROM shop_checkout_orders WHERE user_id=? ORDER BY id DESC LIMIT 30',[user.id]),
  ])
  const game=await getStoreCharacters(identity).then(characters=>({characters,characterError:null})).catch(()=>({characters:[],characterError:'游戏库角色查询失败，请检查扩展只读授权。'}))
  return {...common,user,balance:balance?.balance??0,cart,orders,...game,gameLinkRequired:identity?.game_status==='created'&&!identity.game_account_id}
}
async function dispatch(userId:number, order:Order) {
  if(order.state!=='pending') return {ok:true,id:order.id,state:order.state}
  const acquired=await change("UPDATE shop_checkout_orders SET state='sending' WHERE id=? AND user_id=? AND state='pending'",[order.id,userId])
  if(!acquired.affectedRows) {
    const [current]=await rows<Order>('SELECT id,state FROM shop_checkout_orders WHERE id=? AND user_id=?',[order.id,userId])
    return {ok:true,id:order.id,state:current?.state??'sending'}
  }
  let sent=false
  try {
    const character=(await getStoreCharacters(await readStoreIdentity(userId),order.character_guid))[0]
    // Compare the canonical game name again immediately before the command.
    if(character?.name===order.character_name && shippingEnabled()) {
      const parcel=await rows<{id:number;count:number}>(`SELECT game_item_id AS id, SUM(quantity * unit_item_count) AS count
        FROM shop_checkout_lines WHERE order_id=? GROUP BY game_item_id ORDER BY game_item_id`,[order.id])
      sent=await sendCheckoutMail(order.id,character.name,parcel.map(item=>({id:item.id,count:Number(item.count)})))
    }
  } catch { /* An uncertain delivery is never automatically repeated or refunded. */ }
  const state=sent?'sent':'review'
  await change("UPDATE shop_checkout_orders SET state=?,sent_at=IF(?='sent',UTC_TIMESTAMP(),NULL) WHERE id=? AND state='sending'",[state,state,order.id])
  return {ok:true,id:order.id,state}
}
async function mutate(event:H3Event) {
  if(getHeader(event,'sec-fetch-site')==='cross-site') reject(403,'不接受跨站请求。')
  if(!/^application\/json(?:\s*;|$)/i.test(getHeader(event,'content-type')||'')) reject(415,'请以 JSON 提交。')
  const size=Number(getHeader(event,'content-length'))
  if(!Number.isSafeInteger(size)||size<2||size>4096) reject(400,'请求内容不正确。')
  const data=await readBody<Record<string,unknown>>(event)
  if(!data||typeof data!=='object'||Array.isArray(data)) reject(400,'请求内容不正确。')
  const user=await requireUser(event)
  if(data.action==='cart') {
    const id=integer(data.id,1,4294967295),quantity=integer(data.quantity,0,12)
    await transaction(async db=>{
      // Serialize all changes to a user's cart with that user's checkout.
      const [a]=await rows<{user_id:number}>('SELECT user_id FROM points_accounts WHERE user_id=? FOR UPDATE',[user.id],db)
      if(!a) reject(409,'积分账户尚未开通。')
      if(!quantity) {await change('DELETE FROM shop_cart WHERE user_id=? AND product_id=?',[user.id,id],db);return}
      const [item]=await rows<{stock:number;game_item_id:number|null}>('SELECT stock,game_item_id FROM shop_products WHERE id=? AND active=TRUE',[id],db)
      if(!item?.game_item_id || item.stock<quantity) reject(409,'该商品已下架或库存不足。')
      const [limit]=await rows<{total:number;old:number}>(`SELECT COUNT(*) AS total,COALESCE(MAX(product_id=?),0) AS old FROM shop_cart WHERE user_id=?`,[id,user.id],db)
      if(Number(limit?.total)>=12&&!limit?.old) reject(409,'购物车最多放 12 种商品。')
      await change('INSERT INTO shop_cart (user_id,product_id,quantity) VALUES (?,?,?) ON DUPLICATE KEY UPDATE quantity=?',[user.id,id,quantity,quantity],db)
    })
    return {ok:true}
  }
  if(data.action==='bind-character') {
    await authLimit(event,'bind-store:'+user.id,8)
    if(typeof data.current!=='string'||!data.current||data.current.length>128) reject(400,'请输入当前社区密码。')
    const [saved]=await rows<{password_hash:string}>('SELECT password_hash FROM users WHERE id=?',[user.id])
    if(!await passwordMatches(data.current,saved?.password_hash)) reject(401,'当前社区密码不正确。')
    await bindStoreLegacyIdentity(user.id)
    return {ok:true}
  }
  if(data.action==='resume-pending') {
    if(!shippingEnabled()) reject(503,'游戏邮件发货未启用。')
    const id=integer(data.id,1,4294967295)
    const [order]=await rows<Order>('SELECT id,character_guid,character_name,total_cost,state FROM shop_checkout_orders WHERE id=? AND user_id=?',[id,user.id])
    if(!order) reject(404,'未找到该兑换订单。')
    return dispatch(user.id,order)
  }
  if(data.action!=='checkout') reject(404,'此操作不存在。')
  const requestKey=data.requestKey
  if(typeof requestKey!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(requestKey)) reject(400,'结算编号不正确。')
  const guid=integer(data.guid,1,4294967295),expected=integer(data.expectedTotal,1,1000000000)
  const [prior]=await rows<Order>('SELECT id,character_guid,character_name,total_cost,state FROM shop_checkout_orders WHERE user_id=? AND request_key=?',[user.id,requestKey])
  if(prior) {
    if(prior.character_guid!==guid || prior.total_cost!==expected) reject(409,'同一结算编号不能用于不同角色或金额。')
    if(!shippingEnabled() && prior.state==='pending') return {ok:true,id:prior.id,state:prior.state}
    return dispatch(user.id,prior)
  }
  if(!shippingEnabled()) reject(503,'游戏邮件发货尚未启用，未扣积分。')
  const character=(await getStoreCharacters(await readStoreIdentity(user.id),guid))[0]
  if(!character||!/^[\p{L}][\p{L}\p{M}]{0,11}$/u.test(character.name)) reject(409,'请选择已验证游戏账号下可接收邮件的角色。')
  const order=await transaction(async db=>{
    const [account]=await rows<{balance:number}>('SELECT balance FROM points_accounts WHERE user_id=? FOR UPDATE',[user.id],db)
    if(!account) reject(409,'积分账户尚未开通。')
    const [existing]=await rows<Order>('SELECT id,character_guid,character_name,total_cost,state FROM shop_checkout_orders WHERE user_id=? AND request_key=?',[user.id,requestKey],db)
    if(existing) {
      if(existing.character_guid!==guid||existing.total_cost!==expected) reject(409,'该结算编号已被使用。')
      return existing
    }
    const cart=await rows<Line>(cartSql+' FOR UPDATE',[user.id],db)
    if(!cart.length) reject(409,'购物车为空。')
    if(cart.length>12||cart.some(i=>!i.active||!i.game_item_id||i.stock<i.quantity||i.quantity<1||i.game_item_count<1)) reject(409,'有商品已下架、无游戏物品或库存不足。请更新购物车。')
    const total=cart.reduce((sum,i)=>sum+i.cost*i.quantity,0)
    if(total!==expected) reject(409,'商品积分价格已变动，请确认新总额。')
    if(account.balance<total) reject(409,'可用积分不足。')
    const counts=new Map<number,number>()
    for(const line of cart) counts.set(line.game_item_id!, (counts.get(line.game_item_id!)??0)+line.quantity*line.game_item_count)
    const items=await getStoreItems([...counts.keys()])
    if(items.length!==counts.size) reject(409,'有游戏物品不存在，未扣积分。')
    let slots=0
    for(const item of items) {
      const count=counts.get(item.id)!
      if(count>12000) reject(409,'该物品数量超过一封邮件的上限。')
      slots+=Math.ceil(count/item.maxStack)
    }
    if(slots>12) reject(409,'超过一封游戏邮件的 12 个附件栏位，请拆成两单。')
    const result=await change('INSERT INTO shop_checkout_orders (user_id,request_key,character_guid,character_name,total_cost) VALUES (?,?,?,?,?)',
      [user.id,requestKey,guid,character.name,total],db)
    for(const line of cart) {
      await change('INSERT INTO shop_checkout_lines VALUES (?,?,?,?,?,?,?)',[result.insertId,line.id,line.name,line.cost,line.quantity,line.game_item_id!,line.game_item_count],db)
      await change('UPDATE shop_products SET stock=stock-? WHERE id=?',[line.quantity,line.id],db)
    }
    await change('UPDATE points_accounts SET balance=balance-? WHERE user_id=?',[total,user.id],db)
    await change('INSERT INTO points_records (user_id,delta,reason) VALUES (?,?,?)',[user.id,-total,'游戏邮件兑换订单 #' + result.insertId],db)
    await change('DELETE FROM shop_cart WHERE user_id=?',[user.id],db)
    return {id:result.insertId,state:'pending' as const,character_guid:guid,character_name:character.name,total_cost:total,created_at:''}
  })
  return dispatch(user.id,order)
}
export default defineEventHandler(async event=>{
  setResponseHeader(event,'Cache-Control','private, no-store')
  if(event.method==='GET') return read(event)
  if(event.method==='POST') return mutate(event)
  setResponseHeader(event,'Allow','GET, POST')
  reject(405,'此请求方法不受支持。')
})
