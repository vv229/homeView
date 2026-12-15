<script setup lang="ts">
defineProps<{ tag: string; title: string; description: string }>()
</script>
<template>
  <header class="page-heading">
    <p class="kicker"><span class="beacon"></span>{{ tag }}</p>
    <h1>{{ title }}</h1>
    <p>{{ description }}</p>
  </header>
</template>
