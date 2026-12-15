<script setup lang="ts">
import { announcementLabels, shortDate, friendlyError, type Notice, type Paged } from '~/shared/community'
useSeoMeta({ title:'公告' })
const route = useRoute()
const category = computed(() => typeof route.query.category === 'string' && announcementLabels[route.query.category] ? route.query.category : '')
const query = computed(() => ({ category:category.value, page:route.query.page || 1 }))
const { data, error, status } = await useFetch<Paged<Notice>>('/api/community/announcements', { query })
usePortalLiveRefresh(async signal=>{
  const at=route.fullPath
  const updated=await $fetch<Paged<Notice>>('/api/community/announcements',{query:query.value,signal})
  if(route.fullPath===at) data.value=updated
})
</script>
<template>
  <div class="frame page">
    <PortalHeading tag="COMMUNITY BULLETIN" title="公告" description="查看版本更新、维护计划、开发日志与封号记录。" />
    <nav class="tabs" aria-label="公告分类">
      <NuxtLink class="tab" :class="{active:!category}" to="/announcements">全部公告</NuxtLink>
      <NuxtLink v-for="(label,key) in announcementLabels" :key="key" class="tab" :class="{active:category===key}" :to="{query:{category:key}}">{{ label }}</NuxtLink>
      <NuxtLink class="tab" to="/announcements/progression"><Icon name="lucide:flag" /> 渐进计划</NuxtLink>
    </nav>
    <section class="panel section-card" aria-label="公告列表">
      <p v-if="error" class="notice" role="alert">{{ friendlyError(error) }}</p>
      <p v-else-if="status==='pending'" class="muted" role="status">正在加载公告…</p>
      <PortalEmpty v-else-if="!data?.items.length" title="该分类暂无公告" />
      <article v-for="item in data?.items" :key="item.id" class="stack-row">
        <div class="meta"><span class="badge">{{ announcementLabels[item.category] }}</span><time>{{ shortDate(item.published_at) }}</time></div>
        <NuxtLink :to="'/announcements/'+item.slug"><h2>{{ item.title }}</h2></NuxtLink>
        <p>{{ item.summary }}</p>
      </article>
      <PortalPager v-if="data" :page="data.page" :next="data.next" />
    </section>
  </div>
</template>
