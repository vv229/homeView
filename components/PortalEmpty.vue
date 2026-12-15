<script setup lang="ts">
defineProps<{ title: string; description?: string; icon?: string }>()
</script>
<template>
  <div class="empty"><Icon :name="icon || 'lucide:inbox'" /><strong>{{ title }}</strong><p v-if="description">{{ description }}</p></div>
</template>
