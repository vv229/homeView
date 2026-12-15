<script setup lang="ts">
import { type Account, type Post, type Reply, shortDate, friendlyError } from '~/shared/community'
const route = useRoute()
const query = computed(() => ({id:route.params.id,page:route.query.page || 1}))
const { data, error, status, refresh } = await useFetch<{item:Post;replies:Reply[];next:boolean;page:number}>('/api/community/post',{query})
const { data:account } = await useFetch<Account>('/api/community/account')
useSeoMeta({title:() => data.value?.item.title ?? '帖子详情'})
const draft = ref('')
const { pending, message, feedback, submit } = useCommunityMutation()
function reply() { return submit('reply',{id:route.params.id,body:draft.value},async () => { draft.value=''; await refresh(); feedback.value='回复已发布。' }) }
</script>
<template>
  <div class="frame page article page-stack">
    <NuxtLink class="text-link" to="/forum">← 返回论坛</NuxtLink>
    <p v-if="error" role="alert" class="notice">{{ friendlyError(error) }}</p>
    <p v-else-if="status==='pending'" role="status">正在加载…</p>
    <template v-else-if="data">
      <article class="panel section-card">
        <header class="article-head"><div class="meta"><span class="badge">{{ data.item.category_name }}</span><span v-if="data.item.featured" class="badge purple">精华</span></div><h1>{{ data.item.title }}</h1><p class="meta">{{ data.item.author }} · {{ shortDate(data.item.created_at) }}</p></header>
        <p class="body-text">{{ data.item.body }}</p>
      </article>
      <section class="panel section-card">
        <div class="section-header"><h2>回复（{{ data.item.replies }}）</h2></div>
        <PortalEmpty v-if="!data.replies.length" title="暂无回复" />
        <article v-for="item in data.replies" :key="item.id" class="stack-row"><p>{{ item.author }} · {{ shortDate(item.created_at) }}</p><div class="body-text">{{ item.body }}</div></article>
        <PortalPager :page="data.page" :next="data.next" />
        <form v-if="account?.user" class="form-grid mt-4" @submit.prevent="reply">
          <label>写回复<textarea v-model="draft" required minlength="2" maxlength="4000" /></label>
          <p v-if="message" class="notice" role="alert">{{ message }}</p>
          <p v-if="feedback" class="success" role="status">{{ feedback }}</p>
          <div><button class="button primary" type="submit" :disabled="pending">提交回复</button></div>
        </form>
        <NuxtLink v-else class="button secondary mt-4" :to="{path:'/account',query:{returnTo:route.path}}">登录后回复</NuxtLink>
      </section>
    </template>
  </div>
</template>
