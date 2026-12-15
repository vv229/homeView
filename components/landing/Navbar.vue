<script setup lang="ts">
const menu = ref(false)
const route = useRoute()
watch(() => route.fullPath, () => { menu.value = false })
const sections = [
  ['首页','/','lucide:house'], ['公告','/announcements','lucide:megaphone'], ['数据库','/database','lucide:database'],
  ['论坛','/forum','lucide:messages-square'], ['积分商店','/shop','lucide:shopping-bag'], ['我的账户','/account','lucide:user-round'],
]
</script>
<template>
  <header class="topbar">
    <div class="frame top-inner">
      <NuxtLink to="/" class="brand" aria-label="艾泽拉斯社区首页">
        <span class="brand-mark"><Icon name="lucide:orbit" /></span>
        <span>艾泽拉斯<span class="brand-sub">AZEROTH COMMUNITY</span></span>
      </NuxtLink>
      <button class="menu-button" type="button" :aria-expanded="menu" aria-controls="primary-navigation" @click="menu = !menu">
        <Icon :name="menu ? 'lucide:x' : 'lucide:menu'" /> <span>{{ menu ? '关闭' : '菜单' }}</span>
      </button>
      <nav id="primary-navigation" class="top-nav" :class="{ open:menu }" aria-label="主导航">
        <NuxtLink v-for="[label,url,icon] in sections" :key="url" :to="url" :class="{ selected:url === '/' ? route.path === '/' : route.path === url || route.path.startsWith(url + '/') }">
          <Icon :name="icon" /> {{ label }}
        </NuxtLink>
      </nav>
    </div>
  </header>
</template>
