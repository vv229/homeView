<script setup lang="ts">
import { type Game, type Hero, friendlyError } from '~/shared/community'
useSeoMeta({title:'数据库'})
const route = useRoute()
const tabs = [
  { id:'armory', title:'英雄榜', icon:'lucide:shield', description:'查看角色资料与游戏进度。' },
  { id:'online', title:'在线玩家', icon:'lucide:users', description:'查看当前在线角色。' },
  { id:'map', title:'在线地图', icon:'lucide:map', description:'打开服务器公开地图。' },
  { id:'dkp', title:'DKP 查询', icon:'lucide:chart-no-axes-column', description:'查询团本积分与记录。' },
] as const
const view = computed(() => tabs.find(tab => tab.id === route.query.view) ?? tabs[0])
const { data:game, error } = await useFetch<Game>('/api/community/game')
const search=ref(typeof route.query.name==='string' ? route.query.name : '')
const armoryQuery = computed(() => ({name:view.value.id==='armory' ? route.query.name : undefined,guid:view.value.id==='armory' ? route.query.guid : undefined}))
type ArmoryData = {configured:boolean;items:Hero[];profile:Hero|null;equipment:{slot:number;itemId:number;name:string;level:number}[]}
const {data:armory,error:armoryError}=await useFetch<ArmoryData>('/api/community/armory',{query:armoryQuery})
usePortalLiveRefresh(async signal => {
  if (view.value.id==='armory') {
    const query=armoryQuery.value, path=route.fullPath
    const next=await $fetch<ArmoryData>('/api/community/armory',{query,signal})
    if (!signal.aborted && route.fullPath===path) {
      armory.value=next
      armoryError.value=null
    }
  } else if (view.value.id==='online') {
    const next=await $fetch<Game>('/api/community/game',{signal})
    if (!signal.aborted) {
      game.value=next
      error.value=null
    }
  }
})
const searchArmory=() => navigateTo({query:{view:'armory',name:search.value.trim() || undefined}})
const link = computed(() => view.value.id === 'map' ? game.value?.links.map : view.value.id === 'dkp' ? game.value?.links.dkp : null)
</script>
<template>
  <div class="frame page">
    <PortalHeading tag="REALM DATA" title="数据库" description="一个入口查看角色、在线状态、地图与团本积分。" />
    <nav class="tabs" aria-label="数据库板块">
      <NuxtLink v-for="tab in tabs" :key="tab.id" class="tab" :class="{active:view.id===tab.id}" :to="{query:{view:tab.id}}"><Icon :name="tab.icon" /> {{ tab.title }}</NuxtLink>
    </nav>
    <section class="panel section-card">
      <div class="section-header"><h2><Icon :name="view.icon" /> {{ view.title }}</h2></div>
      <p class="muted">{{ view.description }}</p>
      <p v-if="error" class="notice" role="alert">{{ friendlyError(error) }}</p>
      <template v-else-if="view.id==='armory'">
        <form class="form-grid mt-4" @submit.prevent="searchArmory"><label>角色名称<input v-model="search" maxlength="12" placeholder="按角色名称开头搜索"></label><div><button class="button secondary" type="submit">查询</button></div></form>
        <p v-if="armoryError" class="notice mt-4" role="alert">{{ friendlyError(armoryError) }}</p>
        <PortalEmpty v-else-if="!armory?.configured" title="尚未接入游戏数据库" />
        <div v-else-if="armory.profile" class="mt-4">
          <h3>{{ armory.profile.name }} · {{ armory.profile.level }} 级 {{ armory.profile.race }} {{ armory.profile.className }}</h3>
          <ul v-if="armory.equipment.length" class="mini-list"><li v-for="item in armory.equipment" :key="item.slot"><span>{{ item.name }}</span><span>物品等级 {{ item.level }}</span></li></ul>
          <PortalEmpty v-else title="暂无可展示的装备" />
          <NuxtLink class="text-link" :to="{query:{view:'armory',name:route.query.name}}">返回角色列表</NuxtLink>
        </div>
        <ul v-else-if="armory.items.length" class="mini-list mt-4">
          <li v-for="item in armory.items" :key="item.guid">
            <NuxtLink class="text-link" :to="{query:{view:'armory',name:route.query.name,guid:item.guid}}">{{ item.name }}</NuxtLink><span>{{ item.race }} · {{ item.className }} · {{ item.level }} 级</span>
          </li>
        </ul>
        <PortalEmpty v-else title="未找到角色" />
      </template>
      <a v-else-if="link" class="button primary mt-4" :href="link" target="_blank" rel="noopener noreferrer">打开{{ view.title }} <Icon name="lucide:arrow-up-right" /></a>
      <template v-else-if="view.id==='online'">
        <p v-if="game?.status.state==='connected'" class="muted mt-4">游戏库记录在线 {{ game.status.online }} 人，最多显示 50 位。</p>
        <ul v-if="game?.players.length" class="mini-list mt-4">
          <li v-for="player in game.players" :key="player.guid"><NuxtLink class="text-link" :to="{query:{view:'armory',guid:player.guid}}">{{ player.name }}</NuxtLink><span>{{ player.race }} · {{ player.className }} · {{ player.level }} 级</span></li>
        </ul>
        <PortalEmpty v-else :title="game?.status.state==='unavailable' ? '暂时无法读取游戏数据' : game?.status.state==='unconfigured' ? '尚未接入游戏数据库' : '暂无在线玩家'" />
      </template>
      <PortalEmpty v-else title="尚未配置服务地址" description="地图和 DKP 需要独立服务；当前不展示模拟数据。" />
    </section>
  </div>
</template>
