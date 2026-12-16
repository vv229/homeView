<script lang="ts">
import type { GameItemTooltip } from '~/shared/item-tooltip'
const requestCache=new Map<number,{expires:number;result:Promise<{item:GameItemTooltip|null}>}>()
</script>

<script setup lang="ts">
import type { StoreService } from '~/shared/store-services'
import { catalogCategory } from '~/shared/store-catalog'
import { nfuItemUrl, type NfuReference } from '~/shared/nfu-reference'
const props=defineProps<{product:{id:number;name:string;description:string;category:string;game_item_id:number|null;game_item_count:number;game_service:StoreService|null};
  anchor:HTMLElement; pinned:boolean}>()
const emit=defineEmits<{close:[];enter:[];leave:[]}>()
const box=ref<HTMLElement|null>(null)
const position=ref({top:0,left:0,maxHeight:200,maxWidth:320,twoColumns:false,visibility:'hidden' as 'hidden'|'visible'})
const item=shallowRef<GameItemTooltip|null>(null)
const loading=ref(false)
const reference=shallowRef<NfuReference|null>(null)
const referenceLoading=ref(false)
const referenceId=computed(()=>{
  const id=props.product.game_item_id
  return id&&Number.isSafeInteger(id)&&id>0&&id<=16777215&&!props.product.game_service?id:null
})
watch([()=>props.product.id,referenceId],async([id,gameId],_,cleanup)=>{
  reference.value=null;referenceLoading.value=false
  if(!gameId)return
  const controller=new AbortController()
  cleanup(()=>controller.abort())
  referenceLoading.value=true
  try {
    const result=await $fetch<{reference:NfuReference|null}>('/api/shop/'+id+'/nfu',{signal:controller.signal,retry:0})
    if(!controller.signal.aborted)reference.value=result.reference
  }catch { /* An unavailable reference does not change the local tooltip. */ }
  finally { if(!controller.signal.aborted)referenceLoading.value=false }
},{immediate:true})
const qualityColors=['#c4c4c4','#fff','#4de640','#58aeff','#ca8dff','#ffa54b','#ff857d','#f1ce85']
let frame=0, observer:ResizeObserver|undefined
function reflow() {
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(()=>{
    if(!box.value || !props.anchor.isConnected) {emit('close');return}
    const vv=window.visualViewport
    const x=vv?.offsetLeft??0, y=vv?.offsetTop??0
    const vw=vv?.width??window.innerWidth, vh=vv?.height??window.innerHeight
    const margin=8, gap=7
    const anchor=props.anchor.getBoundingClientRect()
    if(anchor.bottom<y||anchor.top>y+vh||anchor.right<x||anchor.left>x+vw) {emit('close');return}
    const height=Math.min(box.value.scrollHeight+2,vh-margin*2)
    const twoColumns=!!referenceId.value&&vw>=660
    const width=Math.min(twoColumns?640:320,vw-margin*2)
    const beside=anchor.right+width+gap<=x+vw-margin || anchor.left-width-gap>=x+margin
    let left=anchor.right+gap, top=anchor.top
    if(beside) {
      if(left+width>x+vw-margin) left=anchor.left-width-gap
    } else {
      left=anchor.left
      top=anchor.bottom+gap+height<=y+vh-margin ? anchor.bottom+gap : anchor.top-height-gap
      if(top<y+margin && anchor.bottom+gap<y+vh-margin) top=anchor.bottom+gap
    }
    position.value={
      top:Math.max(y+margin,Math.min(top,y+vh-margin-height)),
      left:Math.max(x+margin,Math.min(left,x+vw-margin-width)),
      maxHeight:Math.max(1,vh-margin*2),maxWidth:width,twoColumns,visibility:'visible',
    }
  })
}
function dismiss(event:KeyboardEvent) {if(event.key==='Escape'){event.preventDefault();emit('close')}}
function outside(event:PointerEvent) {
  if(props.pinned && event.target instanceof Node && !box.value?.contains(event.target) && !props.anchor.contains(event.target)) emit('close')
}
watch(()=>props.product.id,async (id,_,cleanup)=>{
  let canceled=false
  cleanup(()=>{canceled=true})
  item.value=null;loading.value=false
  if(!props.product.game_item_id) return
  loading.value=true
  let cached=requestCache.get(id)
  if(!cached || cached.expires<Date.now()) {
    if(requestCache.size>=64) requestCache.delete(requestCache.keys().next().value!)
    const entry={expires:Date.now()+60000,result:$fetch<{item:GameItemTooltip|null}>('/api/shop/'+id).catch(()=>{
      entry.expires=Date.now()+5000;return {item:null}
    })}
    cached=entry;requestCache.set(id,entry)
  }
  const detail=await cached.result
  if(!canceled) {item.value=detail.item;loading.value=false;await nextTick();reflow()}
},{immediate:true})
watch(()=>props.anchor,reflow,{flush:'post'})
watch(()=>props.pinned,async pinned=>{if(pinned){await nextTick();box.value?.focus({preventScroll:true})}})
onMounted(()=>{
  observer=new ResizeObserver(reflow)
  if(box.value) observer.observe(box.value)
  window.addEventListener('resize',reflow)
  window.addEventListener('scroll',reflow,{capture:true,passive:true})
  window.visualViewport?.addEventListener('resize',reflow)
  window.visualViewport?.addEventListener('scroll',reflow)
  document.addEventListener('keydown',dismiss)
  document.addEventListener('pointerdown',outside)
  reflow()
  if(props.pinned) box.value?.focus({preventScroll:true})
})
onBeforeUnmount(()=>{
  observer?.disconnect()
  cancelAnimationFrame(frame)
  window.removeEventListener('resize',reflow)
  window.removeEventListener('scroll',reflow,true)
  window.visualViewport?.removeEventListener('resize',reflow)
  window.visualViewport?.removeEventListener('scroll',reflow)
  document.removeEventListener('keydown',dismiss)
  document.removeEventListener('pointerdown',outside)
})
</script>
<template>
  <Teleport to="body">
    <div id="shop-item-details" ref="box" class="wow-tt" :class="{'wow-tt-dual':position.twoColumns}" :role="pinned?'dialog':'tooltip'"
      :aria-labelledby="pinned?'shop-item-details-title':undefined" :tabindex="pinned?-1:undefined"
      :style="{top:position.top+'px',left:position.left+'px',maxHeight:position.maxHeight+'px',width:position.maxWidth+'px',visibility:position.visibility}"
      @pointerenter="emit('enter')" @pointerleave="emit('leave')">
      <div class="tt-panel">
      <button v-if="pinned" type="button" class="tt-close" aria-label="关闭物品详情" @click="emit('close')">×</button>
      <strong id="shop-item-details-title" class="tt-title" :style="{color:item ? qualityColors[item.quality] : '#ffe293'}">{{ item?.name || product.name }}</strong>
      <template v-if="item">
        <div v-if="item.itemLevel" class="tt-level">物品等级 {{ item.itemLevel }}</div>
        <div v-if="item.binding">{{ item.binding }}</div>
        <div v-if="item.unique">唯一装备</div>
        <div v-if="item.slot || item.kind" class="tt-split"><span>{{ item.slot }}</span><span>{{ item.kind }}</span></div>
        <div v-for="(damage,i) in item.damage" :key="i" class="tt-split"><span>{{ damage.range }} {{ damage.school }}伤害</span><span v-if="i===0 && item.speed>0">速度 {{ item.speed.toFixed(2) }}</span></div>
        <div v-if="item.armor">{{ item.armor }} 点护甲</div>
        <div v-if="item.block">{{ item.block }} 格挡</div>
        <div v-for="(stat,i) in item.stats" :key="i">{{ stat.value>0 ? '+' : '' }}{{ stat.value }} {{ stat.label }}</div>
        <div v-if="item.races.length">种族 / 阵营：{{ item.races.join('、') }}</div>
        <div v-if="item.classes.length">职业：{{ item.classes.join('、') }}</div>
        <div v-if="item.requiredLevel">需要等级 {{ item.requiredLevel }}</div>
        <div v-if="item.scaling" class="tt-muted">属性随角色等级变化，实际数值以游戏内为准。</div>
        <div v-for="(effect,i) in item.effects" :key="i" class="tt-effect">{{ effect.label }}：法术 #{{ effect.id }}</div>
        <div v-if="item.description" class="tt-flavor">“{{ item.description }}”</div>
        <div class="tt-muted">物品 #{{ item.itemId }}<template v-if="product.game_item_count>1"> · 每份 {{ product.game_item_count }} 件</template></div>
      </template>
      <template v-else>
        <div>{{ catalogCategory(product.category).label }}</div>
        <div v-if="product.description">{{ product.description }}</div>
        <div v-if="product.game_service" class="tt-effect">服务将在角色下次登录时生效。</div>
        <div v-else-if="loading" class="tt-muted" role="status">读取游戏物品详情中…</div>
        <div v-else-if="product.game_item_id" class="tt-muted">游戏物品 #{{ product.game_item_id }} · 暂无模板详情</div>
        <div v-else class="tt-muted">演示商品，不发送游戏物品。</div>
      </template>
      </div>
      <section v-if="referenceId" class="tt-panel tt-reference" aria-label="NFU 参考">
        <header class="tt-reference-heading"><strong>NFU 参考</strong><a :href="nfuItemUrl(referenceId)" target="_blank" rel="noopener noreferrer">打开原页 ↗</a></header>
        <p class="tt-muted">第三方资料，仅供对照；实际属性以本服为准。</p>
        <p v-if="referenceLoading" class="tt-muted" role="status">正在实时读取 NFU…</p>
        <div v-else-if="reference">
          <div v-for="(row,i) in reference.lines" :key="i" :class="'tt-nfu-'+row.tone">{{ row.text }}</div>
        </div>
        <p v-else class="tt-muted">NFU 暂不可用，可打开原页查看。</p>
      </section>
    </div>
  </Teleport>
</template>
<style scoped>
.wow-tt{z-index:1000;position:fixed;display:grid;grid-template-columns:minmax(0,1fr);gap:8px;overflow:auto;box-sizing:border-box;overscroll-behavior:contain}.wow-tt-dual{grid-template-columns:repeat(2,minmax(0,1fr))}.tt-panel{position:relative;min-width:0;padding:12px 14px;border:1px solid #a69b65;border-radius:7px;color:#f7f6ff;line-height:1.45;font-size:.88rem;background:linear-gradient(155deg,#101730,#080b1c 62%);box-shadow:inset 0 0 0 2px #182039,0 8px 28px #000a;overflow-wrap:anywhere}
.tt-reference{border-color:#6d94bd}.tt-reference-heading{display:flex;align-items:center;justify-content:space-between;gap:7px}.tt-reference-heading a{color:#9ed6ff;font-size:.76rem}.tt-nfu-title{color:#d9a4ff;font-weight:700}.tt-nfu-effect{color:#86f486}.tt-nfu-muted{color:#bcbbce}.wow-tt:focus{outline:1px solid #d8c68e}.tt-title{display:block;font-size:1.05rem;padding-right:20px;margin-bottom:3px}.tt-split{display:flex;justify-content:space-between;gap:10px}.tt-level,.tt-flavor{color:#ffe293}.tt-effect{color:#86f486}.tt-muted{color:#bcbbce;font-size:.8rem;margin-top:4px}.tt-close{position:absolute;right:6px;top:4px;width:28px;height:28px;color:#fff;border-radius:4px;background:#29334f}
</style>
