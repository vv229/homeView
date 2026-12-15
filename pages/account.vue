<script setup lang="ts">
import { type Account, friendlyError, shortDate } from '~/shared/community'
useSeoMeta({ title:'我的账户' })
const route = useRoute()
const mode = computed(() => route.query.mode === 'register' ? 'register' : 'login')
const { data:account, error, status, refresh } = await useFetch<Account>('/api/community/account')
const { pending, message, feedback, submit } = useCommunityMutation()
const form = reactive({ username:'',password:'' })
const profile = ref('')
const credentials = reactive({ current:'',password:'' })
const removal = ref<number | null>(null)
watch(() => account.value?.user?.display_name, value => { profile.value = value ?? '' }, {immediate:true})
watch(mode, () => { message.value=''; form.password='' })
const returnTo = () => {
  const target = route.query.returnTo
  return typeof target === 'string' && /^\/(?:shop|forum(?:\/\d+)?)$/.test(target) ? target : null
}
function authenticate() {
  return submit(mode.value,form,async () => {
    form.password=''; await refresh()
    const target = returnTo()
    if (target) await navigateTo(target)
    else if (mode.value==='register') await navigateTo('/account',{replace:true})
  })
}
function profileSave() { return submit('profile',{displayName:profile.value},async () => { await refresh(); feedback.value='个人资料已保存。' }) }
function passwordSave() { return submit('password',credentials,async () => { credentials.current=''; credentials.password=''; await refresh(); feedback.value='密码已更改，所有会话均已退出，请重新登录。' }) }
function logout() { return submit('logout',{},async () => { await refresh(); feedback.value='已退出登录。' }) }
function unlink() {
  const id = removal.value
  if (id) return submit('unlink',{id},async () => { removal.value=null; await refresh(); feedback.value='已解除社区角色关联。' })
}
</script>
<template>
  <div class="frame page page-stack">
    <PortalHeading tag="PLAYER ACCOUNT" title="我的账户" description="管理社区资料、角色关联、积分记录和账户安全。" />
    <p v-if="error" class="notice" role="alert">{{ friendlyError(error) }}</p>
    <p v-if="message" class="notice" role="alert">{{ message }}</p>
    <p v-if="feedback" class="success" role="status">{{ feedback }}</p>
    <p v-if="status==='pending' && !account" class="muted" role="status">正在加载账户…</p>
    <section v-else-if="!account?.user" class="panel section-card auth-panel">
      <nav class="tabs" aria-label="账户访问">
        <NuxtLink class="tab" :class="{active:mode==='login'}" :to="{query:{returnTo:returnTo() || undefined}}">登录</NuxtLink>
        <NuxtLink class="tab" :class="{active:mode==='register'}" :to="{query:{mode:'register',returnTo:returnTo() || undefined}}">注册</NuxtLink>
      </nav>
      <form class="form-grid" @submit.prevent="authenticate">
        <label>社区账号<input v-model="form.username" required minlength="3" maxlength="32" pattern="[A-Za-z0-9_]{3,32}" autocomplete="username"></label>
        <label>密码<input v-model="form.password" required :minlength="mode==='register' ? 10 : 1" maxlength="128" type="password" :autocomplete="mode==='register' ? 'new-password' : 'current-password'"></label>
        <p v-if="mode==='register'" class="muted text-sm">密码至少 10 个字符。社区账号不用于登录游戏。</p>
        <div><button type="submit" class="button primary" :disabled="pending">{{ mode==='register' ? '注册社区账号' : '登录' }}</button></div>
      </form>
    </section>
    <template v-else>
      <section class="panel section-card account-summary">
        <div><strong>{{ account.user.display_name }}</strong> <span class="muted">@{{ account.user.username }}</span></div>
        <div class="actions"><NuxtLink class="text-link" to="/shop">{{ account.balance }} 社区积分 <Icon name="lucide:arrow-right" /></NuxtLink><button class="button quiet" :disabled="pending" @click="logout">退出登录</button></div>
      </section>
      <div class="split">
        <form class="panel section-card form-grid" @submit.prevent="profileSave"><h2>个人资料</h2><label>昵称<input v-model="profile" required minlength="2" maxlength="40"></label><div><button class="button secondary" :disabled="pending">保存昵称</button></div></form>
        <form class="panel section-card form-grid" @submit.prevent="passwordSave"><h2>账户安全</h2><label>当前密码<input v-model="credentials.current" required maxlength="128" type="password" autocomplete="current-password"></label><label>新密码<input v-model="credentials.password" required minlength="10" maxlength="128" type="password" autocomplete="new-password"></label><div><button class="button secondary" :disabled="pending">更新密码</button></div></form>
      </div>
      <div class="split">
        <section class="panel section-card"><div class="section-header"><h2>角色管理</h2></div>
          <PortalEmpty v-if="!account.characters.length" title="没有已验证关联的角色" description="自助绑定要等游戏身份验证接口接入后开放。" />
          <ul v-else class="mini-list"><li v-for="item in account.characters" :key="item.id"><span>{{ item.character_name }} · {{ item.realm }}</span><button class="button quiet" :disabled="pending" @click="removal=item.id">解除关联</button></li></ul>
          <div v-if="removal" class="actions mt-3"><span class="muted">只解除社区关联，不删除游戏角色。</span><button class="button danger" :disabled="pending" @click="unlink">确认解除</button><button class="button quiet" :disabled="pending" @click="removal=null">取消</button></div>
        </section>
        <section class="panel section-card"><div class="section-header"><h2>最近积分流水</h2></div>
          <PortalEmpty v-if="!account.records.length" title="暂无积分流水" />
          <ul v-else class="mini-list"><li v-for="item in account.records" :key="item.id"><span>{{ item.reason }} · {{ shortDate(item.created_at) }}</span><strong>{{ item.delta > 0 ? '+' : '' }}{{ item.delta }}</strong></li></ul>
        </section>
      </div>
    </template>
  </div>
</template>
