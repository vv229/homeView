<script setup lang="ts">
import type { NuxtError } from '#app'
defineProps<{error:NuxtError}>()
</script>
<template>
  <NuxtLayout name="landing">
    <div class="frame page">
      <PortalHeading :tag="String(error.statusCode)" :title="error.statusCode===404 ? '没有找到这个页面' : '暂时无法打开页面'" description="可返回首页，或使用导航访问其他社区板块。" />
      <button class="button primary" @click="clearError({redirect:'/'})">返回首页</button>
    </div>
  </NuxtLayout>
</template>
