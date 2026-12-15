// Use only a disposable MySQL/Core fixture: this checks an explicit marketplace listing.
import assert from 'node:assert/strict'
const {TEST_BASE_URL='http://127.0.0.1:3000',TEST_ADMIN_USER,TEST_ADMIN_PASSWORD,TEST_PENDING_ITEM_ID}=process.env
assert(['localhost','127.0.0.1','[::1]'].includes(new URL(TEST_BASE_URL).hostname))
assert(TEST_ADMIN_USER && TEST_ADMIN_PASSWORD && TEST_PENDING_ITEM_ID)
let cookie
async function hit(path,body,expected=200) {
  const headers={}
  if(cookie) headers.cookie=cookie
  if(body!==undefined) headers['content-type']='application/json'
  const res=await fetch(new URL(path,TEST_BASE_URL),{method:body!==undefined?'POST':'GET',headers,body:body!==undefined?JSON.stringify(body):undefined})
  const data=await res.json()
  assert.equal(res.status,expected,JSON.stringify(data))
  if(res.headers.get('set-cookie')) cookie=res.headers.get('set-cookie').split(';')[0]
  return data
}
const path='/api/sysadmin/pending-items'
await hit(path,undefined,401)
await hit('/api/community/login',{identifier:TEST_ADMIN_USER,password:TEST_ADMIN_PASSWORD})
const first=await hit(path)
assert(first.items.length<=24)
if(first.next!==null) {
  const later=await hit(path+'?after='+first.next)
  assert(later.items.every(item=>item.id>first.next))
}
const search=path+'?search='+TEST_PENDING_ITEM_ID
const {items:[item]}=await hit(search)
assert.equal(item?.id,Number(TEST_PENDING_ITEM_ID))
assert(item.name && Number.isSafeInteger(item.displayId))
if(!/^\d+$/.test(item.name) && item.name.length<=80) {
  let page=await hit(path+'?search='+encodeURIComponent(item.name))
  while(!page.items.some(result=>result.id===item.id) && page.next!==null) page=await hit(path+'?search='+encodeURIComponent(item.name)+'&after='+page.next)
  assert(page.items.some(result=>result.id===item.id))
}
const body={fromPending:true,sku:'pending-fixture-'+item.id,name:item.name,description:'本地测试',cost:10,stock:2,active:false,game_item_id:item.id,game_item_count:1}
await hit('/api/sysadmin/product',body)
assert.deepEqual((await hit(search)).items,[])
await hit('/api/sysadmin/product',{...body,sku:body.sku+'-duplicate'},409)
console.log('PASS: pending item auth, pagination, ID/name search and exclusion of saved drafts.')
