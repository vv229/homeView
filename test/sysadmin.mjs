import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
const {TEST_BASE_URL='http://127.0.0.1:3000',TEST_ADMIN_USER,TEST_ADMIN_PASSWORD,TEST_NORMAL_USER,TEST_NORMAL_PASSWORD}=process.env
assert(TEST_ADMIN_USER && TEST_ADMIN_PASSWORD && TEST_NORMAL_USER && TEST_NORMAL_PASSWORD,'Use disposable verified admin and regular test accounts')
assert(['localhost','127.0.0.1','[::1]'].includes(new URL(TEST_BASE_URL).hostname))
async function hit(path,{cookie,body,status=200}={}) {
 const headers={}; if(cookie) headers.cookie=cookie
 if(body!==undefined) headers['content-type']='application/json'
 const r=await fetch(new URL(path,TEST_BASE_URL),{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)})
 const data=await r.json()
 assert.equal(r.status,status,path+' '+JSON.stringify(data).slice(0,200))
 return {data,cookie:r.headers.get('set-cookie')?.split(';')[0]}
}
const a=await hit('/api/community/login',{body:{identifier:TEST_ADMIN_USER,password:TEST_ADMIN_PASSWORD}})
const n=await hit('/api/community/login',{body:{identifier:TEST_NORMAL_USER,password:TEST_NORMAL_PASSWORD}})
const call=(endpoint,options={})=>hit('/api/sysadmin/'+endpoint,{cookie:a.cookie,...options}).then(r=>r.data)
await hit('/api/sysadmin/overview',{status:401})
await hit('/api/sysadmin/overview',{cookie:n.cookie,status:403})
await hit('/api/sysadmin/points',{cookie:n.cookie,body:{},status:403})
const page=await fetch(new URL('/sysadmin',TEST_BASE_URL),{headers:{cookie:a.cookie}})
assert.equal(page.status,200)
assert.match(page.headers.get('cache-control') ?? '',/no-store/)
assert.match(await page.text(),/账号与积分/)
const initial=await call('overview')
const user=initial.users.find(v=>v.username===TEST_NORMAL_USER)
assert(user && user.verified)
const request={userId:user.id,delta:5,reason:'隔离库测试',requestKey:randomUUID()}
await call('points',{body:request})
await call('points',{body:request})
assert.equal((await call('overview')).users.find(v=>v.id===user.id).balance,user.balance+5)
await call('points',{body:{...request,delta:-5,requestKey:randomUUID()}})
assert.equal((await call('overview')).users.find(v=>v.id===user.id).balance,user.balance)
const post=initial.posts.find(v=>!v.hidden)
assert(post)
await call('post',{body:{id:post.id,hidden:true,reason:'隔离库测试'}})
await hit('/api/community/post?id='+post.id,{status:404})
await hit('/api/community/reply',{cookie:n.cookie,body:{id:post.id,body:'这条回复不应存入。'},status:404})
await call('post',{body:{id:post.id,hidden:false,reason:'隔离库回滚'}})
await hit('/api/community/post?id='+post.id)
const sku='test-'+randomUUID().slice(0,8)
const product={sku,name:'测试商品',description:'隔离库测试',cost:10,stock:2,active:true,game_item_id:123,game_item_count:1}
await call('product',{body:product})
const created=(await call('overview')).products.find(v=>v.sku===sku)
assert.equal(created.game_item_id,123)
await call('product-active',{body:{id:created.id,active:false}})
assert.equal((await call('overview')).products.find(v=>v.id===created.id).active,0)
console.log('PASS: SysAdmin role denial, point audit and idempotency, hide/restore, blocked hidden replies, product create and disable.')
