<script setup lang="ts">
import { type Game, friendlyError } from '~/shared/community'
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
      <a v-else-if="link" class="button primary mt-4" :href="link" target="_blank" rel="noopener noreferrer">打开{{ view.title }} <Icon name="lucide:arrow-up-right" /></a>
      <ul v-else-if="view.id==='online' && game?.players.length" class="mini-list mt-4">
        <li v-for="player in game.players" :key="player.name"><strong>{{ player.name }}</strong><span>{{ player.race }} · {{ player.level }} 级</span></li>
      </ul>
      <PortalEmpty v-else :title="view.id==='map' || view.id==='dkp' ? '尚未配置服务地址' : '尚未接入游戏数据库'" description="社区数据与游戏数据分开管理，不显示模拟在线数据。" />
    </section>
  </div>
</template>
