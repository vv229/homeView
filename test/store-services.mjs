import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
const base=new URL(process.env.TEST_BASE_URL??'http://127.0.0.1:3000')
assert(['127.0.0.1','localhost','[::1]'].includes(base.hostname),'Use disposable fixtures only')
assert(process.env.TEST_STORE_USER && process.env.TEST_STORE_PASSWORD && process.env.TEST_SERVICE_FILE)
let cookie=''
async function call(path,body,status=200) {
  const response=await fetch(new URL(path,base),{method:body?'POST':'GET',headers:{cookie,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined})
  const text=await response.text()
  assert.equal(response.status,status,text)
  if(response.headers.has('set-cookie')) cookie=response.headers.get('set-cookie').split(';')[0]
  return JSON.parse(text)
}
const shop=(body,status)=>call('/api/checkout',body,status)
const audit=async()=> (await readFile(process.env.TEST_SERVICE_FILE,'utf8')).trim().split('\n')
await call('/api/community/login',{identifier:process.env.TEST_STORE_USER,password:process.env.TEST_STORE_PASSWORD})
let snapshot=await shop()
if(snapshot.gameLinkRequired) {
  await shop({action:'bind-character',current:process.env.TEST_STORE_PASSWORD})
  snapshot=await shop()
}
const catalog=Object.fromEntries(snapshot.products.filter(p=>p.game_service).map(p=>[p.game_service,[p.cost,p.compare_cost,p.id]]))
assert.deepEqual(Object.fromEntries(Object.entries(catalog).map(([k,v])=>[k,v.slice(0,2)])),{customize:[50,100],race:[75,150],faction:[100,200],rename:[50,100]})
const [cost,,id]=catalog.rename
const race=catalog.race[2]
const add=(id,quantity,status)=>shop({action:'cart',id,quantity},status)
await call('/api/community/redeem',{id,requestKey:randomUUID()},409)
await add(id,1)
await add(race,1,409)
await add(id,2,409)
const order=(guid,key=randomUUID())=>({action:'checkout',guid,requestKey:key,expectedTotal:cost})
await shop(order(999),409)
await shop(order(19),409)
assert.equal((await shop()).balance,snapshot.balance)
const paid=order(17)
const [one,two]=await Promise.all([shop(paid),shop(paid)])
assert.equal(one.id,two.id)
assert.equal((await shop(paid)).state,'sent')
assert.equal((await shop()).balance,snapshot.balance-cost)
assert.deepEqual(await audit(),['character rename 17'])
await add(id,1)
await shop(order(17),409) // flags not consumed
const ambiguous=order(18)
assert.equal((await shop(ambiguous)).state,'review')
await add(id,1)
await shop(order(18),409)
assert.equal((await shop(ambiguous)).state,'review')
assert.equal((await shop()).balance,snapshot.balance-cost*2)
assert.deepEqual(await audit(),['character rename 17','character rename 18'])
console.log('PASS: ownership, offline enforcement, standalone cart, debit deduplication, flag confirmation and no ambiguous reissue.')
