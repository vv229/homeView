<script setup lang="ts">
import { type Product, type Order, type Viewer, shortDate, friendlyError } from '~/shared/community'
useSeoMeta({title:'积分商店'})
type Item = Product & { game_item_id:number|null; game_item_count:number }
type Line = Pick<Item,'id'|'name'|'cost'|'stock'|'game_item_id'|'game_item_count'> & { quantity:number; active:boolean }
type State = 'pending'|'sending'|'sent'|'review'
type Checkout = { user:Viewer|null; balance:number|null; shippingEnabled:boolean; products:Item[]; cart:Line[];
  characters:{guid:number;name:string;level:number}[]; orders:{id:number;character_name:string;total_cost:number;state:State;created_at:string}[]; gameLinkRequired:boolean; characterError?:string|null }
const { data, error, status, refresh } = await useFetch<Checkout>('/api/checkout')
const { data: legacy, refresh: refreshLegacy }=await useFetch<{orders:Order[]}>('/api/community/shop')
const { pending:demoPending, message:demoMessage, feedback:demoFeedback, submit }=useCommunityMutation()
const selected=ref<Item|null>(null)
const demoKeys=new Map<number,string>()
const busy=ref(false), notice=ref(''), success=ref(''), guid=ref<number|''>(''), password=ref('')
const confirm=ref(false), uncertain=ref(false)
const cart=computed(()=>data.value?.cart ?? [])
const total=computed(()=>cart.value.reduce((sum,line)=>sum+line.cost*line.quantity,0))
const shippingIssue=computed(()=>{
  if (!data.value) return '暂未加载商店数据。'
  if (!data.value.user) return '请先登录再结算。'
  if (!cart.value.length) return data.value.products.some(p=>p.game_item_id && p.stock>0)
    ? '购物车为空，请先加入可发游戏邮件的商品。'
    : '没有在售的游戏邮件商品。请让 SysAdmin 上架商品并填写游戏物品 ID 和库存。演示商品不走此结算。'
  if (!data.value.shippingEnabled) return '游戏邮件发货未启用。请先配置 SOAP，再启用 AC_SHOP_DELIVERY_ENABLED。'
  if (data.value.user.game_status!=='created') return '请先在「我的账户」补建游戏账号。'
  if (data.value.gameLinkRequired) return '请先验证你的游戏账号。'
  if (data.value.characterError) return data.value.characterError
  if (!data.value.characters.length) return '尚无可收件的游戏角色，请先在游戏内创建一个角色。'
  if (!data.value.characters.some(c=>c.guid===guid.value)) return '请选择收件角色。'
  if (cart.value.some(x=>!x.active || !x.game_item_id || x.quantity>x.stock)) return '购物车里有下架或库存不足的商品，请先调整。'
  if ((data.value.balance ?? 0)<total.value) return '可用积分不足。'
  return ''
})
const states:Record<State,string>={pending:'已扣积分，等待发货',sending:'正在发货',sent:'已发送游戏邮件',review:'发货结果待管理员核对'}
const target=computed(()=>data.value?.characters.find(c=>c.guid===guid.value))
const cartSignature=computed(()=>cart.value.map(x=>[x.id,x.quantity,x.cost]).sort((a,b)=>a[0]-b[0]))
const orderIdentity=computed(()=>JSON.stringify([data.value?.user?.id,guid.value,cartSignature.value]))
watch(orderIdentity,()=>{ confirm.value=false })
usePortalLiveRefresh(async signal=>{
  if(busy.value || confirm.value || demoPending.value || selected.value) return
  const updated=await $fetch<Checkout>('/api/checkout',{signal})
  if(!busy.value && !confirm.value) data.value=updated
})
async function mutate(body:Record<string,unknown>, done:(result:{ok:boolean;id?:number;state?:State})=>void, onError?:(error:unknown)=>void) {
  if (busy.value) return
  busy.value=true; notice.value=''; success.value=''
  try {
    const result=await $fetch<{ok:boolean;id?:number;state?:State}>('/api/checkout',{method:'POST',body})
    done(result)
    await refresh()
  } catch(e) {
    notice.value=friendlyError(e)
    onError?.(e)
    await refresh()
  } finally { busy.value=false }
}
function quantity(id:number, next:number) {
  if (!Number.isSafeInteger(next)||next<0||next>12) return
  confirm.value=false
  return mutate({action:'cart',id,quantity:next},()=>{success.value=next ? '购物车已更新。' : '已从购物车移除。'})
}
function bindGame() {
  const current=password.value
  return mutate({action:'bind-character',current},()=>{success.value='游戏账号验证通过。'})
    .finally(()=>{password.value=''})
}
const tokens=new Map<string,string>()
function requestToken(identity:string) {
  const storageKey='homeview-checkout:'+identity
  let token=tokens.get(identity)
  try { token ??=sessionStorage.getItem(storageKey) ?? undefined } catch {}
  token ??=crypto.randomUUID()
  tokens.set(identity,token)
  try { sessionStorage.setItem(storageKey,token) } catch {}
  return token
}
function checkout() {
  if (!confirm.value || shippingIssue.value || !cart.value.length || !target.value) return
  const identity=orderIdentity.value
  const requestKey=requestToken(identity)
  return mutate({action:'checkout',guid:target.value.guid,requestKey,expectedTotal:total.value},result=>{
    confirm.value=false; uncertain.value=false
    tokens.delete(identity)
    try { sessionStorage.removeItem('homeview-checkout:'+identity) } catch {}
    success.value='订单 #'+result.id+'：'+(result.state ? states[result.state] : '已受理，请查看订单。')
  },e=>{
    const status=(e as {statusCode?:number;status?:number})?.statusCode ?? (e as {status?:number})?.status
    uncertain.value=!status||status>=500
    if (uncertain.value) notice.value='暂时无法确认结算结果。请先查看兑换记录；如购物车未清空且没有对应订单，可用原角色和购物车重试。'
  })
}
function resumePending(id:number) {
  return mutate({action:'resume-pending',id},result=>{
    success.value='订单 #'+id+'：'+(result.state ? states[result.state] : '请查看订单。')
  })
}
function redeemDemo() {
  const item=selected.value
  if (!item) return
  const requestKey=demoKeys.get(item.id) ?? crypto.randomUUID()
  demoKeys.set(item.id,requestKey)
  return submit('redeem',{id:item.id,requestKey},async()=>{
    selected.value=null; demoKeys.delete(item.id); await Promise.all([refresh(),refreshLegacy()])
    demoFeedback.value='演示兑换成功，不会向游戏发货。'
  })
}
</script>

<template>
  <div class="frame page page-stack">
    <PortalHeading tag="REWARDS EXCHANGE" title="积分商店" description="用社区积分兑换商品，选定角色后通过游戏内邮件收取。" />
    <section class="panel section-card account-summary">
      <div><span class="muted">可用社区积分</span> <strong class="points">{{ data?.balance ?? '—' }}</strong></div>
      <NuxtLink v-if="!data?.user" class="button secondary" to="/account?returnTo=/shop">登录查看余额</NuxtLink>
      <div v-else class="actions"><a class="button secondary" href="#shop-cart">查看购物车</a><NuxtLink class="text-link" to="/account">查看积分流水 <Icon name="lucide:arrow-right" /></NuxtLink></div>
    </section>
    <p v-if="error && !data" class="notice" role="alert">{{ friendlyError(error) }}</p>
    <p v-else-if="status==='pending' && !data" class="muted" role="status">正在加载商店…</p>
    <p v-if="notice || demoMessage" class="notice" role="alert">{{ notice || demoMessage }}</p>
    <p v-if="success || demoFeedback" class="success" role="status">{{ success || demoFeedback }}</p>

    <section v-if="selected" class="panel section-card page-stack" aria-label="确认演示兑换">
      <h2>确认演示兑换「{{ selected.name }}」？</h2>
      <p class="muted">将扣除 {{ selected.cost }} 社区积分，不会发送游戏邮件。</p>
      <div class="actions"><button class="button primary" :disabled="demoPending || busy" @click="redeemDemo">确认演示兑换</button><button class="button quiet" :disabled="demoPending" @click="selected=null">取消</button></div>
    </section>

    <section v-if="data?.products.length" class="tile-grid" aria-label="在售商品">
      <article v-for="item in data.products" :key="item.id" class="panel tile">
        <span class="icon-tile"><Icon name="lucide:gift" /></span>
        <h2>{{ item.name }}</h2><p>{{ item.description }}</p>
        <p class="muted text-sm">{{ item.game_item_id ? '游戏邮件 · 每份 '+item.game_item_count+' 件' : '演示商品 · 不发游戏邮件' }}</p>
        <div class="inline-detail"><strong class="points">{{ item.cost }} <small>积分</small></strong><span class="muted">剩余 {{ item.stock }}</span></div>
        <template v-if="data.user">
          <button v-if="item.game_item_id" class="button secondary mt-3" type="button"
            :disabled="busy || demoPending || !item.stock || (cart.find(x=>x.id===item.id)?.quantity ?? 0)>=Math.min(item.stock,12)"
            @click="quantity(item.id,(cart.find(x=>x.id===item.id)?.quantity ?? 0)+1)">{{ item.stock ? '加入购物车' : '已兑完' }}</button>
          <button v-else class="button secondary mt-3" type="button" :disabled="busy || demoPending || !item.stock || (data.balance ?? 0)<item.cost"
            @click="selected=item; notice=''; success=''; demoMessage=''; demoFeedback=''">演示兑换</button>
        </template>
        <NuxtLink v-else class="button secondary mt-3" to="/account?returnTo=/shop">登录后兑换</NuxtLink>
      </article>
    </section>
    <section v-else-if="data" class="panel"><PortalEmpty title="暂时没有上架商品" /></section>

    <section id="shop-cart" class="panel section-card page-stack scroll-mt-24" aria-label="购物车">
      <div class="section-header"><h2>购物车</h2><strong>{{ total }} 积分</strong></div>
      <template v-if="data?.user && cart.length">
        <ul class="mini-list cart-lines">
          <li v-for="line in cart" :key="line.id">
            <div><strong>{{ line.name }}</strong><div class="muted">{{ line.cost }} 积分/份 · {{ line.active ? '库存 '+line.stock : '已下架' }}</div></div>
            <div class="actions">
              <button type="button" class="button quiet" :disabled="busy || demoPending" :aria-label="'减少 '+line.name" @click="quantity(line.id,line.quantity-1)">−</button>
              <span>{{ line.quantity }}</span>
              <button type="button" class="button quiet" :disabled="busy || demoPending || !line.active || line.quantity>=Math.min(line.stock,12)" :aria-label="'增加 '+line.name" @click="quantity(line.id,line.quantity+1)">+</button>
              <button type="button" class="button quiet" :disabled="busy || demoPending" @click="quantity(line.id,0)">移除</button>
            </div>
          </li>
        </ul>
        <form v-if="data.gameLinkRequired && data.shippingEnabled" class="form-grid" @submit.prevent="bindGame">
          <p class="muted">如游戏账号曾由门户创建，请输入当前社区密码补全绑定。独立创建的同名账号不能通过此处绑定。</p>
          <label for="shop-game-password">当前社区密码</label>
          <input id="shop-game-password" v-model="password" type="password" autocomplete="current-password" maxlength="128" required>
          <div><button type="submit" class="button secondary" :disabled="busy || demoPending">验证游戏账号</button></div>
        </form>
        <div v-if="data.characters.length" class="form-grid">
          <label for="shop-character">收件角色</label>
          <select id="shop-character" v-model="guid" :disabled="busy || demoPending">
            <option value="" disabled>请选择游戏角色</option>
            <option v-for="character in data.characters" :key="character.guid" :value="character.guid">{{ character.name }} · {{ character.level }} 级</option>
          </select>
        </div>
      </template>
      <div v-if="data && !data.user" class="actions">
        <NuxtLink class="button secondary" to="/account?returnTo=/shop">登录后结算</NuxtLink>
      </div>
      <template v-else>
        <p v-if="shippingIssue" id="shop-checkout-block" class="muted">{{ shippingIssue }}
          <NuxtLink v-if="data?.user && cart.length && data.user.game_status!=='created'" class="text-link" to="/account#game-account">前往我的账户</NuxtLink>
        </p>
        <div v-if="!shippingIssue && confirm && target" class="page-stack">
          <p>确认扣除 <strong>{{ total }} 积分</strong>，并将商品发送到 <strong>{{ target.name }}</strong> 的游戏邮箱？</p>
          <div class="actions"><button class="button primary" :disabled="busy || demoPending" @click="checkout">{{ uncertain ? '用原请求核对／重试' : '确认扣积分并发货' }}</button><button class="button quiet" :disabled="busy" @click="confirm=false">取消</button></div>
        </div>
        <div v-else><button class="button primary" type="button" :disabled="busy || demoPending || !!shippingIssue" :aria-describedby="shippingIssue ? 'shop-checkout-block' : undefined" @click="confirm=true">结算</button></div>
      </template>
    </section>

    <section v-if="data?.user" class="panel section-card" aria-label="兑换记录">
      <div class="section-header"><h2>最近兑换记录</h2><button class="button quiet" :disabled="busy || status==='pending'" @click="refresh()">刷新记录</button></div>
      <p v-if="data.orders.some(o=>o.state==='review')" class="muted">待核对不代表未发货。请检查角色邮箱，勿重复下单。</p>
      <PortalEmpty v-if="!data.orders.length && !legacy?.orders.length" title="暂无兑换记录" />
      <ul v-else class="mini-list cart-lines">
        <li v-for="item in data.orders" :key="'mail-'+item.id"><div><strong>订单 #{{ item.id }} · {{ item.character_name }}</strong><div class="muted">{{ item.total_cost }} 积分 · {{ shortDate(item.created_at) }}</div></div><span>{{ states[item.state] ?? item.state }}</span>
          <button v-if="item.state==='pending' && data.shippingEnabled" class="button quiet" :disabled="busy" @click="resumePending(item.id)">继续发货</button>
        </li>
        <li v-for="item in legacy?.orders" :key="'demo-'+item.id"><strong>{{ item.product_name }}（旧版兑换）</strong><span>{{ item.cost }} 积分 · {{ shortDate(item.created_at) }}</span></li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.cart-lines li{gap:.75rem;min-width:0;overflow-wrap:anywhere}
.cart-lines .actions{flex:none;gap:.35rem}
@media(max-width:520px){.cart-lines li{flex-wrap:wrap}.cart-lines .actions{flex-wrap:wrap}}
</style>
