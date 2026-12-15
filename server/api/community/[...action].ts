import type { H3Event } from 'h3'

function fail(code: number, message: string): never {
  throw createError({ statusCode: code, data: { message } })
}
function field(v: unknown, min: number, max: number, label: string, trim = true): string {
  const value = typeof v === 'string' ? (trim ? v.trim() : v) : ''
  if (value.length < min || value.length > max) fail(400, label + '需为 ' + min + '–' + max + ' 个字符。')
  return value
}
function numeric(v: unknown): number {
  const n = typeof v === 'number' || typeof v === 'string' ? Number(v) : 0
  if (!Number.isSafeInteger(n) || n < 1 || n > 4294967295) fail(400, '编号不正确。')
  return n
}
function pagination(event: H3Event) {
  const page = Math.min(1000, numeric(getQuery(event).page || 1))
  return { page, offset: (page - 1) * 20 }
}
async function payload(event: H3Event) {
  if (!/^application\/json(?:\s*;|$)/i.test(getHeader(event, 'content-type') ?? '')) fail(415, '请以 JSON 提交。')
  if (getHeader(event, 'sec-fetch-site') === 'cross-site') fail(403, '不接受跨站请求。')
  const length = Number(getHeader(event, 'content-length'))
  if (!Number.isInteger(length) || length < 2 || length > 65536) fail(400, '请求内容为空或过长。')
  const body = await readBody<unknown>(event)
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, '请求内容不正确。')
  return body as Record<string, unknown>
}
const announcementColumns = 'id,slug,category,title,summary,published_at'
const posts = `SELECT p.id,p.title,p.featured,p.created_at,c.slug AS category,c.name AS category_name,
 COALESCE(u.display_name,'社区运营') AS author,
 (SELECT COUNT(*) FROM forum_replies r WHERE r.post_id=p.id) AS replies
 FROM forum_posts p JOIN forum_categories c ON c.id=p.category_id LEFT JOIN users u ON u.id=p.user_id LEFT JOIN forum_hidden_posts hp ON hp.post_id=p.id WHERE hp.post_id IS NULL`

async function read(event: H3Event, action: string) {
  const q = getQuery(event)
  if (action === 'game') return getGameDirectory()
  if (action === 'armory') {
    const name = typeof q.name==='string' ? q.name.trim().slice(0,12) : ''
    return getArmory(name,q.guid === undefined ? null : numeric(q.guid))
  }
  if (action === 'home') {
    const [announcements, featured, game] = await Promise.all([
      rows('SELECT ' + announcementColumns + ' FROM announcements WHERE published_at<=UTC_TIMESTAMP() ORDER BY published_at DESC,id DESC LIMIT 4'),
      rows(posts + ' AND p.featured=TRUE ORDER BY p.created_at DESC,p.id DESC LIMIT 4'),
      getGameDirectory(),
    ])
    return { announcements, featured, game }
  }
  if (action === 'announcements') {
    const { page, offset } = pagination(event)
    const category = typeof q.category === 'string' ? q.category : ''
    if (category && !['update','maintenance','dev','ban'].includes(category)) fail(400, '公告分类不存在。')
    const items = await rows('SELECT ' + announcementColumns + ' FROM announcements WHERE published_at<=UTC_TIMESTAMP()' + (category ? ' AND category=?' : '') + ' ORDER BY published_at DESC,id DESC LIMIT 21 OFFSET ' + offset, category ? [category] : [])
    return { items: items.slice(0,20), next: items.length > 20, page }
  }
  if (action === 'announcement') {
    const slug = field(q.slug, 1, 80, '公告编号')
    const [item] = await rows('SELECT ' + announcementColumns + ',body FROM announcements WHERE slug=? AND published_at<=UTC_TIMESTAMP()', [slug])
    if (!item) fail(404, '公告不存在。')
    return item
  }
  if (action === 'forum') {
    const { page, offset } = pagination(event)
    const category = typeof q.category === 'string' ? q.category : ''
    if (category.length > 40) fail(400, '论坛分类不正确。')
    const [categories, items] = await Promise.all([
      rows('SELECT slug,name,description FROM forum_categories ORDER BY sort_order,id'),
      rows(posts + (category ? ' AND c.slug=?' : '') + ' ORDER BY p.featured DESC,p.created_at DESC,p.id DESC LIMIT 21 OFFSET ' + offset, category ? [category] : []),
    ])
    return { categories, items: items.slice(0,20), next: items.length > 20, page }
  }
  if (action === 'post') {
    const id = numeric(q.id)
    const { page, offset } = pagination(event)
    const [[item], replies] = await Promise.all([
      rows(posts.replace('SELECT p.id', 'SELECT p.body,p.id') + ' AND p.id=?', [id]),
      rows('SELECT r.id,r.body,r.created_at,u.display_name AS author FROM forum_replies r JOIN users u ON u.id=r.user_id WHERE r.post_id=? ORDER BY r.id LIMIT 21 OFFSET ' + offset, [id]),
    ])
    if (!item) fail(404, '帖子不存在。')
    return { item, replies: replies.slice(0,20), next: replies.length > 20, page }
  }
  if (action === 'shop') {
    const products = await rows('SELECT id,name,description,cost,stock FROM shop_products WHERE active=TRUE ORDER BY id LIMIT 100')
    const user = await sessionUser(event)
    if (!user) return { products, user: null, balance: null, orders: [] }
    const [[account], orders] = await Promise.all([
      rows<{ balance: number }>('SELECT balance FROM points_accounts WHERE user_id=?',[user.id]),
      rows('SELECT id,product_name,cost,created_at FROM shop_orders WHERE user_id=? ORDER BY id DESC LIMIT 30',[user.id]),
    ])
    return { products, user, balance: account?.balance ?? 0, orders }
  }
  if (action === 'account') {
    const user = await sessionUser(event)
    if (!user) return { user: null, balance: 0, records: [], characters: [], gameProvisioningConfigured:gameProvisionConfigured() }
    const [[account], records, characters] = await Promise.all([
      rows<{ balance: number }>('SELECT balance FROM points_accounts WHERE user_id=?',[user.id]),
      rows('SELECT id,delta,reason,created_at FROM points_records WHERE user_id=? ORDER BY id DESC LIMIT 30',[user.id]),
      rows('SELECT id,realm,character_name FROM user_characters WHERE user_id=? ORDER BY id',[user.id]),
    ])
    return { user, balance: account?.balance ?? 0, records, characters, gameProvisioningConfigured:gameProvisionConfigured() }
  }
  fail(404, '找不到此接口。')
}
async function write(event: H3Event, action: string) {
  const b = await payload(event)
  if (action === 'register') {
    const username = field(b.username,3,32,'用户名').toLowerCase()
    if (!/^[a-z0-9_]{3,32}$/.test(username)) fail(400,'用户名仅支持字母、数字和下划线。')
    return startRegistration(event,normalizeEmail(field(b.email,3,254,'邮箱')),username,field(b.password,10,128,'密码',false))
  }
  if (action === 'verify-email') return confirmRegistration(event,field(b.token,64,64,'验证码',false),field(b.password,1,128,'社区密码',false),
    b.gamePassword==null || b.gamePassword==='' ? undefined : field(b.gamePassword,1,16,'游戏密码',false))
  if (action === 'login') {
    const identifier = field(b.identifier ?? b.username,3,254,'邮箱或用户名').toLowerCase()
    const password = field(b.password,1,128,'密码',false)
    await authLimit(event,'login',25)
    const column = identifier.includes('@') ? 'email' : 'username'
    const [user] = await rows<{id:number; password_hash:string; email:string|null; email_verified_at:Date|null}>('SELECT id,password_hash,email,email_verified_at FROM users WHERE ' + column + '=?',[identifier])
    if (!await passwordMatches(password,user?.password_hash) || !user) fail(401,'邮箱、用户名或密码不正确。')
    if (user.email && !user.email_verified_at) fail(403,'请先点击验证邮件中的链接完成注册。')
    await startSession(event,user.id)
    return { ok:true }
  }
  if (action === 'logout') { await endSession(event); return { ok:true } }
  if (!['profile','password','post','reply','redeem','unlink','provision-game'].includes(action)) fail(404,'找不到此接口。')
  const user = await requireUser(event)
  if (action === 'provision-game') {
    const password=field(b.current,1,128,'当前社区密码',false)
    const gamePassword=b.gamePassword==null || b.gamePassword==='' ? password : field(b.gamePassword,1,16,'游戏密码',false)
    return provisionActivatedUser(event,user.id,password,gamePassword)
  }
  if (action === 'profile') {
    const name = field(b.displayName,2,40,'昵称')
    await change('UPDATE users SET display_name=? WHERE id=?',[name,user.id])
  } else if (action === 'password') {
    const current = field(b.current,1,128,'当前密码',false)
    const next = field(b.password,10,128,'新密码',false)
    await authLimit(event, 'password:' + user.id, 12)
    const [item] = await rows<{ password_hash:string }>('SELECT password_hash FROM users WHERE id=?',[user.id])
    if (!await passwordMatches(current,item?.password_hash)) fail(401,'当前密码不正确。')
    const hash = await passwordHash(next)
    await transaction(async db => {
      const result = await change('UPDATE users SET password_hash=? WHERE id=? AND password_hash=?',[hash,user.id,item.password_hash],db)
      if (!result.affectedRows) fail(409,'密码已更改，请重新登录。')
      await change('DELETE FROM sessions WHERE user_id=?',[user.id],db)
    })
    await endSession(event)
  } else if (action === 'post') {
    const category = field(b.category,1,40,'论坛分类')
    const title = field(b.title,4,120,'标题')
    const body = field(b.body,8,8000,'正文')
    const [c] = await rows<{ id:number }>('SELECT id FROM forum_categories WHERE slug=?',[category])
    if (!c) fail(400,'论坛分类不存在。')
    await authLimit(event,'post:' + user.id,12)
    const result = await change('INSERT INTO forum_posts (category_id,user_id,title,body) VALUES (?,?,?,?)',[c.id,user.id,title,body])
    return { id:result.insertId }
  } else if (action === 'reply') {
    const id = numeric(b.id), body = field(b.body,2,4000,'回复')
    await authLimit(event,'reply:' + user.id,30)
    const result = await change('INSERT INTO forum_replies (post_id,user_id,body) SELECT id,?,? FROM forum_posts WHERE id=? AND NOT EXISTS (SELECT 1 FROM forum_hidden_posts WHERE post_id=forum_posts.id)',[user.id,body,id])
    if (!result.affectedRows) fail(404,'帖子不存在。')
  } else if (action === 'unlink') {
    const result = await change('DELETE FROM user_characters WHERE id=? AND user_id=?',[numeric(b.id),user.id])
    if (!result.affectedRows) fail(404,'未找到该角色关联。')
  } else if (action === 'redeem') {
    const productId = numeric(b.id)
    const key = field(b.requestKey,36,36,'请求编号')
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(key)) fail(400,'请求编号不正确。')
    return transaction(async db => {
      const [account] = await rows<{ balance:number }>('SELECT balance FROM points_accounts WHERE user_id=? FOR UPDATE',[user.id],db)
      if (!account) fail(409,'积分账户尚未开通。')
      const [existing] = await rows<{id:number; product_id:number}>('SELECT id,product_id FROM shop_orders WHERE user_id=? AND request_key=?',[user.id,key],db)
      if (existing) {
        if (existing.product_id !== productId) fail(409,'该请求已用于其他商品。')
        return { ok:true, id:existing.id }
      }
      const [item] = await rows<{ name:string; cost:number; stock:number }>('SELECT name,cost,stock FROM shop_products WHERE id=? AND active=TRUE AND game_item_id IS NULL FOR UPDATE',[productId],db)
      if (!item || item.stock < 1) fail(409,'商品已下架或兑换完毕。')
      if (account.balance < item.cost) fail(409,'积分不足。')
      await change('UPDATE points_accounts SET balance=balance-? WHERE user_id=?',[item.cost,user.id],db)
      await change('UPDATE shop_products SET stock=stock-1 WHERE id=?',[productId],db)
      await change('INSERT INTO points_records (user_id,delta,reason) VALUES (?,?,?)',[user.id,-item.cost,'兑换：' + item.name],db)
      const order = await change('INSERT INTO shop_orders (user_id,product_id,product_name,cost,request_key) VALUES (?,?,?,?,?)',[user.id,productId,item.name,item.cost,key],db)
      return { ok:true,id:order.insertId }
    })
  }
  return { ok:true }
}
export default defineEventHandler(async event => {
  setResponseHeader(event,'Cache-Control','no-store')
  const action = getRouterParam(event,'action') ?? ''
  try {
    if (event.method === 'GET') return await read(event, action)
    if (event.method === 'POST') return await write(event, action)
    setResponseHeader(event,'Allow','GET, POST')
    fail(405,'此请求方法不受支持。')
  } catch (error) {
    if (typeof error === 'object' && error && 'statusCode' in error) throw error
    const code = (error as {code?:string})?.code
    if (['ECONNREFUSED','ETIMEDOUT','ENOTFOUND','ER_ACCESS_DENIED_ERROR','ER_DBACCESS_DENIED_ERROR','ER_BAD_DB_ERROR','ER_NO_SUCH_TABLE'].includes(code ?? '')) fail(503,'社区数据库未连接或未初始化。')
    console.error('[community]', action, code ?? 'unknown error')
    fail(500,'服务暂不可用，请稍后再试。')
  }
})
