import { pendingWorldItems } from '../../utils/store-game-data'
import { change, rows, transaction, type Db } from '../../utils/community-db'
import { isCatalogCategory, validShopImage } from '../../../shared/store-catalog'
import { requireUser } from '../../utils/community-auth'

function error(statusCode:number,message:string):never { throw createError({statusCode,data:{message}}) }
function integer(value:unknown,min:number,max:number) {
  if (typeof value!=='number' || !Number.isInteger(value) || value<min || value>max) error(400,'请输入范围内的整数。')
  return value
}
function text(value:unknown,max:number) {
  if(typeof value!=='string' || !value.trim() || value.trim().length>max) error(400,'请填写有效文本。')
  return value.trim()
}
function flag(value:unknown) {
  if(typeof value!=='boolean') error(400,'请选择有效状态。')
  return value
}
function audit(db:Db,admin:number,action:string,target:number,detail:object) {
  return change('INSERT INTO sysadmin_audit (admin_id,action,target_id,detail) VALUES (?,?,?,?)',[admin,action,target,JSON.stringify(detail)],db)
}

export default defineEventHandler(async event=>{
  setResponseHeader(event,'Cache-Control','private, no-store')
  const admin=await requireUser(event)
  if (!(await rows('SELECT slot FROM sysadmin_role WHERE slot=1 AND user_id=?',[admin.id])).length) error(403,'仅 SysAdmin 可访问。')
  const action=getRouterParam(event,'action')
  if(event.method==='GET') {
    if(action==='pending-items') {
      const q=getQuery(event)
      const after=typeof q.after==='string' && /^\d+$/.test(q.after) ? Number(q.after) : 0
      if(!Number.isSafeInteger(after)||after>16777215) error(400,'无效的物品分页参数。')
      const term=typeof q.search==='string' ? q.search.trim().slice(0,80) : ''
      try { return await pendingWorldItems(term,after) }
      catch(e) {
        if(typeof e==='object' && e && 'statusCode' in e) throw e
        error(503,'无法读取游戏物品库，请检查只读连接和物品目录新增授权。')
      }
    }
    if(action==='overview') {
      const q=String(getQuery(event).search ?? '').trim().slice(0,50)
      const filter='%'+q.replace(/[=%_]/g,c=>'='+c)+'%'
      const [users,posts,products,orders]=await Promise.all([
        rows(`SELECT u.id,u.username,u.display_name,u.email_verified_at IS NOT NULL AS verified,u.game_status,u.game_account_id,
          COALESCE(p.balance,0) AS balance FROM users u LEFT JOIN points_accounts p ON p.user_id=u.id
          WHERE u.username LIKE ? ESCAPE '=' OR u.display_name LIKE ? ESCAPE '=' ORDER BY u.id DESC LIMIT 100`,[filter,filter]),
        rows(`SELECT p.id,p.title,COALESCE(u.display_name,'社区运营') AS author,
          h.post_id IS NOT NULL AS hidden FROM forum_posts p LEFT JOIN forum_hidden_posts h ON h.post_id=p.id
          LEFT JOIN users u ON u.id=p.user_id ORDER BY p.id DESC LIMIT 100`),
        rows('SELECT id,sku,name,description,cost,stock,active,game_item_id,game_item_count,game_service,category,catalog_tag,catalog_image,compare_cost,listed_at FROM shop_products ORDER BY id DESC LIMIT 500'),
        rows(`SELECT o.id,o.user_id,o.character_name,o.total_cost,o.state,o.created_at,s.service_code AS game_service
          FROM shop_checkout_orders o LEFT JOIN shop_checkout_services s ON s.order_id=o.id ORDER BY o.id DESC LIMIT 100`),
      ])
      return {users,posts,products,orders}
    }
    error(404,'后台页面不存在。')
  }
  if(event.method!=='POST') error(405,'请求方法不支持。')
  if(!/^application\/json(?:\s*;|$)/i.test(getHeader(event,'content-type') ?? '')) error(415,'仅支持 JSON。')
  const origin=getHeader(event,'origin')
  if(getHeader(event,'sec-fetch-site')==='cross-site' || (origin && origin!==getRequestURL(event).origin)) error(403,'不接受跨站请求。')
  const len=Number(getHeader(event,'content-length'))
  if(!Number.isInteger(len) || len<2 || len>8192) error(400,'请求大小不正确。')
  const input=await readBody<unknown>(event)
  if(!input || typeof input!=='object' || Array.isArray(input)) error(400,'请求格式不正确。')
  const b=input as Record<string,unknown>
  return transaction(async db=>{
    if (!(await rows('SELECT slot FROM sysadmin_role WHERE slot=1 AND user_id=? FOR UPDATE',[admin.id],db)).length) error(403,'仅 SysAdmin 可访问。')
    if(action==='points') {
      const user=integer(b.userId,1,4294967295),delta=integer(b.delta,-1000000,1000000),reason=text(b.reason,150)
      if(!delta) error(400,'积分调整量不能为零。')
      const key=text(b.requestKey,36)
      if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(key)) error(400,'积分调整请求编号无效。')
      const [previous]=await rows<{user_id:number;delta:number;reason:string}>('SELECT user_id,delta,reason FROM sysadmin_points_keys WHERE admin_id=? AND request_key=?',[admin.id,key],db)
      if(previous) {
        if(previous.user_id!==user || previous.delta!==delta || previous.reason!==reason) error(409,'此次调整的内容已修改，请重新选择账号后提交。')
        return {ok:true}
      }
      const [holder]=await rows('SELECT id FROM users WHERE id=? AND email_verified_at IS NOT NULL',[user],db)
      if(!holder) error(404,'未找到已验证的账号。')
      const [p]=await rows<{balance:number}>('SELECT balance FROM points_accounts WHERE user_id=? FOR UPDATE',[user],db)
      if(!p) error(404,'积分账号不存在。')
      const balance=p.balance+delta
      if(balance<0 || balance>4294967295) error(409,'积分余额超出有效范围。')
      await change('UPDATE points_accounts SET balance=? WHERE user_id=?',[balance,user],db)
      await change('INSERT INTO points_records (user_id,delta,reason) VALUES (?,?,?)',[user,delta,'管理员：'+reason],db)
      await change('INSERT INTO sysadmin_points_keys (admin_id,request_key,user_id,delta,reason) VALUES (?,?,?,?,?)',[admin.id,key,user,delta,reason],db)
      await audit(db,admin.id,'points',user,{delta,reason,balance})
    } else if(action==='post') {
      const id=integer(b.id,1,4294967295),hidden=flag(b.hidden),reason=text(b.reason,150)
      if(!(await rows('SELECT id FROM forum_posts WHERE id=? FOR UPDATE',[id],db)).length) error(404,'帖子不存在。')
      if(hidden) await change('INSERT IGNORE INTO forum_hidden_posts (post_id,admin_id) VALUES (?,?)',[id,admin.id],db)
      else await change('DELETE FROM forum_hidden_posts WHERE post_id=?',[id],db)
      await audit(db,admin.id,hidden?'forum_hide':'forum_restore',id,{reason})
    } else if(action==='product') {
      const sku=text(b.sku,50),name=text(b.name,100),desc=text(b.description,240)
      if(!/^[a-zA-Z0-9_-]+$/.test(sku)) error(400,'SKU 仅允许字母、数字、下划线或连字符。')
      const cost=integer(b.cost,1,100000000),stock=integer(b.stock,0,100000000)
      const active=Number(flag(b.active)),item=integer(b.game_item_id,1,4294967295),count=integer(b.game_item_count,1,1000)
      const category=b.category ?? 'other'
      if(!isCatalogCategory(category)) error(400,'请选择有效商品分类。')
      const tag=b.catalog_tag===undefined || b.catalog_tag==='' ? '' : text(b.catalog_tag,40)
      const picture=b.catalog_image===undefined || b.catalog_image==='' ? '' : text(b.catalog_image,240)
      if(picture && !validShopImage(picture)) error(400,'图片路径需为 /shop-art/ 下的 PNG、JPG、WebP 或 AVIF 文件。')
      const compare=b.compare_cost===undefined || b.compare_cost===null || b.compare_cost==='' ? 0 : integer(b.compare_cost,cost+1,100000000)
      const values=[sku,name,desc,cost,stock,item,count,category,tag,picture,compare]
      const id=b.id===null || b.id===undefined ? null : integer(b.id,1,4294967295)
      if(id===null && b.fromPending===true && (await rows('SELECT id FROM shop_products WHERE game_item_id=? LIMIT 1',[item],db)).length) {
        error(409,'这个游戏物品已经登记，去「商品管理」编辑已有商品。')
      }
      let target:number
      try {
        if(id!==null) {
          const [product]=await rows<{game_service:string|null}>('SELECT game_service FROM shop_products WHERE id=? FOR UPDATE',[id],db)
          if(!product) error(404,'商品不存在。')
          if(product.game_service) error(400,'原生角色服务是固定商品，可管理上下架，但不能改为游戏物品。')
          await change('UPDATE shop_products SET sku=?,name=?,description=?,cost=?,stock=?,game_item_id=?,game_item_count=?,category=?,catalog_tag=?,catalog_image=?,compare_cost=NULLIF(?,0),listed_at=IF(?=TRUE AND active=FALSE,UTC_TIMESTAMP(),listed_at),active=? WHERE id=?',[...values,active,active,id],db)
          target=id
        } else {
          target=(await change('INSERT INTO shop_products (sku,name,description,cost,stock,game_item_id,game_item_count,category,catalog_tag,catalog_image,compare_cost,active) VALUES (?,?,?,?,?,?,?,?,?,?,NULLIF(?,0),?)',[...values,active],db)).insertId
        }
      } catch(e) {
        if((e as {code?:string}).code==='ER_DUP_ENTRY') error(409,'SKU 已存在。')
        throw e
      }
      await audit(db,admin.id,id===null?'product_create':'product_update',target,{sku,cost,stock,active,item,count,category,tag,picture,compare})
    } else if(action==='product-active') {
      const id=integer(b.id,1,4294967295),active=Number(flag(b.active))
      const [p]=await rows<{game_item_id:number|null;game_service:string|null}>('SELECT game_item_id,game_service FROM shop_products WHERE id=? FOR UPDATE',[id],db)
      if(!p) error(404,'商品不存在。')
      if(active && !p.game_item_id && !p.game_service) error(409,'该商品未配置游戏物品。')
      await change('UPDATE shop_products SET listed_at=IF(?=TRUE AND active=FALSE,UTC_TIMESTAMP(),listed_at), active=? WHERE id=?',[active,active,id],db)
      await audit(db,admin.id,active?'product_enable':'product_disable',id,{})
    } else error(404,'后台请求不存在。')
    return {ok:true}
  })
})
