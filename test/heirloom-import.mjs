// Use with a throwaway site and schema only. Fixture world entries 90001–90005,
// two products (mapped 90001 and unmatched reserved SKU heirloom-90004), and a SysAdmin.
import assert from 'node:assert/strict'
const {TEST_BASE_URL='http://127.0.0.1:3000',TEST_ADMIN_USER,TEST_ADMIN_PASSWORD}=process.env
assert(['localhost','127.0.0.1','[::1]'].includes(new URL(TEST_BASE_URL).hostname))
assert(TEST_ADMIN_USER && TEST_ADMIN_PASSWORD)
let cookie
async function hit(path,body,expected=200) {
  const headers={}
  if(cookie) headers.cookie=cookie
  if(body!==undefined) headers['content-type']='application/json'
  const res=await fetch(new URL(path,TEST_BASE_URL),{method:body!==undefined?'POST':'GET',headers,body:body===undefined?undefined:JSON.stringify(body)})
  const data=await res.json()
  if(expected!==null) assert.equal(res.status,expected,JSON.stringify(data))
  if(res.headers.get('set-cookie')) cookie=res.headers.get('set-cookie').split(';')[0]
  return expected===null?res.status:data
}
const path='/api/sysadmin/heirlooms'
await hit(path,undefined,401)
await hit('/api/community/login',{identifier:TEST_ADMIN_USER,password:TEST_ADMIN_PASSWORD})
const page=await fetch(new URL('/sysadmin/heirlooms',TEST_BASE_URL),{headers:{cookie}})
assert.equal(page.status,200)
assert((await page.text()).includes('批量导入传家宝'))
const preview=await hit(path)
assert.deepEqual([preview.total,preview.existing,preview.skuConflict],[4,1,1])
assert.deepEqual(preview.items.map(i=>[i.id,i.weapon]),[[90002,true],[90003,false]])
const body={preview:preview.preview,mode:'draft',weaponCost:20,otherCost:10,stock:0}
await hit(path,{...body,mode:'publish'},400)
await hit(path,{...body,mode:'publish',confirmPublish:true},400)
const publish=process.env.TEST_HEIRLOOM_PUBLISH==='true'
const apply=publish?{...body,mode:'publish',confirmPublish:true,stock:15}:body
const results=await Promise.all([hit(path,apply,null),hit(path,apply,null)])
assert.deepEqual(results.sort(),[200,409])
const again=await hit(path)
assert.equal(again.existing,3)
assert.deepEqual(again.items,[])
const overview=await hit('/api/sysadmin/overview')
const products=overview.products.filter(p=>[90001,90002,90003].includes(p.game_item_id)).sort((a,b)=>a.game_item_id-b.game_item_id)
assert.deepEqual(products.map(p=>[p.game_item_id,p.cost,p.active,p.stock]),[[90001,99,1,7],[90002,20,Number(publish),publish?15:0],[90003,10,Number(publish),publish?15:0]])
console.log('PASS: admin page, Quality=7, preserved products, SKU conflicts, confirmation, atomic import and repeat safety')
