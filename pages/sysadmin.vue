<script setup lang="ts">
import { storeServices, type StoreService } from '~/shared/store-services'
import { friendlyError } from '~/shared/community'
import { catalogCategories, catalogCategory, type CatalogCategory } from '~/shared/store-catalog'
type User={id:number;username:string;display_name:string;verified:number;game_status:string;game_account_id:number|null;balance:number}
type Post={id:number;title:string;author:string;hidden:number}
type Goods={id:number;sku:string;name:string;description:string;cost:number;stock:number;active:number;game_item_id:number|null;game_item_count:number;game_service?:string|null;category:CatalogCategory;catalog_tag:string;catalog_image:string;compare_cost:number|null}
type Order={game_service:StoreService|null;id:number;user_id:number;character_name:string;total_cost:number;state:string;created_at:string}
useSeoMeta({title:'SysAdmin',robots:'noindex, nofollow'})
const search=ref('')
const querySearch=ref('')
const tab=ref('users')
const {data,error,refresh}=await useFetch<{users:User[];posts:Post[];products:Goods[];orders:Order[]}>('/api/sysadmin/overview',{query:{search:querySearch}})
const pending=ref(false), notice=ref(''), feedback=ref('')
const newRequestKey=()=>crypto.randomUUID()
const selected=ref<User|null>(null)
const points=reactive({delta:0,reason:'',requestKey:''})
const moderation=ref<Post|null>(null), moderationReason=ref('')
const blank=()=>({id:null as number|null,sku:'',name:'',description:'',cost:1 as number|'',stock:0 as number|'',active:false,game_item_id:0,game_item_count:1,category:'other' as CatalogCategory,catalog_tag:'',catalog_image:'',compare_cost:null as number|null})
const product=reactive(blank())
const productDialog=ref<HTMLDialogElement|null>(null)
const productError=ref('')
const savingProduct=ref(false)
let opener:HTMLElement|null=null
function openProduct() {
 const dialog=productDialog.value
 if(!dialog || dialog.open) return
 opener=document.activeElement instanceof HTMLElement ? document.activeElement : null
 productError.value=''
 dialog.showModal()
}
function addProduct() { fromPending.value=false; Object.assign(product,blank()); openProduct() }
function closeProduct() { if(!savingProduct.value) productDialog.value?.close() }
function resetProductDialog() {
 Object.assign(product,blank());fromPending.value=false;productError.value=''
 const target=opener?.isConnected ? opener : document.querySelector<HTMLElement>('.tabs button.active')
 opener=null
 target?.focus({preventScroll:true})
}
async function saveProduct() {
 if(savingProduct.value) return
 savingProduct.value=true;productError.value='';feedback.value=''
 try {
  await $fetch('/api/sysadmin/product',{method:'POST',body:{...product,fromPending:fromPending.value}})
  // Keep the current pending search, cursor, and page instead of navigating away.
  if(fromPending.value && pendingResults.value) {
   pendingResults.value={...pendingResults.value,items:pendingResults.value.items.filter(item=>item.id!==product.game_item_id)}
  }
  productDialog.value?.close()
  await refresh()
  feedback.value='商品已保存。'
 } catch(e) { productError.value=friendlyError(e) }
 finally { savingProduct.value=false }
}
function edit(item:Goods) { fromPending.value=false; Object.assign(product,blank(),{...item,category:catalogCategory(item.category).key,active:Boolean(item.active),game_item_id:item.game_item_id ?? 0});openProduct() }
type WorldItem={id:number;name:string;displayId:number;itemClass:number}
const pendingTerm=ref('')
const appliedPendingTerm=ref('')
const pendingResults=ref<{items:WorldItem[];next:number|null}|null>(null)
const pendingHistory=ref([0])
const pendingLoading=ref(false)
const pendingError=ref('')
const fromPending=ref(false)
function switchTab(key:string) {
 tab.value=key
 if(key==='pending-items' && !pendingResults.value) void findPending()
}
async function findPending(direction=0) {
 if(pendingLoading.value) return
 const term=direction===0 ? pendingTerm.value.trim() : appliedPendingTerm.value
 const history=pendingHistory.value
 const after=direction===1 ? pendingResults.value?.next : direction===-1 ? history.at(-2) : 0
 if(after===undefined||after===null) return
 pendingLoading.value=true;pendingError.value=''
 try {
   pendingResults.value=await $fetch('/api/sysadmin/pending-items',{query:{search:term,after}})
   if(!direction) {appliedPendingTerm.value=term;pendingHistory.value=[0]}
   else if(direction===1) pendingHistory.value=[...history,after]
   else pendingHistory.value=history.slice(0,-1)
 } catch(e) {pendingError.value=friendlyError(e)}
 finally {pendingLoading.value=false}
}
function chooseGameItem(item:WorldItem) {
 const category:CatalogCategory=item.itemClass===0?'consumable':item.itemClass===1?'container':[2,4].includes(item.itemClass)?'equipment':'other'
 Object.assign(product,blank(),{sku:'game-'+item.id,name:item.name,description:'游戏物品 #'+item.id,game_item_id:item.id,category,
   catalog_image:item.displayId>0?'/shop-art/game/'+item.displayId+'.png':'',cost:'',stock:''})
 fromPending.value=true
 openProduct()
}
async function submit(action:string,body:Record<string,unknown>,reset?:()=>void) {
 if(pending.value) return
 pending.value=true;notice.value='';feedback.value=''
 try { await $fetch('/api/sysadmin/'+action,{method:'POST',body}); reset?.(); await refresh(); feedback.value='操作已保存。' }
 catch(e) { notice.value=friendlyError(e) }
 finally { pending.value=false }
}
const states:Record<string,string>={not_created:'未建号',processing:'处理中',created:'已通过官方接口建号',needs_review:'待核对',pending:'待处理',sending:'发货中',sent:'已发货',review:'待核对'}
</script>

<template>
 <div class="frame page page-stack">
  <PortalHeading tag="SYSADMIN" title="管理后台" description="论坛、游戏账号状态、积分与商店管理。" />
  <div v-if="error" class="notice" role="alert">{{ friendlyError(error) }} <NuxtLink to="/account" class="text-link">前往账户</NuxtLink></div>
  <template v-else-if="data">
   <nav class="tabs" aria-label="后台板块">
    <button v-for="[key,title] in [['users','账号与积分'],['posts','论坛管理'],['pending-items','待上架游戏物品'],['goods','商品管理'],['orders','兑换订单']]" :key="key" type="button" class="tab" :class="{active:tab===key}" @click="switchTab(key!)">{{ title }}</button>
   </nav>
   <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
   <p v-if="feedback" class="success" role="status">{{ feedback }}</p>
   <section v-if="tab==='users'" class="panel section-card page-stack">
    <h2>社区账号及游戏建号状态</h2><p class="muted">游戏账号只显示建号状态和已核验的账号编号，不提供改密、封禁或删除。</p>
    <form class="actions" @submit.prevent="querySearch=search.trim()"><label>用户名或昵称 <input v-model="search" maxlength="50" class="search-field"></label><button class="button secondary">搜索</button></form>
    <form v-if="selected" class="form-grid" @submit.prevent="submit('points',{userId:selected.id,...points},()=>{selected=null;points.delta=0;points.reason=''})">
     <strong>调整 @{{ selected.username }} 的积分（当前：{{ selected.balance }}）</strong>
     <label>调整积分（正数充值，负数扣减）<input v-model.number="points.delta" type="number" min="-1000000" max="1000000" required></label>
     <label>原因<input v-model="points.reason" maxlength="150" required></label>
     <div class="actions"><button class="button primary" :disabled="pending">确认调整</button><button type="button" class="button quiet" @click="selected=null">取消</button></div>
    </form>
    <p v-if="!data.users.length" class="muted">没有符合条件的账号。</p>
    <ul class="mini-list"><li v-for="user in data.users" :key="user.id"><div><strong>{{ user.display_name }} · @{{ user.username }}</strong><br><span class="muted">{{ states[user.game_status] ?? user.game_status }} · {{ user.game_account_id ? "游戏账号 #"+user.game_account_id+" · " : "" }}{{ user.balance }} 积分</span></div><button type="button" class="button quiet" :disabled="!user.verified" @click="selected=user;points.delta=0;points.reason='';points.requestKey=newRequestKey()">调整积分</button></li></ul>
   </section>
   <section v-else-if="tab==='posts'" class="panel section-card page-stack">
    <h2>帖子管理</h2>
    <form v-if="moderation" class="form-grid" @submit.prevent="submit('post',{id:moderation.id,hidden:!moderation.hidden,reason:moderationReason},()=>{moderation=null;moderationReason=''})">
     <strong>{{ moderation.hidden ? '恢复' : '隐藏' }}：{{ moderation.title }}</strong><label>原因<input v-model="moderationReason" maxlength="150" required></label>
     <div class="actions"><button class="button primary" :disabled="pending">确认</button><button type="button" class="button quiet" @click="moderation=null">取消</button></div>
    </form>
    <ul class="mini-list"><li v-for="post in data.posts" :key="post.id"><div><strong>{{ post.title }}</strong><br><span class="muted">{{ post.author }} · {{ post.hidden ? '已隐藏' : '公开' }}</span></div><button class="button quiet" @click="moderation=post;moderationReason=''">{{ post.hidden ? '恢复' : '隐藏' }}</button></li></ul>
   </section>
   <section v-else-if="tab==='pending-items'" class="panel section-card page-stack">
    <h2>待上架游戏物品</h2>
    <p class="muted">只读查看游戏库中尚未登记为商品的物品。选择后填写价格和库存，不会自动上架。</p>
    <form class="actions" @submit.prevent="findPending()"><label>物品名称或 ID <input v-model="pendingTerm" class="search-field" maxlength="80"></label><button class="button secondary" :disabled="pendingLoading">搜索游戏物品</button></form>
    <p v-if="pendingError" role="alert" class="notice">{{ pendingError }}</p>
    <p v-else-if="pendingLoading" class="muted">读取游戏物品中…</p>
    <p v-else-if="pendingResults && !pendingResults.items.length" class="muted">没有未登记的匹配物品。</p>
    <ul v-if="pendingResults && !pendingLoading" class="mini-list">
     <li v-for="item in pendingResults.items" :key="item.id">
      <div class="pending-item"><StoreArtwork class="pending-art" :name="item.name" :src="item.displayId>0?'/shop-art/game/'+item.displayId+'.png':null"/><span><strong>{{ item.name }}</strong><br><span class="muted">物品 #{{ item.id }}</span></span></div>
      <button type="button" class="button quiet" @click="chooseGameItem(item)">填写上架资料</button>
     </li>
    </ul>
    <div class="actions" aria-label="物品分页"><button type="button" class="button quiet" :disabled="pendingLoading || pendingHistory.length===1" @click="findPending(-1)">上一页</button><span>第 {{ pendingHistory.length }} 页</span><button type="button" class="button quiet" :disabled="pendingLoading || pendingResults?.next==null" @click="findPending(1)">下一页</button></div>
   </section>
   <section v-else-if="tab==='goods'" class="panel section-card page-stack">
    <div class="section-header"><h2>商品管理</h2><div class="actions"><NuxtLink class="text-link" to="/sysadmin/heirlooms">传家宝上架工具 →</NuxtLink><button type="button" class="button primary" @click="addProduct">新建商品</button></div></div>
    <ul class="mini-list"><li v-for="item in data.products" :key="item.id"><div><strong>{{ item.name }} · {{ item.sku }}</strong><br><span class="muted">{{ item.active ? '已上架' : '已下架' }} · {{ catalogCategory(item.category).label }} · {{ item.cost }} 积分 · 库存 {{ item.stock }} · {{ item.game_service ? '原生角色服务' : item.game_item_id ? '物品 #'+item.game_item_id : '未关联游戏物品' }}</span></div><div class="actions"><button v-if="!item.game_service" class="button quiet" @click="edit(item)">编辑</button><button class="button quiet" :disabled="pending || (!item.active && !item.game_item_id && !item.game_service)" @click="submit('product-active',{id:item.id,active:!item.active})">{{ item.active ? '下架' : '上架' }}</button></div></li></ul>
   </section>
   <section v-else class="panel section-card page-stack">
    <h2>发货订单</h2>
    <p class="muted">结果待核对时，物品订单请检查游戏内邮件，角色服务请检查对应角色的登录服务状态。均不会自动重发。</p>
    <p v-if="!data.orders.length" class="muted">暂无订单。</p>
    <ul class="mini-list"><li v-for="order in data.orders" :key="order.id"><span>#{{ order.id }} · {{ order.character_name }} · {{ order.total_cost }} 积分 · 账号 #{{ order.user_id }} · {{ order.game_service ? storeServices[order.game_service]?.name : '邮件物品' }}</span><strong>{{ order.game_service && order.state==='sent' ? '服务已激活' : states[order.state] ?? order.state }}</strong></li></ul>
   </section>
   <dialog ref="productDialog" class="product-dialog panel section-card" aria-labelledby="product-dialog-title" @cancel.prevent="closeProduct" @close="resetProductDialog">
    <div class="section-header">
     <h2 id="product-dialog-title">{{ product.id ? '编辑商品' : fromPending ? '填写上架资料' : '新建商品' }}</h2>
     <button type="button" class="button quiet" :disabled="savingProduct" @click="closeProduct">关闭</button>
    </div>
    <p v-if="productError" class="notice" role="alert">{{ productError }}</p>
    <form class="form-grid" @submit.prevent="saveProduct">
     <fieldset class="form-grid product-fields" :disabled="savingProduct">
     <div class="split"><label>SKU<input v-model="product.sku" maxlength="50" required autofocus></label><label>名称<input v-model="product.name" maxlength="100" required></label></div>
     <label>说明<input v-model="product.description" maxlength="240" required></label>
     <div class="split"><label>积分价格<input v-model.number="product.cost" type="number" min="1" max="100000000" required></label><label>库存<input v-model.number="product.stock" type="number" min="0" max="100000000" required></label></div>
     <div class="split"><label>游戏物品 ID<input v-model.number="product.game_item_id" type="number" min="1" max="4294967295" required></label><label>每份发货数量<input v-model.number="product.game_item_count" type="number" min="1" max="1000" required></label></div>
     <div class="split"><label>商品分类<select v-model="product.category"><option v-for="entry in catalogCategories" :key="entry.key" :value="entry.key">{{ entry.label }}</option></select></label><label>商品标签（选填）<input v-model="product.catalog_tag" maxlength="40" placeholder="例如：物理系"></label></div>
     <div class="split"><label>原积分价（选填）<input v-model.number="product.compare_cost" type="number" :min="Number(product.cost)+1" max="100000000" placeholder="留空不显示划线价"></label><label>商品图路径（选填）<input v-model="product.catalog_image" maxlength="240" placeholder="/shop-art/example.webp"></label></div>
      <label class="check"><input v-model="product.active" type="checkbox"> 上架</label>
     </fieldset>
     <div class="actions"><button class="button primary" :disabled="savingProduct">{{ savingProduct ? '保存中…' : '保存商品' }}</button><button type="button" class="button quiet" :disabled="savingProduct" @click="closeProduct">取消</button></div>
    </form>
   </dialog>
  </template>
 </div>
</template>

<style scoped>
.pending-item{display:flex;align-items:center;gap:10px}.pending-art{width:48px;flex:none}
.check{display:flex !important;align-items:center;gap:.5rem}
.check input{width:auto}
.search-field{background:#0d1628;border:1px solid var(--border);border-radius:6px;padding:6px}
.product-dialog{position:fixed;margin:auto;width:min(44rem,calc(100% - 2rem));max-width:none;max-height:calc(100dvh - 2rem);overflow:auto;overscroll-behavior:contain;background:#111b2d;color:inherit}
.product-dialog::backdrop{background:#040a14b8}
.product-fields{min-width:0}
.product-dialog .notice{margin-bottom:1rem}
:global(html:has(.product-dialog[open])){overflow:hidden;scrollbar-gutter:stable}
</style>
