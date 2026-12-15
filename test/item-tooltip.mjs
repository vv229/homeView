// Run against isolated shop/server fixture only. Supply active item, unavailable
// template/service, and disabled product IDs with the expected localized values.
import assert from 'node:assert/strict'
const {TEST_BASE_URL='http://127.0.0.1:3000',TEST_TOOLTIP_ACTIVE_ID,TEST_TOOLTIP_FALLBACK_ID,TEST_TOOLTIP_HIDDEN_ID}=process.env
assert(['localhost','127.0.0.1','[::1]'].includes(new URL(TEST_BASE_URL).hostname))
assert(TEST_TOOLTIP_ACTIVE_ID&&TEST_TOOLTIP_FALLBACK_ID&&TEST_TOOLTIP_HIDDEN_ID)
const request=id=>fetch(new URL('/api/shop/'+id,TEST_BASE_URL))
const res=await request(TEST_TOOLTIP_ACTIVE_ID)
assert.equal(res.status,200)
const {item}=await res.json()
assert.equal(item.name,'测试长剑')
assert.equal(item.itemId,91245)
assert.equal(item.quality,4)
assert.equal(item.description,'游戏内物品描述')
assert.equal(item.binding,'账号绑定')
assert.deepEqual(item.stats,[{label:'耐力',value:20}])
assert.deepEqual(item.effects,[{id:4567,label:'击中时可能'}])
assert.deepEqual(item.races,['人类'])
assert.equal(item.speed,2.5)
assert.equal((await request(TEST_TOOLTIP_HIDDEN_ID)).status,404)
assert.deepEqual(await (await request(TEST_TOOLTIP_FALLBACK_ID)).json(),{item:null})
if(process.env.TEST_TOOLTIP_RATE==='true') {
 const burst=await Promise.all(Array.from({length:27},()=>request(TEST_TOOLTIP_ACTIVE_ID)))
 assert(burst.some(res=>res.status===429))
}
console.log('PASS: published product details, binding, race, stat, effect, missing template and unlisted product')
