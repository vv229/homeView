<script setup lang="ts">
import { type Account, friendlyError, shortDate } from '~/shared/community'
useSeoMeta({ title:'我的账户' })
const route = useRoute()
const mode = computed(() => route.query.mode === 'register' ? 'register' : 'login')
const { data:account, error, status, refresh } = await useFetch<Account>('/api/community/account')
const { pending, message, feedback, submit } = useCommunityMutation()
const form = reactive({ username:'',email:'',identifier:'',password:'' })
const verifyToken=ref('')
const verifyGamePassword=ref('')
const signupSent=ref(false)
onMounted(() => {
  const token=new URLSearchParams(window.location.hash.slice(1)).get('verify')
  if (token && /^[a-f0-9]{64}$/.test(token)) verifyToken.value=token
})
const profile = ref('')
const credentials = reactive({ current:'',password:'' })
const syncGamePassword=computed(()=>account.value?.user?.game_status==='created')
const gameCredentials = reactive({current:'',gamePassword:''})
const autoRetryPending = ref(false)
const gameBlock=computed(() => {
  const user=account.value?.user
  if (!user) return '请先登录社区账号。'
  if (user.game_status==='created') return '同名游戏账号已经创建。账号名固定，可在「账户安全」同步修改密码；登录游戏时请用用户名。'
  if (autoRetryPending.value) return '正在等待自动重试，最多两次。请勿重复提交。'
  if (user.game_status==='processing') return '建号请求正在处理或结果未确认，请刷新后查看。'
  if (!user.email) return '当前社区账号尚无已验证邮箱，请使用已验证邮箱的社区账号。'
  if (!/^[a-z0-9_]{3,16}$/.test(user.username)) return '当前用户名不符合游戏账号规则：3–16 位小写字母、数字或下划线。'
  if (!account.value?.gameProvisioningConfigured) return '建号功能尚未启用。请先配置本机 AzerothCore SOAP 并重启网站，无需重新注册。'
  return ''
})
type ProvisionResult = {ok:boolean;gameStatus:string;autoRetryPending?:boolean}
async function refreshRetryState(signal?:AbortSignal) {
  const id=account.value?.user?.id
  if (!id || account.value?.user?.game_status==='created') {
    autoRetryPending.value=false
    return
  }
  const result=await $fetch<{pending:boolean}>('/api/game-provision-status',{signal})
  if (!signal?.aborted && account.value?.user?.id===id) autoRetryPending.value=result.pending
}
watch(()=>account.value?.user?.id,()=>{
  autoRetryPending.value=false
  if(import.meta.client) void refreshRetryState().catch(()=>{})
},{immediate:true})
usePortalLiveRefresh(async signal=>{
  const id=account.value?.user?.id
  if (!id || pending.value) return
  const wasWaiting=autoRetryPending.value
  const next=await $fetch<Account>('/api/community/account',{signal})
  if (signal.aborted || pending.value || id!==account.value?.user?.id) return
  account.value=next
  await refreshRetryState(signal)
  if (signal.aborted || !wasWaiting || autoRetryPending.value) return
  if (next.user?.game_status==='created') {
    message.value=''
    feedback.value='自动重试成功，游戏账号已通过 AzerothCore 创建。'
  } else if (next.user?.game_status!=='processing') {
    feedback.value=''
  }
})

const removal = ref<number | null>(null)
watch(() => account.value?.user?.display_name, value => { profile.value = value ?? '' }, {immediate:true})
watch(mode, () => { message.value=''; form.password=''; signupSent.value=false })
const returnTo = () => {
  const target = route.query.returnTo
  return typeof target === 'string' && /^\/(?:shop|forum(?:\/\d+)?)$/.test(target) ? target : null
}
function authenticate() {
  if (mode.value==='register') {
    return submit('register',{username:form.username,email:form.email,password:form.password},() => {
      form.password=''; signupSent.value=true
      feedback.value='已发送验证邮件。请打开邮件里的链接完成注册。没有收到时，可用相同信息重新提交。'
    })
  }
  return submit('login',{identifier:form.identifier,password:form.password},async () => {
    form.password=''; await refresh()
    const target = returnTo()
    if (target) await navigateTo(target)
  })
}
function verify() {
  return submit<ProvisionResult>('verify-email',{token:verifyToken.value,password:form.password,gamePassword:verifyGamePassword.value},async result => {
    verifyToken.value=''; form.password=''; verifyGamePassword.value=''
    await navigateTo('/account',{replace:true})
    await refresh()
    autoRetryPending.value=!!result.autoRetryPending
    feedback.value=result.gameStatus==='created' ? '邮箱已确认，社区账号和同名游戏账号均已创建。'
      : result.autoRetryPending ? '邮箱已确认。游戏服务器未接收请求，网站将短暂自动重试。'
      : result.gameStatus==='needs_review' ? '邮箱已确认。游戏账号未能确认创建，请联系管理员核对，不会覆盖同名账号。' : '邮箱已确认，社区账号已启用。'
  })
}
function provisionGame() {
  if(gameBlock.value || pending.value) return
  return submit<ProvisionResult>('provision-game',gameCredentials,async result => {
    gameCredentials.current='';gameCredentials.gamePassword=''
    await refresh()
    autoRetryPending.value=!!result.autoRetryPending
    if (result.autoRetryPending) feedback.value='游戏服务器未接收请求，网站最多自动重试两次，无需重复提交。'
    else if (result.gameStatus==='created') feedback.value='已通过 AzerothCore 创建游戏账号，可使用用户名和刚才设置的游戏密码登录。'
    else message.value='AzerothCore 未确认建号。请检查 SOAP 连接、服务账号权限或游戏账号是否已存在；网站不会接管或覆盖已有账号。'
  })
}
function profileSave() { return submit('profile',{displayName:profile.value},async () => { await refresh(); feedback.value='个人资料已保存。' }) }
async function passwordSave() {
  try {
    await submit<{gamePasswordSynced:boolean}>('password',{...credentials},async result => {
      await refresh()
      feedback.value=result.gamePasswordSynced ? '网站和游戏密码已同步更新。所有网站会话已退出，请重新登录。'
        : '网站密码已更新（没有已确认的游戏账号）。所有网站会话已退出，请重新登录。'
    })
  } finally { credentials.current=''; credentials.password='' }
}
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
    <section v-else-if="verifyToken" class="panel section-card auth-panel">
      <form class="form-grid" @submit.prevent="verify">
        <h2>确认邮箱</h2><p class="muted">输入注册时的社区密码，再确认启用账号。</p>
        <label>社区密码<input v-model="form.password" required maxlength="128" type="password" autocomplete="current-password"></label>
        <template v-if="account?.gameProvisioningConfigured">
          <label>单独的游戏密码（选填）<input v-model="verifyGamePassword" type="password" autocomplete="new-password" maxlength="16" placeholder="留空则使用社区密码"></label>
          <p class="muted text-sm">游戏密码支持 1–16 位英文字母、数字或英文符号，不含空格。社区密码不符合此规则时，请单独填写。建议两个账号使用不同的密码。</p>
        </template>
        <div><button type="submit" class="button primary" :disabled="pending">确认注册</button></div>
      </form>
    </section>
    <section v-else-if="!account?.user" class="panel section-card auth-panel">
      <nav class="tabs" aria-label="账户访问">
        <NuxtLink class="tab" :class="{active:mode==='login'}" :to="{query:{returnTo:returnTo() || undefined}}">登录</NuxtLink>
        <NuxtLink class="tab" :class="{active:mode==='register'}" :to="{query:{mode:'register',returnTo:returnTo() || undefined}}">注册</NuxtLink>
      </nav>
      <form class="form-grid" @submit.prevent="authenticate">
        <template v-if="mode==='register'">
          <label>邮箱<input v-model="form.email" type="email" required maxlength="254" autocomplete="email"></label>
          <label>用户名<input v-model="form.username" required minlength="3" maxlength="32" pattern="[A-Za-z0-9_]{3,32}" autocomplete="username"></label>
        </template>
        <label v-else>邮箱或用户名<input v-model="form.identifier" required minlength="3" maxlength="254" autocomplete="username"></label>
        <label>密码<input v-model="form.password" required :minlength="mode==='register' ? 10 : 1" maxlength="128" type="password" :autocomplete="mode==='register' ? 'new-password' : 'current-password'"></label>
        <p v-if="mode==='register'" class="muted text-sm">密码至少 10 个字符，邮箱验证后才能登录社区。游戏账号启用情况以个人页面为准。</p>
        <div><button type="submit" class="button primary" :disabled="pending">{{ mode==='register' ? (signupSent ? '重新发送验证邮件' : '发送验证邮件') : '登录' }}</button></div>
      </form>
    </section>
    <template v-else>
      <section class="panel section-card account-summary">
        <div><strong>{{ account.user.display_name }}</strong> <span class="muted">@{{ account.user.username }}</span>
          <p v-if="account.user.email" class="muted">{{ account.user.email }}</p>
          <p class="muted">游戏账号：{{ account.user.game_status==='created' ? '已通过官方接口创建' : autoRetryPending ? '等待自动重试' : account.user.game_status==='needs_review' || account.user.game_status==='processing' ? '待管理员核对' : '未通过本网站创建' }}</p>
        </div>
        <div class="actions"><NuxtLink class="text-link" to="/shop">{{ account.balance }} 社区积分 <Icon name="lucide:arrow-right" /></NuxtLink><button class="button quiet" :disabled="pending" @click="logout">退出登录</button></div>
      </section>
      <section id="game-account" class="panel section-card" aria-labelledby="game-account-heading">
        <div class="section-header"><h2 id="game-account-heading">游戏账号</h2></div>
        <form class="form-grid" @submit.prevent="provisionGame">
          <p v-if="gameBlock" id="game-account-block" class="muted">{{ gameBlock }}</p>
          <template v-else>
            <p class="muted">只通过官方接口补建同名游戏账号，不会删除或覆盖已有账号。若结果待核对，请先让管理员检查游戏库。</p>
            <label>当前社区密码<input v-model="gameCredentials.current" type="password" autocomplete="current-password" required maxlength="128"></label>
            <label>单独的游戏密码（选填）<input v-model="gameCredentials.gamePassword" type="password" autocomplete="new-password" maxlength="16" placeholder="留空则使用当前社区密码"></label>
            <p class="muted text-sm">游戏密码支持 1–16 位英文字母、数字或英文符号，不含空格。建议单独设置，不影响社区密码。</p>
          </template>
          <div><button class="button secondary" type="submit" :disabled="pending || !!gameBlock" :aria-describedby="gameBlock ? 'game-account-block' : undefined">{{ account.user.game_status==='created' ? '游戏账号已创建' : '补建游戏账号' }}</button></div>
        </form>
      </section>
      <div class="split">
        <form class="panel section-card form-grid" @submit.prevent="profileSave"><h2>个人资料</h2><label>昵称<input v-model="profile" required minlength="2" maxlength="40"></label><div><button class="button secondary" :disabled="pending">保存昵称</button></div></form>
        <form class="panel section-card form-grid" @submit.prevent="passwordSave"><h2>账户安全</h2><p class="muted text-sm">{{ syncGamePassword ? '已创建并绑定的普通游戏账号会同步使用这个新密码。请使用 10–16 位英文字母、数字或英文符号，不含空格。' : '当前没有已确认的游戏账号，仅更新社区密码。' }}</p><label>当前网站密码<input v-model="credentials.current" required maxlength="128" type="password" autocomplete="current-password"></label><label>新密码<input v-model="credentials.password" required minlength="10" :maxlength="syncGamePassword ? 16 : 128" type="password" autocomplete="new-password"></label><div><button class="button secondary" :disabled="pending">更新密码</button></div></form>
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
