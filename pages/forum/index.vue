<script setup lang="ts">
import { type Board, type Paged, type Post, type Account, shortDate, friendlyError } from '~/shared/community'
useSeoMeta({ title:'论坛' })
const route = useRoute()
const category = computed(() => typeof route.query.category === 'string' ? route.query.category : '')
const query = computed(() => ({ category:category.value, page:route.query.page || 1 }))
const { data, error, status } = await useFetch<Paged<Post>&{categories:Board[]}>('/api/community/forum',{ query })
const { data:account } = await useFetch<Account>('/api/community/account')
const { pending, message, submit } = useCommunityMutation()
const draft = reactive({ category:'',title:'',body:'' })
const expanded = ref(false)
function toggle() { expanded.value = !expanded.value; draft.category ||= category.value || data.value?.categories[0]?.slug || '' }
function publish() { return submit<{id:number}>('post',draft,async result => { await navigateTo('/forum/' + result.id) }) }
usePortalLiveRefresh(async signal=>{
  if(expanded.value || pending.value) return
  const at=route.fullPath
  const updated=await $fetch<Paged<Post>&{categories:Board[]}>('/api/community/forum',{query:query.value,signal})
  if(route.fullPath===at && !expanded.value) data.value=updated
})
</script>
<template>
  <div class="frame page">
    <PortalHeading tag="ADVENTURER FORUM" title="论坛" description="交流职业心得，分享副本攻略，或把遇到的问题告诉社区。" />
    <div class="actions mb-4">
      <button v-if="account?.user" class="button primary" type="button" :aria-expanded="expanded" @click="toggle"><Icon name="lucide:pen-line" /> {{ expanded ? '收起发帖表单' : '发布帖子' }}</button>
      <NuxtLink v-else class="button secondary" :to="{path:'/account',query:{returnTo:'/forum'}}">登录后发帖 <Icon name="lucide:arrow-right" /></NuxtLink>
    </div>
    <form v-if="expanded" class="panel section-card form-grid mb-4" @submit.prevent="publish">
      <h2>发布帖子</h2>
      <label>分类<select v-model="draft.category" required><option value="" disabled>请选择</option><option v-for="board in data?.categories" :key="board.slug" :value="board.slug">{{ board.name }}</option></select></label>
      <label>标题<input v-model="draft.title" required minlength="4" maxlength="120"></label>
      <label>正文<textarea v-model="draft.body" required minlength="8" maxlength="8000" /></label>
      <p v-if="message" class="notice" role="alert">{{ message }}</p>
      <div><button type="submit" class="button primary" :disabled="pending">发布</button></div>
    </form>
    <nav class="tabs" aria-label="论坛分类">
      <NuxtLink class="tab" :class="{active:!category}" to="/forum">全部帖子</NuxtLink>
      <NuxtLink v-for="board in data?.categories" :key="board.slug" class="tab" :class="{active:category===board.slug}" :to="{query:{category:board.slug}}" :title="board.description">{{ board.name }}</NuxtLink>
    </nav>
    <section class="panel section-card" aria-label="帖子列表">
      <p v-if="error" class="notice" role="alert">{{ friendlyError(error) }}</p>
      <p v-else-if="status==='pending'" class="muted" role="status">正在加载帖子…</p>
      <PortalEmpty v-else-if="!data?.items.length" title="该板块还没有帖子" description="可以发一条帖子开启讨论。" />
      <article v-for="post in data?.items" :key="post.id" class="stack-row">
        <div class="meta"><span class="badge">{{ post.category_name }}</span><span v-if="post.featured" class="badge purple">精华</span><span>{{ post.author }}</span><time>{{ shortDate(post.created_at) }}</time><span>{{ post.replies }} 条回复</span></div>
        <NuxtLink :to="'/forum/'+post.id"><h2>{{ post.title }}</h2></NuxtLink>
      </article>
      <PortalPager v-if="data" :page="data.page" :next="data.next" />
    </section>
  </div>
</template>
