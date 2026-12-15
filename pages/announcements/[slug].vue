<script setup lang="ts">
import { announcementLabels, shortDate, friendlyError, type Notice } from '~/shared/community'
const route = useRoute()
const { data, error, status } = await useFetch<Notice>('/api/community/announcement',{ query:computed(() => ({slug:route.params.slug})) })
useSeoMeta({ title:() => data.value?.title ?? '公告详情' })
</script>
<template>
  <div class="frame page article page-stack">
    <NuxtLink class="text-link" to="/announcements">← 返回公告</NuxtLink>
    <p v-if="error" class="notice" role="alert">{{ friendlyError(error) }}</p>
    <p v-else-if="status==='pending'" role="status">正在加载…</p>
    <article v-else-if="data" class="panel section-card">
      <header class="article-head"><div class="meta"><span class="badge">{{ announcementLabels[data.category] }}</span><time>{{ shortDate(data.published_at) }}</time></div><h1>{{ data.title }}</h1><p class="muted">{{ data.summary }}</p></header>
      <p class="body-text">{{ data.body }}</p>
    </article>
  </div>
</template>
