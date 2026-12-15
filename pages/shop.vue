<script setup lang="ts">
import { type Product, type Order, type Viewer, shortDate, friendlyError } from '~/shared/community'
import { isStoreService, storeServices, type StoreService } from '~/shared/store-services'
import { catalogCategories, catalogCategory, type CatalogCategory } from '~/shared/store-catalog'
useSeoMeta({title:'积分商店'})
type Item = Product & { game_item_id:number|null; game_item_count:number; game_service:StoreService|null; category:CatalogCategory; catalog_image:string; catalog_tag:string; compare_cost:number|null; listed_at:string }
type Line = Pick<Item,'id'|'name'|'cost'|'stock'|'game_item_id'|'game_item_count'|'game_service'> & { quantity:number; active:boolean }
type State = 'pending'|'sending'|'sent'|'review'
type Checkout = { user:Viewer|null; balance:number|null; shippingEnabled:boolean; products:Item[]; cart:Line[];
  characters:{guid:number;name:string;level:number}[]; orders:{id:number;character_name:string;total_cost:number;state:State;created_at:string;game_service?:StoreService|null}[]; gameLinkRequired:boolean; characterError?:string|null }
const { data, error, status, refresh } = await useFetch<Checkout>('/api/checkout')
const { data: legacy, refresh: refreshLegacy }=await useFetch<{orders:Order[]}>('/api/community/shop')
const { pending:demoPending, message:demoMessage, feedback:demoFeedback, submit }=useCommunityMutation()
const selected=ref<Item|null>(null)
const demoKeys=new Map<number,string>()
const busy=ref(false), notice=ref(''), success=ref(''), guid=ref<number|''>(''), password=ref('')
const confirm=ref(false), uncertain=ref(false)
const cart=computed(()=>data.value?.cart ?? [])
const serviceLine=computed(()=>cart.value.find(line=>line.game_service))
const canCart=(p:Item|Line)=>!!p.game_item_id||isStoreService(p.game_service)
const lineLimit=(p:Item|Line)=>Math.min(p.stock,p.game_service?1:12)
function orderLabel(state:State,service:boolean) {
  if(!service) return states[state]
  return {pending:'已扣积分，等待处理',sending:'正在激活服务',sent:'已激活，下一次登录时完成',review:'服务结果待管理员核对'}[state]
}
const total=computed(()=>cart.value.reduce((sum,line)=>sum+line.cost*line.quantity,0))
const allProducts=computed(()=>data.value?.products ?? [])
const activeCategory=ref<'all'|CatalogCategory>('all')
const keyword=ref('')
const sortBy=ref<'recent'|'price-up'|'price-down'|'title'>('recent')
const draftMin=ref<number|string>(''), draftMax=ref<number|string>('')
const minPrice=ref<number|null>(null), maxPrice=ref<number|null>(null)
const filterError=ref('')
const showFilters=ref(false)
const pageIndex=ref(1)
const pageSize=24
const presets=[
  { label:'0–100', min:0, max:100 }, { label:'100–500', min:100, max:500 },
  { label:'500–2000', min:500, max:2000 }, { label:'2000 以上', min:2000, max:null },
]
const categories=computed(()=>catalogCategories.map(entry=>({...entry,count:allProducts.value.filter(item=>catalogCategory(item.category).key===entry.key).length})).filter(entry=>entry.count>0))
const shelfRange=computed(()=>{
  const costs=allProducts.value.filter(item=>item.stock>0).map(item=>item.cost)
  return costs.length ? {min:Math.min(...costs),max:Math.max(...costs)} : null
})
const titleSort=new Intl.Collator('zh-CN')
const filteredProducts=computed(()=>{
  const term=keyword.value.trim().toLowerCase()
  const items=allProducts.value.filter(item=>{
    const category=catalogCategory(item.category)
    return (activeCategory.value==='all'||activeCategory.value===category.key)
      && (minPrice.value===null||item.cost>=minPrice.value)
      && (maxPrice.value===null||item.cost<=maxPrice.value)
      && (!term||[item.name,item.description,item.catalog_tag,category.label,item.game_item_id].filter(Boolean).join(' ').toLowerCase().includes(term))
  })
  if(sortBy.value==='price-up') items.sort((a,b)=>a.cost-b.cost||b.id-a.id)
  if(sortBy.value==='price-down') items.sort((a,b)=>b.cost-a.cost||b.id-a.id)
  if(sortBy.value==='title') items.sort((a,b)=>titleSort.compare(a.name,b.name)||b.id-a.id)
  if(sortBy.value==='recent') items.sort((a,b)=>(b.listed_at||'').localeCompare(a.listed_at||'')||b.id-a.id)
  return items
})
const pages=computed(()=>Math.max(1,Math.ceil(filteredProducts.value.length/pageSize)))
const displayed=computed(()=>filteredProducts.value.slice((pageIndex.value-1)*pageSize,pageIndex.value*pageSize))
watch([keyword,activeCategory,minPrice,maxPrice,sortBy],()=>{pageIndex.value=1})
watch(pages,n=>{if(pageIndex.value>n)pageIndex.value=n})
const tooltip=shallowRef<{product:Item;anchor:HTMLElement;pinned:boolean}|null>(null)
let hoverTimer:ReturnType<typeof setTimeout>|undefined, hideTimer:ReturnType<typeof setTimeout>|undefined
let suppressFocus=false
function clearTooltipTimers() {clearTimeout(hoverTimer);clearTimeout(hideTimer)}
function closeTooltip(restore=false) {
  clearTooltipTimers()
  const current=tooltip.value
  tooltip.value=null
  if(restore && current?.pinned && current.anchor.isConnected) {
    suppressFocus=true;current.anchor.focus({preventScroll:true});suppressFocus=false
  }
}
function enterTooltip(event:Event,product:Item) {
  if(suppressFocus || tooltip.value?.pinned || (event instanceof PointerEvent && event.pointerType!=='mouse' && event.pointerType!=='pen')) return
  clearTooltipTimers()
  const anchor=event.currentTarget as HTMLElement
  hoverTimer=setTimeout(()=>{tooltip.value={product,anchor,pinned:false}},event.type==='focus'?0:145)
}
function leaveTooltip() {
  clearTooltipTimers()
  if(!tooltip.value?.pinned) hideTimer=setTimeout(()=>closeTooltip(),180)
}
function pinTooltip(event:MouseEvent,product:Item) {
  clearTooltipTimers()
  if(tooltip.value?.pinned&&tooltip.value.product.id===product.id){closeTooltip(true);return}
  tooltip.value={product,anchor:event.currentTarget as HTMLElement,pinned:true}
}
watch([pageIndex,keyword,activeCategory,minPrice,maxPrice,sortBy,selected,showFilters],()=>closeTooltip())
watch(()=>displayed.value.map(item=>item.id).join(','),()=>closeTooltip())
onBeforeUnmount(clearTooltipTimers)
const cartCount=computed(()=>cart.value.reduce((sum,row)=>sum+row.quantity,0))
function applyPrice() {
  const min=draftMin.value===''?null:Number(draftMin.value)
  const max=draftMax.value===''?null:Number(draftMax.value)
  if((min!==null&&(!Number.isInteger(min)||min<0||min>100000000))||
     (max!==null&&(!Number.isInteger(max)||max<0||max>100000000))||(min!==null&&max!==null&&min>max)){
    filterError.value='请输入有效的积分区间，最低不得大于最高。';return
  }
  minPrice.value=min;maxPrice.value=max;filterError.value=''
}
function pickPrice(min:number|null,max:number|null) {
  draftMin.value=min??'';draftMax.value=max??'';applyPrice()
}
function clearFilters() { activeCategory.value='all'; keyword.value='';pickPrice(null,null) }
const shippingIssue=computed(()=>{
  if (!data.value) return '暂未加载商店数据。'
  if (!data.value.user) return '请先登录再结算。'
  if (!cart.value.length) return data.value.products.some(p=>canCart(p) && p.stock>0)
    ? '购物车为空，请先加入可兑换的商品或服务。'
    : '没有可兑换的商品或服务。演示商品不走此结算。'
  if (!data.value.shippingEnabled) return '游戏兑换未启用。请先配置 SOAP，再启用 AC_SHOP_DELIVERY_ENABLED。'
  if (data.value.user.game_status!=='created') return '请先在「我的账户」补建游戏账号。'
  if (data.value.gameLinkRequired) return '请先验证你的游戏账号。'
  if (data.value.characterError) return data.value.characterError
  if (!data.value.characters.length) return '尚无可收件的游戏角色，请先在游戏内创建一个角色。'
  if (!data.value.characters.some(c=>c.guid===guid.value)) return '请选择收件角色。'
  if (cart.value.some(x=>!x.active || !canCart(x) || x.quantity>lineLimit(x))) return '购物车里有下架或库存不足的商品，请先调整。'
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
  const service=!!serviceLine.value
  return mutate({action:'checkout',guid:target.value.guid,requestKey,expectedTotal:total.value},result=>{
    confirm.value=false; uncertain.value=false
    tokens.delete(identity)
    try { sessionStorage.removeItem('homeview-checkout:'+identity) } catch {}
    success.value='订单 #'+result.id+'：'+(result.state ? orderLabel(result.state,service) : '已受理，请查看订单。')
  },e=>{
    const status=(e as {statusCode?:number;status?:number})?.statusCode ?? (e as {status?:number})?.status
    uncertain.value=!status||status>=500
    if (uncertain.value) notice.value='暂时无法确认结算结果。请先查看兑换记录；如购物车未清空且没有对应订单，可用原角色和购物车重试。'
  })
}
function resumePending(id:number) {
  return mutate({action:'resume-pending',id},result=>{
    success.value='订单 #'+id+'：'+(result.state ? orderLabel(result.state,!!data.value?.orders.find(o=>o.id===id)?.game_service) : '请查看订单。')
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
    <header class="store-heading">
      <div><h1>积分商店</h1><p>用社区积分兑换游戏道具，选定角色后通过游戏内邮件收取。</p></div>
      <div class="store-head-actions">
        <NuxtLink v-if="data?.user" class="store-balance" to="/account">可用 <strong>{{ data.balance ?? 0 }}</strong> 积分</NuxtLink>
        <NuxtLink v-else class="store-balance" to="/account?returnTo=/shop">登录查看积分</NuxtLink>
        <a class="button secondary" href="#shop-cart"><Icon name="lucide:shopping-bag" /> 购物车 <span v-if="cartCount" class="cart-count">{{ cartCount }}</span></a>
      </div>
    </header>
    <p v-if="error && !data" class="notice" role="alert">{{ friendlyError(error) }}</p>
    <p v-else-if="status==='pending' && !data" class="muted" role="status">正在加载商店…</p>
    <p v-if="notice || demoMessage" class="notice" role="alert">{{ notice || demoMessage }}</p>
    <p v-if="success || demoFeedback" class="success" role="status">{{ success || demoFeedback }}</p>

    <section v-if="selected" class="panel section-card page-stack" aria-label="确认演示兑换">
      <h2>确认演示兑换「{{ selected.name }}」？</h2>
      <p class="muted">将扣除 {{ selected.cost }} 社区积分，不会发送游戏邮件。</p>
      <div class="actions"><button class="button primary" :disabled="demoPending || busy" @click="redeemDemo">确认演示兑换</button><button class="button quiet" :disabled="demoPending" @click="selected=null">取消</button></div>
    </section>

    <div v-if="data" class="store-layout">
      <button type="button" class="button secondary store-filter-toggle" :aria-expanded="showFilters" aria-controls="store-filters" @click="showFilters=!showFilters">
        {{ showFilters ? '收起筛选' : '分类与价格筛选' }}
      </button>
      <aside id="store-filters" class="store-sidebar" :class="{ 'store-sidebar--open':showFilters }" aria-label="商品筛选">
        <section class="store-filter">
          <h2><span>分类</span><button type="button" class="store-clear" @click="activeCategory='all'">全部</button></h2>
          <nav class="store-categories" aria-label="商品分类">
            <button type="button" :aria-pressed="activeCategory==='all'" :class="{chosen:activeCategory==='all'}" @click="activeCategory='all'"><span>全部商品</span><span class="store-category-count">{{ allProducts.length }}</span></button>
            <button v-for="entry in categories" :key="entry.key" type="button" :aria-pressed="activeCategory===entry.key" :class="{chosen:activeCategory===entry.key}" @click="activeCategory=entry.key">
              <span class="store-category-label"><span class="store-category-dot" :style="{color:entry.color}" aria-hidden="true">{{ entry.mark }}</span>{{ entry.label }}</span><span class="store-category-count">{{ entry.count }}</span>
            </button>
          </nav>
        </section>
        <section class="store-filter">
          <h2 class="store-price-heading"><span>价格区间</span><button v-if="minPrice!==null||maxPrice!==null" type="button" class="store-clear" @click="pickPrice(null,null)">清空</button></h2>
          <div class="store-price-body">
            <form class="store-price-form" @submit.prevent="applyPrice">
              <input v-model.number="draftMin" type="number" inputmode="numeric" min="0" max="100000000" placeholder="最低" aria-label="最低积分">
              <span aria-hidden="true">–</span>
              <input v-model.number="draftMax" type="number" inputmode="numeric" min="0" max="100000000" placeholder="最高" aria-label="最高积分">
              <button type="submit" class="button secondary">应用</button>
            </form>
            <p v-if="filterError" role="alert" class="store-filter-error">{{ filterError }}</p>
            <div class="store-price-presets" aria-label="快捷价格区间">
              <button v-for="range in presets" :key="range.label" type="button" :aria-pressed="minPrice===range.min&&maxPrice===range.max" @click="pickPrice(range.min,range.max)">{{ range.label }}</button>
            </div>
            <p v-if="shelfRange" class="store-price-guide">在售商品价格区间 <strong>{{ shelfRange.min }}–{{ shelfRange.max }}</strong> 积分</p>
          </div>
        </section>
      </aside>
      <section class="store-results" aria-label="商品列表">
        <div class="store-toolbar">
          <label class="store-search"><svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.55" aria-hidden="true"><circle cx="8.25" cy="8.25" r="4.75"/><path d="m12 12 4 4" stroke-linecap="round"/></svg><input v-model="keyword" type="search" maxlength="100" placeholder="搜索商品名…" aria-label="搜索商品名"></label>
          <label class="store-sort"><span>排序</span><select v-model="sortBy" aria-label="商品排序"><option value="recent">最新上架</option><option value="price-up">积分从低到高</option><option value="price-down">积分从高到低</option><option value="title">商品名称</option></select></label>
          <span class="store-result-count" aria-live="polite">共 <strong>{{ filteredProducts.length }}</strong> 件商品</span>
        </div>
        <div v-if="displayed.length" class="store-grid">
          <article v-for="item in displayed" :key="item.id" class="store-product">
            <button type="button" class="store-icon-detail" :aria-label="'查看 '+item.name+' 详情'" aria-haspopup="dialog"
              :aria-expanded="tooltip?.product.id===item.id && tooltip.pinned"
              :aria-describedby="tooltip?.product.id===item.id && !tooltip.pinned ? 'shop-item-details' : undefined"
              @pointerenter="enterTooltip($event,item)" @pointerleave="leaveTooltip"
              @focus="enterTooltip($event,item)" @blur="leaveTooltip" @click="pinTooltip($event,item)">
              <StoreArtwork :category="item.category" :src="item.catalog_image" :name="item.name" :service="item.game_service" />
            </button>
            <div class="store-product-body">
              <div class="store-product-heading"><h3>{{ item.name }}</h3>
                <p class="store-product-meta">{{ item.catalog_tag || catalogCategory(item.category).label }}<span v-if="item.game_service"> · 下次登录使用</span><span v-else-if="!item.game_item_id"> · 演示，不发货</span><span v-else-if="item.game_item_count>1"> · 每份 {{ item.game_item_count }} 件</span></p>
                <p v-if="item.description" class="store-product-description">{{ item.description }}</p>
              </div>
              <div class="store-product-footer">
                <div class="store-price-line"><strong>{{ item.cost }}</strong><span>积分</span><del v-if="item.compare_cost && item.compare_cost>item.cost" :aria-label="'原价 '+item.compare_cost+' 积分'">{{ item.compare_cost }}</del></div>
                <template v-if="data?.user">
                  <button v-if="canCart(item)" class="button secondary store-add" type="button" :disabled="busy || demoPending || !item.stock || (cart.find(x=>x.id===item.id)?.quantity ?? 0)>=lineLimit(item)"
                    @click="quantity(item.id,(cart.find(x=>x.id===item.id)?.quantity ?? 0)+1)">{{ item.stock ? '加入购物车' : '已兑完' }}</button>
                  <button v-else class="button secondary store-add" type="button" :disabled="busy || demoPending || !item.stock || (data.balance ?? 0)<item.cost"
                    @click="selected=item; notice=''; success=''; demoMessage=''; demoFeedback=''">演示兑换</button>
                </template>
                <NuxtLink v-else class="button secondary store-add" to="/account?returnTo=/shop">登录后兑换</NuxtLink>
              </div>
            </div>
          </article>
        </div>
        <div v-else class="panel store-empty">
          <PortalEmpty :title="allProducts.length ? '没有符合条件的商品' : '暂时没有上架商品'" :description="allProducts.length ? '可以换个关键词，或清除分类和价格条件。' : undefined"/>
          <button v-if="allProducts.length" type="button" class="button secondary" @click="clearFilters">清除筛选</button>
        </div>
        <nav v-if="pages>1" class="pager" aria-label="商品分页">
          <button type="button" class="button quiet" :disabled="pageIndex===1" @click="pageIndex--">上一页</button>
          <span>第 {{ pageIndex }} / {{ pages }} 页</span>
          <button type="button" class="button quiet" :disabled="pageIndex===pages" @click="pageIndex++">下一页</button>
        </nav>
      </section>
    </div>

    <section id="shop-cart" class="panel section-card page-stack scroll-mt-24" aria-label="购物车">
      <div class="section-header"><h2>购物车</h2><strong>{{ total }} 积分</strong></div>
      <template v-if="data?.user && cart.length">
        <ul class="mini-list cart-lines">
          <li v-for="line in cart" :key="line.id">
            <div><strong>{{ line.name }}</strong><div class="muted">{{ line.cost }} 积分/份 · {{ line.active ? '库存 '+line.stock : '已下架' }}</div></div>
            <div class="actions">
              <button type="button" class="button quiet" :disabled="busy || demoPending" :aria-label="'减少 '+line.name" @click="quantity(line.id,line.quantity-1)">−</button>
              <span>{{ line.quantity }}</span>
              <button type="button" class="button quiet" :disabled="busy || demoPending || !line.active || line.quantity>=lineLimit(line)" :aria-label="'增加 '+line.name" @click="quantity(line.id,line.quantity+1)">+</button>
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
          <label for="shop-character">{{ serviceLine ? '服务角色' : '收件角色' }}</label>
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
          <p v-if="serviceLine">确认扣除 <strong>{{ total }} 积分</strong>，为角色 <strong>{{ target.name }}</strong> 激活「{{ serviceLine.name }}」？请先退出该角色，服务将在下次登录时办理，不会发送游戏邮件。</p>
          <p v-else>确认扣除 <strong>{{ total }} 积分</strong>，并将商品发送到 <strong>{{ target.name }}</strong> 的游戏邮箱？</p>
          <div class="actions"><button class="button primary" :disabled="busy || demoPending" @click="checkout">{{ uncertain ? '用原请求核对／重试' : serviceLine ? '确认扣积分并激活' : '确认扣积分并发货' }}</button><button class="button quiet" :disabled="busy" @click="confirm=false">取消</button></div>
        </div>
        <div v-else><button class="button primary" type="button" :disabled="busy || demoPending || !!shippingIssue" :aria-describedby="shippingIssue ? 'shop-checkout-block' : undefined" @click="confirm=true">结算</button></div>
      </template>
    </section>

    <section v-if="data?.user" class="panel section-card" aria-label="兑换记录">
      <div class="section-header"><h2>最近兑换记录</h2><button class="button quiet" :disabled="busy || status==='pending'" @click="refresh()">刷新记录</button></div>
      <p v-if="data.orders.some(o=>o.state==='review')" class="muted">待核对的订单可能已经生效。查阅角色邮箱或角色选择界面，勿重复下单。</p>
      <PortalEmpty v-if="!data.orders.length && !legacy?.orders.length" title="暂无兑换记录" />
      <ul v-else class="mini-list cart-lines">
        <li v-for="item in data.orders" :key="'mail-'+item.id"><div><strong>订单 #{{ item.id }} · {{ item.character_name }}<template v-if="item.game_service"> · {{ storeServices[item.game_service]?.name }}</template></strong><div class="muted">{{ item.total_cost }} 积分 · {{ shortDate(item.created_at) }}</div></div><span>{{ orderLabel(item.state,!!item.game_service) }}</span>
          <button v-if="item.state==='pending' && data.shippingEnabled" class="button quiet" :disabled="busy" @click="resumePending(item.id)">{{ item.game_service ? '继续处理' : '继续发货' }}</button>
        </li>
        <li v-for="item in legacy?.orders" :key="'demo-'+item.id"><strong>{{ item.product_name }}（旧版兑换）</strong><span>{{ item.cost }} 积分 · {{ shortDate(item.created_at) }}</span></li>
      </ul>
    </section>
  </div>
  <ShopItemTooltip v-if="tooltip" v-bind="tooltip" @close="closeTooltip(true)" @enter="clearTooltipTimers" @leave="leaveTooltip" />
</template>

<style scoped>
.store-icon-detail{display:block;width:100%;padding:0;border:0;border-radius:8px;cursor:help;text-align:initial}.store-icon-detail:focus-visible{outline:2px solid #ffe293;outline-offset:3px}
.store-heading{display:flex;align-items:center;justify-content:space-between;gap:18px;border-bottom:1px solid #273a55;padding:3px 0 20px}
.store-heading h1{font-size:clamp(1.72rem,4vw,2.35rem);line-height:1.08;letter-spacing:-.035em;font-weight:850;color:#f1f8ff}
.store-heading p{margin:.45rem 0 0;color:#8caccc;font-size:.9rem}
.store-head-actions{display:flex;align-items:center;justify-content:flex-end;gap:12px;flex-wrap:wrap}
.store-balance{color:#a4c2df;font-size:.84rem;white-space:nowrap}
.store-balance strong,.cart-count{color:#ffd081}
.cart-count{background:#27354e;padding:1px 7px;border-radius:999px;font-weight:800}
.store-layout{display:grid;grid-template-columns:minmax(208px,246px) minmax(0,1fr);gap:20px;align-items:start}
.store-sidebar,.store-results{min-width:0}
.store-sidebar{display:grid;gap:14px}
.store-filter-toggle{display:none}
.store-filter{background:#142137;border:1px solid #233955;border-radius:12px;overflow:hidden}
.store-filter h2{padding:.7rem .85rem;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #24364f;font-size:.87rem;font-weight:800;color:#e7f5ff}
.store-filter h2>span{display:flex;align-items:center;gap:8px}
.store-filter h2>span::before{content:'';width:4px;height:14px;border-radius:5px;background:#76caf4}
.store-filter .store-price-heading>span::before{background:#ffcf7c}
.store-clear{font-size:.73rem;font-weight:600;color:#8fb5d9}
.store-clear:hover{color:#e7f5ff}
.store-categories{padding:7px;display:grid;gap:3px}
.store-categories button{color:#c4d9ec;border:1px solid transparent;display:flex;align-items:center;justify-content:space-between;text-align:left;gap:8px;padding:.53rem .56rem;font-size:.82rem;border-radius:7px}
.store-categories button:hover,.store-categories button.chosen{background:#1b2d48;border-color:#335779;color:#eff7ff}
.store-category-label{display:flex;align-items:center;gap:.48rem}
.store-category-count{color:#89add1;font-size:.75rem}
.store-category-dot{font-size:.82rem}
.store-price-body{padding:.75rem}
.store-price-form{display:grid;grid-template-columns:minmax(0,1fr) 8px minmax(0,1fr) auto;align-items:center;gap:6px;color:#8eadc9}
.store-price-form input,.store-search,.store-sort{background:#0d1727;border:1px solid #29405d;border-radius:8px;color:#e2efff}
.store-price-form input{width:100%;padding:.45rem .34rem;min-width:0;font-size:.75rem;appearance:textfield}
.store-price-form input::-webkit-inner-spin-button{appearance:none}
.store-price-form .button{min-height:34px;font-size:.72rem;padding:.25rem .45rem}
.store-price-presets{display:flex;flex-wrap:wrap;gap:5px;margin-top:.65rem}
.store-price-presets button{background:#172942;color:#a8c5df;border:1px solid #294260;border-radius:999px;padding:.17rem .46rem;font-size:.7rem}
.store-price-presets button:hover,.store-price-presets button[aria-pressed="true"]{border-color:#68b7eb;color:#eff8ff}
.store-price-guide{color:#94b2cf;margin:.62rem 0 0;font-size:.73rem}
.store-price-guide strong,.store-result-count strong{color:#ffd081}
.store-filter-error{color:#ffd3d2;font-size:.72rem;margin:.33rem 0 0}
.store-toolbar{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:9px;align-items:stretch;margin-bottom:13px}
.store-search,.store-sort{display:flex;align-items:center;gap:.48rem;padding:0 .68rem;min-height:42px}
.store-search svg{color:#93b4d6;flex:none}
.store-search input,.store-sort select{color:#edf6ff;background:transparent;width:100%;min-width:0;border:0;outline:none;font-size:.83rem}
.store-search:focus-within,.store-sort:focus-within{border-color:#81bce8;outline:1px solid #81bce8}
.store-search input::placeholder,.store-price-form input::placeholder{color:#8ba7c7;opacity:1}
.store-sort{white-space:nowrap}
.store-sort span,.store-result-count{color:#9abada;font-size:.74rem}
.store-sort select{width:auto}
.store-sort option{background:#132138;color:#edf6ff}
.store-result-count{display:grid;grid-auto-flow:column;gap:4px;place-content:center;align-items:center;background:#142239;border:1px solid #293f5b;border-radius:8px;padding:.35rem .62rem;white-space:nowrap}
.store-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.store-product{min-width:0;display:flex;flex-direction:column;gap:9px;padding:10px;background:linear-gradient(155deg,#172339,#111b2c 72%);border:1px solid #29415f;border-radius:9px;transition:border-color .2s,background .2s}
.store-product:hover,.store-product:focus-within{background:#16253c;border-color:#629bd1}
.store-product-body,.store-product-heading{min-width:0;overflow-wrap:anywhere}
.store-product-body{display:flex;flex-direction:column;justify-content:space-between;flex:1;gap:9px}
.store-product-heading h3{font-weight:800;color:#eef6ff;font-size:.94rem;line-height:1.3;margin:0}
.store-product-meta{font-size:.72rem;color:#8fb7d4;margin:4px 0 0}
.store-product-description{color:#b3c7df;font-size:.74rem;margin:.32rem 0 0}
.store-product-footer{display:grid;gap:7px;align-items:center}
.store-price-line{display:flex;flex-wrap:wrap;align-items:baseline;gap:.3rem;color:#93aac5;font-size:.7rem}
.store-price-line strong{color:#ffd080;font-size:1.25rem;line-height:1;font-weight:850}
.store-price-line del{padding-left:.2rem;color:#8ba7c5;font-size:.79rem}
.store-add{width:100%;min-height:34px;padding:.2rem .4rem;font-size:.76rem}
.store-empty{text-align:center;padding:1rem 1rem 1.3rem}
@media(max-width:1040px){.store-layout{grid-template-columns:minmax(182px,218px) minmax(0,1fr);gap:14px}.store-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:760px){
 .store-layout{grid-template-columns:minmax(0,1fr);gap:12px}
 .store-filter-toggle{display:inline-flex;justify-self:start}
 .store-sidebar{display:none;grid-template-columns:1fr 1fr}
 .store-sidebar--open{display:grid}
}
@media(max-width:520px){
 .store-heading{align-items:flex-start;gap:10px}.store-heading p{font-size:.78rem}.store-head-actions{flex-direction:column-reverse;align-items:flex-end;gap:6px}.store-head-actions .button{min-height:34px;padding:.27rem .4rem;font-size:.77rem}
 .store-sidebar{grid-template-columns:minmax(0,1fr)}
 .store-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
 .store-toolbar{grid-template-columns:minmax(0,1fr) auto}.store-search{grid-column:1/-1}.store-toolbar .store-sort{justify-self:start}.store-result-count{justify-self:end}
 .store-product{padding:8px}.store-product-heading h3{font-size:.86rem}
}
@media(prefers-reduced-motion:reduce){.store-product{transition:none}}

.cart-lines li{gap:.75rem;min-width:0;overflow-wrap:anywhere}
.cart-lines .actions{flex:none;gap:.35rem}
@media(max-width:520px){.cart-lines li{flex-wrap:wrap}.cart-lines .actions{flex-wrap:wrap}}
</style>
