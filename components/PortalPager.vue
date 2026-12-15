<script setup lang="ts">
defineProps<{ page:number; next:boolean }>()
const route = useRoute()
const destination = (value:number) => ({ path:route.path, query:{...route.query,page:value === 1 ? undefined : value } })
</script>
<template>
  <nav v-if="page > 1 || next" class="pager" aria-label="分页">
    <NuxtLink v-if="page > 1" class="button quiet" :to="destination(page - 1)">上一页</NuxtLink>
    <span>第 {{ page }} 页</span>
    <NuxtLink v-if="next" class="button quiet" :to="destination(page + 1)">下一页</NuxtLink>
  </nav>
</template>
