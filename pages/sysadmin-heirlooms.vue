<script setup lang="ts">
import { friendlyError } from '~/shared/community'
definePageMeta({path:'/sysadmin/heirlooms'})
useSeoMeta({title:'批量导入传家宝',robots:'noindex, nofollow'})
type Preview={total:number;existing:number;skuConflict:number;preview:string;items:{id:number;name:string;displayId:number;weapon:boolean}[]}
const {data,error,status,refresh}=await useFetch<Preview>('/api/sysadmin/heirlooms')
const weaponCost=ref(20),otherCost=ref(10),stock=ref(0),publish=ref(false)
const saving=ref(false),notice=ref(''),result=ref('')
async function submit() {
  if(saving.value||!data.value?.items.length) return
  saving.value=true;notice.value='';result.value=''
  try {
    const saved=await $fetch<{created:number;active:boolean}>('/api/sysadmin/heirlooms',{method:'POST',body:{
      preview:data.value.preview, mode:publish.value?'publish':'draft',confirmPublish:publish.value,
      weaponCost:weaponCost.value,otherCost:otherCost.value,stock:stock.value,
    }})
    result.value='已'+(saved.active?'上架':'保存草稿')+' '+saved.created+' 件传家宝。已有商品保持原样。'
    publish.value=false
    await refresh()
  } catch(e) {
    notice.value=friendlyError(e)
  } finally {saving.value=false}
}
</script>
<template>
  <div class="frame page page-stack">
    <NuxtLink class="text-link" to="/sysadmin">返回 SysAdmin</NuxtLink>
    <PortalHeading tag="SYSADMIN" title="批量导入传家宝" description="从当前游戏库读取传家宝。只处理暂未登记的游戏物品，不更改已有商品。" />
    <section class="panel section-card page-stack">
      <div class="actions"><button class="button secondary" :disabled="saving || status==='pending'" @click="refresh()">重新预览</button></div>
      <p v-if="error" class="notice" role="alert">{{ friendlyError(error) }}</p>
      <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
      <p v-if="result" class="success" role="status">{{ result }}</p>
      <template v-if="data && !error">
        <p>游戏库共 <strong>{{ data.total }}</strong> 件，待导入 <strong>{{ data.items.length }}</strong> 件，已有商品 <strong>{{ data.existing }}</strong> 件。</p>
        <p v-if="data.skuConflict" class="notice">有 {{ data.skuConflict }} 件因商品 SKU 已被使用而跳过，请在「商品管理」核对。</p>
        <form v-if="data.items.length" class="form-grid" @submit.prevent="submit">
          <div class="split"><label>武器价格（积分）<input v-model.number="weaponCost" type="number" min="1" max="100000000" required></label><label>其他传家宝价格（积分）<input v-model.number="otherCost" type="number" min="1" max="100000000" required></label></div>
          <label>每种商品库存<input v-model.number="stock" type="number" :min="publish ? 1 : 0" max="100000000" required></label>
          <label class="check"><input v-model="publish" type="checkbox"> 确认按以上价格和库存立即上架全部待导入商品</label>
          <p class="muted">不勾选就保存为未上架草稿（默认零库存）；可在商品管理单件核实后上架。立即上架需要填写正库存。</p>
          <div class="actions"><button class="button primary" :disabled="saving || status==='pending'">{{ publish ? '批量上架' : '批量保存草稿' }}</button></div>
        </form>
        <details v-if="data.items.length" open><summary>本次将导入的物品（{{ data.items.length }} 件）</summary>
          <ul class="mini-list preview-list"><li v-for="item in data.items" :key="item.id">
            <StoreArtwork class="item-art" :name="item.name" category="heirloom" :src="item.displayId>0 ? '/shop-art/game/'+item.displayId+'.png' : null" />
            <span>{{ item.name }} <span class="muted">#{{ item.id }}</span></span>
            <span>{{ item.weapon ? weaponCost : otherCost }} 积分</span>
          </li></ul>
        </details>
      </template>
    </section>
  </div>
</template>
<style scoped>
.check{display:flex !important;align-items:center;gap:.5rem}.check input{width:auto}
.preview-list{max-height:25rem;overflow:auto}.preview-list li{display:grid;grid-template-columns:36px 1fr auto;gap:.75rem;align-items:center}.item-art{width:36px}
</style>
