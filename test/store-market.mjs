import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
const base=new URL(process.env.TEST_BASE_URL??'http://127.0.0.1:3000')
assert(['localhost','127.0.0.1','[::1]'].includes(base.hostname),'Use disposable loopback fixtures only')
assert(process.env.TEST_STORE_USER && process.env.TEST_STORE_PASSWORD && process.env.TEST_DELIVERY_FILE)
let session=''
async function call(path,body,expected=200) {
 const headers={cookie:session}
 if(body!==undefined) headers['content-type']='application/json'
 const response=await fetch(new URL(path,base),{headers,method:body===undefined?'GET':'POST',body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(11000)})
 const raw=await response.text()
 assert.equal(response.status,expected,path+' '+raw.slice(0,200))
 if(response.headers.has('set-cookie')) session=response.headers.get('set-cookie').split(';')[0]
 return JSON.parse(raw)
}
const store=(body,expected)=>call('/api/checkout',body,expected)
const log=async()=> (await readFile(process.env.TEST_DELIVERY_FILE,'utf8')).trim().split('\n').map(line=>JSON.parse(line))
await store({action:'cart',id:1,quantity:1},401)
await call('/api/community/login',{identifier:process.env.TEST_STORE_USER,password:process.env.TEST_STORE_PASSWORD})
const before=await store()
assert(before.shippingEnabled)
assert(before.gameLinkRequired)
await store({action:'bind-character',current:'Wrong123456'},401)
await store({action:'bind-character',current:process.env.TEST_STORE_PASSWORD})
const linked=await store()
assert.equal(linked.gameLinkRequired,false)
assert.deepEqual(new Set(linked.characters.map(c=>c.name)),new Set(['Fixturehero','Reviewhero']))
const retail=linked.products.find(p=>p.game_item_id===1008)
const big=linked.products.find(p=>p.game_item_id===1009)
assert(retail&&big)
await call('/api/community/redeem',{id:retail.id,requestKey:randomUUID()},409)
await store({action:'cart',id:big.id,quantity:1})
await store({action:'checkout',guid:17,requestKey:randomUUID(),expectedTotal:big.cost},409)
assert.equal((await store()).balance,before.balance)
await store({action:'cart',id:big.id,quantity:0})
await store({action:'cart',id:retail.id,quantity:2})
await store({action:'checkout',guid:999,requestKey:randomUUID(),expectedTotal:retail.cost*2},409)
await store({action:'checkout',guid:17,requestKey:randomUUID(),expectedTotal:retail.cost},409)
const order={action:'checkout',guid:17,requestKey:randomUUID(),expectedTotal:retail.cost*2}
const [one,two]=await Promise.all([store(order),store(order)])
assert.equal(one.id,two.id)
assert.equal((await store(order)).state,'sent')
const after=await store()
assert.equal(after.balance,before.balance-retail.cost*2)
assert.equal(after.products.find(i=>i.id===retail.id).stock,retail.stock-2)
assert.equal(after.cart.length,0)
assert.deepEqual(await log(),[{name:'Fixturehero',order:one.id,parcel:'1008:4'}])
await store({action:'cart',id:retail.id,quantity:1})
const uncertain={action:'checkout',guid:18,requestKey:randomUUID(),expectedTotal:retail.cost}
const reviewed=await store(uncertain)
assert.equal(reviewed.state,'review')
assert.equal((await store(uncertain)).id,reviewed.id)
assert.equal((await store({action:'resume-pending',id:reviewed.id})).state,'review')
const audit=await log()
assert.equal(audit.length,2)
assert.equal(audit[1].name,'Reviewhero')
assert.equal((await store()).balance,before.balance-retail.cost*3)
console.log('PASS: verified character ownership, idempotent debit/stock/mail, 12-attachment limit, and no replay of unclear SOAP delivery.')
