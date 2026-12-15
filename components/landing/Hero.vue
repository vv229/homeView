<script setup lang="ts">
defineProps<{ launch?: string | null }>()
</script>
<template>
  <section class="hero">
    <div class="hero-art" aria-hidden="true"></div>
    <div class="hero-grid" aria-hidden="true"></div>
    <div class="frame hero-inner">
      <p class="kicker"><span class="beacon"></span> AZEROTHCORE · 玩家社区</p>
      <h1>重返艾泽拉斯<span>开启新的冒险</span></h1>
      <p class="hero-lede">重聚老朋友，寻找新队友。服务器公告、游戏数据和玩家攻略，都在这里。</p>
      <div class="actions">
        <a v-if="launch" class="button primary" :href="launch"><Icon name="lucide:swords" /> 进入游戏 <Icon name="lucide:arrow-up-right" /></a>
        <NuxtLink v-else class="button primary" to="/#getting-started"><Icon name="lucide:swords" /> 新手指南 <Icon name="lucide:arrow-up-right" /></NuxtLink>
        <NuxtLink class="button secondary" to="/account?mode=register">注册社区账号 <Icon name="lucide:arrow-right" /></NuxtLink>
      </div>
    </div>
  </section>
</template>
