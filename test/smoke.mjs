import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import {readFile} from 'node:fs/promises'

const base = new URL(process.env.TEST_BASE_URL ?? 'http://localhost:3000')
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname), 'Use a disposable local database only.')
assert(process.env.DEMO_USERNAME && process.env.DEMO_PASSWORD, 'Initialize the test data with --demo first.')
assert(process.env.TEST_MAIL_FILE && process.env.TEST_SOAP_FILE,'Start the disposable SMTP and SOAP fixtures first.')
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
if(process.env.AC_READ_ENABLED==='true') {
  assert.equal(game.status.state,'connected')
  assert(game.status.online>=1)
  assert(game.players.some(p=>p.name==='FixtureHero'))
  const armory=await api('armory?name=Fixture')
  assert(armory.items.some(p=>p.name==='FixtureHero'))
  const detail=await api('armory?guid=17')
  assert.equal(detail.profile.name,'FixtureHero')
  assert.equal(detail.equipment[0].name,'Fixture Blade')
} else {
  assert.equal(game.status.state,'unconfigured')
  assert.equal(game.status.online,null)
}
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
const nickname = 'test_' + randomBytes(4).toString('hex')
const username = nickname, email=nickname+'@example.test'
const password = randomUUID(), nextPassword = randomBytes(7).toString('hex')
const signup = {username,email,password}
await api('register',{body:signup})
await api('login',{body:{identifier:username,password},expected:403})
await api('register',{body:{...signup,username:username+'n'},expected:409})
await api('register',{body:{...signup,email:'alternate@example.test'},expected:409})
async function lastToken() {
  const raw=JSON.parse((await readFile(process.env.TEST_MAIL_FILE,'utf8')).trim().split('\n').at(-1))
  const index=raw.indexOf('\n\n')
  const header=raw.slice(0,index), body=raw.slice(index+2)
  const plain=/content-transfer-encoding:\s*base64/i.test(header)
    ? Buffer.from(body,'base64').toString('utf8') : body.replace(/=\r?\n/g,'').replace(/=3D/gi,'=')
  return plain.match(/#verify=([a-f0-9]{64})/)?.[1]
}
const token=await lastToken()
assert(token)
await api('verify-email',{body:{token,password:'WrongPassword1'},expected:400})
await api('verify-email',{body:{token,password},expected:400})
await api('verify-email',{body:{token,password,gamePassword:'1 2'},expected:400})
const verification=await api('verify-email',{as:'user',body:{token,password,gamePassword:'123'}})
assert.equal(verification.gameStatus,'created')
await api('provision-game',{as:'user',body:{current:password,gamePassword:'2'},expected:409})
await api('verify-email',{body:{token,password},expected:400})
assert.deepEqual((await readFile(process.env.TEST_SOAP_FILE,'utf8')).trim().split('\n'),[username])
await api('login',{as:'user',body:{identifier:email.toUpperCase(),password}})
await api('login',{as:'user',body:{identifier:username,password}})
await api('redeem',{as:'user',body:{id:product.id,requestKey:randomUUID()},expected:409})
await api('profile',{as:'user',body:{displayName:'验证昵称'}})
const title = '社区测试主题 ' + username
const post = await api('post',{as:'user',body:{category:'feedback',title,body:'自动化验证：仅写入隔离的测试数据。'}})
await api('reply',{as:'user',body:{id:post.id,body:'测试回复。'}})
const thread = await api('post?id=' + post.id)
assert.equal(thread.item.title,title)
assert.equal(thread.replies[0].author,'验证昵称')
assert((await api('forum?category=feedback')).items.some(item => item.id === post.id))
// The create-only SOAP fixture never provisions a real matching auth row.
await api('password',{as:'user',body:{current:password,password:nextPassword},expected:409})
assert.equal((await api('account',{as:'user'})).user.username,username)
await api('login',{as:'user',body:{username,password}})
await api('provision-game',{as:'user',body:{current:password,gamePassword:'3'},expected:409})
await api('logout',{as:'user',body:{}})
assert.equal((await api('account',{as:'user'})).user,null)
const collision='conflict_'+randomBytes(3).toString('hex')
const otherPassword=randomBytes(7).toString('hex')
await api('register',{body:{username:collision,email:collision+'@example.test',password:otherPassword}})
const collisionToken=await lastToken()
const rejected=await api('verify-email',{as:'user',body:{token:collisionToken,password:otherPassword,gamePassword:'1'}})
assert.equal(rejected.gameStatus,'needs_review')
assert.equal(rejected.autoRetryPending,false)
assert.equal((await api('account',{as:'user'})).user.game_status,'needs_review')
await api('verify-email',{body:{token:collisionToken,password:otherPassword},expected:400})
assert.deepEqual((await readFile(process.env.TEST_SOAP_FILE,'utf8')).trim().split('\n'),[username,collision])
await api('provision-game',{body:{current:otherPassword},expected:401})
await api('provision-game',{as:'user',body:{current:'InvalidPassword'},expected:401})
const explicitRetry=await api('provision-game',{as:'user',body:{current:otherPassword}})
assert.equal(explicitRetry.gameStatus,'needs_review')
assert.deepEqual((await readFile(process.env.TEST_SOAP_FILE,'utf8')).trim().split('\n'),[username,collision,collision])
assert.equal((await api('password',{as:'user',body:{current:otherPassword,password:nextPassword}})).gamePasswordSynced,false)
assert.equal((await api('account',{as:'user'})).user,null)
await api('login',{as:'user',body:{username:collision,password:otherPassword},expected:401})
await api('login',{as:'user',body:{username:collision,password:nextPassword}})
if(process.env.TEST_BACKFILL_USERNAME && process.env.TEST_BACKFILL_PASSWORD) {
  const legacyUser=process.env.TEST_BACKFILL_USERNAME, current=process.env.TEST_BACKFILL_PASSWORD
  await api('login',{as:'user',body:{identifier:legacyUser,password:current}})
  const initial=await api('account',{as:'user'})
  assert.equal(initial.user.game_status,'not_created')
  assert(initial.gameProvisioningConfigured)
  assert((await request('/account',{as:'user',html:true})).data.includes('补建同名游戏账号'))
  const gamePassword='7'
  const success=await api('provision-game',{as:'user',body:{current,gamePassword}})
  assert.equal(success.gameStatus,'created')
  assert.equal((await api('account',{as:'user'})).user.game_status,'created')
  await api('provision-game',{as:'user',body:{current,gamePassword},expected:409})
  const calls=(await readFile(process.env.TEST_SOAP_FILE,'utf8')).trim().split('\n')
  assert.equal(calls.filter(name=>name===legacyUser).length,1)
}
console.log('PASS: SSR, verified registrations, both login identifiers, fixture SMTP/SOAP, activated-account backfill, forum, armory, and concurrent redemption.')
