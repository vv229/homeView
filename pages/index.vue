<script setup lang="ts">
import { announcementLabels, shortDate, type Notice, type Post, type Game } from '~/shared/community'
useSeoMeta({ title:'首页', description:'AzerothCore 玩家社区。浏览公告、攻略、游戏数据及积分商店。' })
type HomeData = {announcements:Notice[];featured:Post[];game:Game}
const { data: home, error } = await useFetch<HomeData>('/api/community/home')
const { data: gameOnly } = await useFetch<Game>('/api/community/game', { server:true })
const game = computed(() => gameOnly.value ?? home.value?.game)
usePortalLiveRefresh(async signal => {
  try {
    const next = await $fetch<HomeData>('/api/community/home',{signal})
    if (signal.aborted) return
    home.value = next
    gameOnly.value = next.game
    error.value = null
  } catch {
    if (signal.aborted) return
    const next = await $fetch<Game>('/api/community/game',{signal})
    if (!signal.aborted) gameOnly.value = next
  }
})
const metrics = computed(() => [
  { title:'服务器状态', value:game.value?.status.state === 'online' ? '运行中' : game.value?.status.state === 'offline' ? '离线' : game.value?.status.state === 'connected' ? '已接入数据' : game.value?.status.state === 'unavailable' ? '读取失败' : '未接入', icon:'lucide:activity' },
  { title:'在线人数', value:game.value?.status.online ?? '—', icon:'lucide:users' },
  { title:'当前阶段', value:game.value?.status.phase || '—', icon:'lucide:flag' },
  { title:'上报运行时间', value:game.value?.status.uptime || '—', icon:'lucide:timer' },
])
</script>
<template>
  <LandingHero :launch="game?.links.launch" />
  <div class="frame home-flow">
    <section class="metrics" aria-label="服务器概况">
      <article v-for="item in metrics" :key="item.title" class="metric panel"><span class="icon-tile"><Icon :name="item.icon" /></span><div><span>{{ item.title }}</span><strong v-if="item.icon === 'lucide:flag'"><NuxtLink to="/announcements/progression">{{ item.value }}</NuxtLink></strong><strong v-else>{{ item.value }}</strong></div></article>
    </section>
    <p v-if="error" class="notice">社区数据库未连接，公告与论坛暂不可读。</p>
    <div class="split">
      <section class="panel section-card">
        <div class="section-header"><h2><Icon name="lucide:megaphone" /> 最新公告</h2><NuxtLink to="/announcements">查看全部 <Icon name="lucide:arrow-right" /></NuxtLink></div>
        <NuxtLink v-for="item in home?.announcements" :key="item.id" :to="'/announcements/'+item.slug" class="list-row">
          <span class="badge">{{ announcementLabels[item.category] }}</span><span class="row-title">{{ item.title }}</span><time>{{ shortDate(item.published_at) }}</time>
        </NuxtLink>
        <PortalEmpty v-if="!home?.announcements.length" :title="error ? '暂无法加载' : '暂无已发布公告'" />
      </section>
      <section class="panel section-card">
        <div class="section-header"><h2><Icon name="lucide:messages-square" /> 论坛精华</h2><NuxtLink to="/forum">进入论坛 <Icon name="lucide:arrow-right" /></NuxtLink></div>
        <NuxtLink v-for="item in home?.featured" :key="item.id" :to="'/forum/'+item.id" class="list-row">
          <span class="badge purple">{{ item.category_name }}</span><span class="row-title">{{ item.title }}</span><span class="muted">{{ item.replies }} 回复</span>
        </NuxtLink>
        <PortalEmpty v-if="!home?.featured.length" :title="error ? '暂无法加载' : '暂无精华帖子'" />
      </section>
    </div>
    <div class="split">
      <PortalAchievements :items="game?.achievements || []" :state="game?.status.state" />
      <section class="panel section-card"><div class="section-header"><h2><Icon name="lucide:users" /> 在线玩家</h2><NuxtLink to="/database?view=online">玩家列表 <Icon name="lucide:arrow-right" /></NuxtLink></div>
        <div v-for="player in game?.players" :key="player.name" class="list-row"><strong>{{ player.name }}</strong><span>{{ player.race }} · {{ player.level }} 级</span></div>
        <PortalEmpty v-if="!game?.players.length" :title="game?.status.state === 'unconfigured' ? '尚未接入游戏数据' : game?.status.state === 'unavailable' ? '暂时无法读取游戏数据' : '暂无在线玩家'" />
      </section>
    </div>
    <section id="getting-started" class="panel section-card guide"><p class="kicker">START HERE</p><h2>从营地出发</h2>
      <p>本站为独立玩家社区。社区账号用于参与论坛和兑换积分，不等于游戏账号。</p>
      <div class="actions"><NuxtLink class="button secondary" to="/account?mode=register">加入社区 <Icon name="lucide:arrow-right" /></NuxtLink><NuxtLink class="button quiet" to="/forum?category=feedback">获取帮助</NuxtLink></div>
    </section>
  </div>
</template>
