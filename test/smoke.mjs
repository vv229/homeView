import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'

const base = new URL(process.env.TEST_BASE_URL ?? 'http://localhost:3000')
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname), 'Use a disposable local database only.')
assert(process.env.DEMO_USERNAME && process.env.DEMO_PASSWORD, 'Initialize the test data with --demo first.')
const clients = { anonymous:'', demo:'', user:'' }
async function request(path, { as='anonymous', body, expected=200, html=false } = {}) {
  const headers = {}
  if (clients[as]) headers.cookie = clients[as]
  if (body !== undefined) headers['content-type'] = 'application/json'
  const res = await fetch(new URL(path, base), { signal:AbortSignal.timeout(10000), headers, method:body === undefined ? 'GET' : 'POST', body:body === undefined ? undefined : JSON.stringify(body) })
  const raw = await res.text()
  assert.equal(res.status, expected, path + ': ' + raw.slice(0, 220))
  const cookie = res.headers.get('set-cookie')
  if (cookie) clients[as] = cookie.split(';')[0]
  return { data:html ? raw : JSON.parse(raw), res }
}
const api = (action, options) => request('/api/community/' + action,options).then(r => r.data)
for (const [path, title] of [['/','重返艾泽拉斯'],['/announcements','公告'],['/database','数据库'],['/forum','论坛'],['/shop','积分商店'],['/account','我的账户']]) {
  const {data} = await request(path,{html:true})
  assert(data.includes(title), path + ' rendered')
}
for (const path of ['/news','/about','/pricing','/contact']) await request(path,{expected:404,html:true})
const game = await api('game')
assert.equal(game.status.state,'unconfigured')
assert.equal(game.status.online,null)
const home = await api('home')
assert(home.announcements.length && home.featured.length)
const notices = await api('announcements?category=dev')
assert(notices.items.length && notices.items.every(item => item.category === 'dev'))
assert((await api('announcement?slug=welcome')).body)
await api('post',{body:{},expected:401})
await api('redeem',{body:{},expected:401})
await api('login',{body:{username:process.env.DEMO_USERNAME,password:randomUUID()},expected:401})
const demo = await request('/api/community/login',{as:'demo',body:{username:process.env.DEMO_USERNAME,password:process.env.DEMO_PASSWORD}})
assert.match(demo.res.headers.get('set-cookie'), /httponly/i)
const account = await api('account',{as:'demo'})
assert.equal(account.balance,200,'Use a fresh test database.')
const loggedHTML = await request('/account',{as:'demo',html:true})
assert(loggedHTML.data.includes(account.user.display_name) && loggedHTML.data.includes('退出登录'))
assert.match(loggedHTML.res.headers.get('cache-control'), /no-store/)
const shop = await api('shop',{as:'demo'})
const product = shop.products.find(p => p.cost <= 200 && p.stock > 1)
assert(product)
const redeemBody = {id:product.id,requestKey:randomUUID()}
const [a,b] = await Promise.all([api('redeem',{as:'demo',body:redeemBody}),api('redeem',{as:'demo',body:redeemBody})])
assert.equal(a.id,b.id)
const after = await api('shop',{as:'demo'})
assert.equal(after.balance,200 - product.cost)
assert.equal(after.products.find(p => p.id === product.id).stock,product.stock - 1)
assert.equal(after.orders.length,1)
assert((await api('account',{as:'demo'})).records.some(record => record.delta === -product.cost))
const username = 'test_' + randomBytes(6).toString('hex')
const password = randomUUID(), nextPassword = randomUUID()
await api('register',{as:'user',body:{username,password}})
await api('register',{as:'user',body:{username,password},expected:409})
await api('redeem',{as:'user',body:{id:product.id,requestKey:randomUUID()},expected:409})
await api('profile',{as:'user',body:{displayName:'验证昵称'}})
const title = '社区测试主题 ' + username
const post = await api('post',{as:'user',body:{category:'feedback',title,body:'自动化验证：仅写入隔离的测试数据。'}})
await api('reply',{as:'user',body:{id:post.id,body:'测试回复。'}})
const thread = await api('post?id=' + post.id)
assert.equal(thread.item.title,title)
assert.equal(thread.replies[0].author,'验证昵称')
assert((await api('forum?category=feedback')).items.some(item => item.id === post.id))
await api('password',{as:'user',body:{current:password,password:nextPassword}})
assert.equal((await api('account',{as:'user'})).user,null)
await api('login',{as:'user',body:{username,password},expected:401})
await api('login',{as:'user',body:{username,password:nextPassword}})
await api('logout',{as:'user',body:{}})
assert.equal((await api('account',{as:'user'})).user,null)
console.log('PASS: SSR routes, announcement filters, forum writes, account security, stock and balance, concurrent idempotency.')
