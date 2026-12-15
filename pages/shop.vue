<script setup lang="ts">
import { type Product, type Order, type Viewer, shortDate, friendlyError } from '~/shared/community'
useSeoMeta({title:'积分商店'})
const { data, error, status, refresh } = await useFetch<{products:Product[];user:Viewer|null;balance:number|null;orders:Order[]}>('/api/community/shop')
const { pending, message, feedback, submit } = useCommunityMutation()
const selected = ref<Product | null>(null)
const requestKeys = new Map<number,string>()
function select(item:Product) { selected.value = item; message.value=''; feedback.value='' }
function redeem() {
  const item = selected.value
  if (!item) return
  const requestKey = requestKeys.get(item.id) ?? crypto.randomUUID()
  requestKeys.set(item.id,requestKey)
  return submit('redeem',{id:item.id,requestKey},async () => {
    selected.value=null; requestKeys.delete(item.id); await refresh(); feedback.value='兑换成功，记录已保存。'
  })
}
</script>
<template>
  <div class="frame page page-stack">
    <PortalHeading tag="REWARDS EXCHANGE" title="积分商店" description="用社区积分兑换商品，并查看个人兑换记录。" />
    <section class="panel section-card account-summary">
      <div><span class="muted">可用社区积分</span> <strong class="points">{{ data?.balance ?? '—' }}</strong></div>
      <NuxtLink v-if="!data?.user" class="button secondary" to="/account?returnTo=/shop">登录查看余额</NuxtLink>
      <NuxtLink v-else class="text-link" to="/account">查看积分流水 <Icon name="lucide:arrow-right" /></NuxtLink>
    </section>
    <p v-if="error" class="notice" role="alert">{{ friendlyError(error) }}</p>
    <p v-else-if="status==='pending'" class="muted" role="status">正在加载商店…</p>
    <p v-if="message" class="notice" role="alert">{{ message }}</p>
    <p v-if="feedback" class="success" role="status">{{ feedback }}</p>
    <section v-if="selected" class="panel section-card page-stack" aria-label="确认兑换">
      <h2>确认兑换「{{ selected.name }}」？</h2>
      <p class="muted">此操作将扣除 {{ selected.cost }} 社区积分。</p>
      <div class="actions"><button class="button primary" :disabled="pending" @click="redeem">确认兑换</button><button class="button quiet" :disabled="pending" @click="selected=null; message=''">取消</button></div>
    </section>
    <section v-if="data?.products.length" class="tile-grid" aria-label="在售商品">
      <article v-for="item in data.products" :key="item.id" class="panel tile">
        <span class="icon-tile"><Icon name="lucide:gift" /></span><h2>{{ item.name }}</h2><p>{{ item.description }}</p>
        <div class="inline-detail"><strong class="points">{{ item.cost }} <small>积分</small></strong><span class="muted">剩余 {{ item.stock }}</span></div>
        <button v-if="data.user" type="button" class="button secondary mt-3" :disabled="pending || !item.stock || (data.balance ?? 0) < item.cost" @click="select(item)">{{ !item.stock ? '已兑完' : (data.balance ?? 0) < item.cost ? '积分不足' : '兑换' }}</button>
        <NuxtLink v-else class="button secondary mt-3" to="/account?returnTo=/shop">登录后兑换</NuxtLink>
      </article>
    </section>
    <section v-else-if="!error && status!=='pending'" class="panel"><PortalEmpty title="暂时没有上架商品" /></section>
    <section v-if="data?.user" class="panel section-card">
      <div class="section-header"><h2>最近兑换记录</h2></div>
      <PortalEmpty v-if="!data.orders.length" title="暂无兑换记录" />
      <ul v-else class="mini-list"><li v-for="item in data.orders" :key="item.id"><strong>{{ item.product_name }}</strong><span>{{ item.cost }} 积分 · {{ shortDate(item.created_at) }}</span></li></ul>
    </section>
  </div>
</template>
