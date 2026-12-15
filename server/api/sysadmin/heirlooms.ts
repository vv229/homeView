import { createHash } from 'node:crypto'
import { requireUser } from '../../utils/community-auth'
import { rows, change, transaction, type Db } from '../../utils/community-db'
import { readWorldHeirlooms } from '../../utils/store-game-data'

function fail(statusCode:number,message:string):never { throw createError({statusCode,data:{message}}) }
function integer(value:unknown,min:number,max:number) {
  if(typeof value!=='number' || !Number.isSafeInteger(value) || value<min || value>max) fail(400,'请输入范围内的整数。')
  return value
}
async function checkAdmin(id:number,db?:Db) {
  // Same lock as the standard SysAdmin product POST; serializes all admin
  // mapping writers, including concurrent drafts and manual product edits.
  if(!(await rows('SELECT slot FROM sysadmin_role WHERE slot=1 AND user_id=?'+(db?' FOR UPDATE':''),[id],db)).length)
    fail(403,'仅 SysAdmin 可访问。')
}
async function worldItems() {
  try { return await readWorldHeirlooms() }
  catch(e) {
    if(typeof e==='object' && e && 'statusCode' in e) throw e
    fail(503,'无法读取传家宝，请检查游戏库的只读连接和 Quality 列授权。')
  }
}
async function plan(items:Awaited<ReturnType<typeof worldItems>>, db?:Db) {
  const products=await rows<{game_item_id:number|null;sku:string}>(
    "SELECT game_item_id,sku FROM shop_products WHERE game_item_id IS NOT NULL OR sku LIKE 'heirloom-%'",[],db)
  const ids=new Set(products.map(p=>p.game_item_id))
  const skus=new Set(products.map(p=>p.sku.toLowerCase()))
  const result={total:items.length,existing:0,skuConflict:0,items:[] as {id:number;name:string;displayId:number;weapon:boolean}[]}
  for(const item of items) {
    if(ids.has(item.id)) {result.existing++;continue}
    if(skus.has('heirloom-'+item.id)) {result.skuConflict++;continue}
    result.items.push({id:item.id,name:Array.from(item.name?.trim() || '游戏物品 #'+item.id).slice(0,100).join(''),displayId:item.displayId,weapon:item.itemClass===2})
  }
  return {...result,preview:createHash('sha256').update(JSON.stringify(result)).digest('hex')}
}

export default defineEventHandler(async event=>{
  setResponseHeader(event,'Cache-Control','private, no-store')
  const admin=await requireUser(event)
  await checkAdmin(admin.id)
  if(event.method==='GET') return plan(await worldItems())
  if(event.method!=='POST') fail(405,'请求方法不支持。')
  if(!/^application\/json(?:\s*;|$)/i.test(getHeader(event,'content-type') ?? '')) fail(415,'仅支持 JSON。')
  const origin=getHeader(event,'origin')
  if(getHeader(event,'sec-fetch-site')==='cross-site'||(origin&&origin!==getRequestURL(event).origin)) fail(403,'不接受跨站请求。')
  const len=Number(getHeader(event,'content-length'))
  if(!Number.isInteger(len)||len<2||len>2048) fail(400,'请求大小不正确。')
  const data=await readBody<unknown>(event)
  if(!data||typeof data!=='object'||Array.isArray(data)) fail(400,'请求格式不正确。')
  const b=data as Record<string,unknown>
  if(b.mode!=='draft' && b.mode!=='publish') fail(400,'请选择保存草稿或显式上架。')
  const active=b.mode==='publish'
  if(active && b.confirmPublish!==true) fail(400,'批量上架需明确确认。')
  const weaponCost=integer(b.weaponCost,1,100000000), otherCost=integer(b.otherCost,1,100000000)
  const stock=integer(b.stock,active?1:0,100000000)
  const candidates=await worldItems()
  return transaction(async db=>{
    await checkAdmin(admin.id,db)
    const current=await plan(candidates,db)
    // Do not silently publish a different set from the one the admin reviewed.
    if(b.preview!==current.preview) fail(409,'目录已有变化，请重新预览后再提交。')
    for(const item of current.items) {
      await change(`INSERT INTO shop_products
        (sku,name,description,cost,stock,active,game_item_id,game_item_count,category,catalog_tag,catalog_image)
        VALUES (?,?,?,?,?,?,?,1,'heirloom',?,?)`,[
        'heirloom-'+item.id, item.name, '传家宝 · 游戏物品 #'+item.id, item.weapon?weaponCost:otherCost,stock,Number(active),item.id,
        item.weapon?'武器':'',item.displayId>0?'/shop-art/game/'+item.displayId+'.png':''
      ],db)
    }
    if(current.items.length) await change('INSERT INTO sysadmin_audit (admin_id,action,target_id,detail) VALUES (?,?,?,?)',[
      admin.id,active?'heirloom_bulk_publish':'heirloom_bulk_draft',0,
      JSON.stringify({ids:current.items.map(i=>i.id),weaponCost,otherCost,stock})
    ],db)
    return {created:current.items.length,active}
  })
})
