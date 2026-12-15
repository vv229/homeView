<script setup lang="ts">
import { ArrowDown, Check, Flag, LockKeyhole } from '@lucide/vue'
import { stageLabel, type Plan } from '~/shared/progression'

useSeoMeta({ title:'渐进计划', description:'艾泽拉斯当前开放内容与下一阶段路线。' })
const { data: plan, error } = await useFetch<Plan>('/api/progression')
const enabled = computed(() => plan.value?.stages.filter(stage => stage.enabled).length ?? 0)
usePortalLiveRefresh(async signal => {
  const next = await $fetch<Plan>('/api/progression',{signal})
  if (!signal.aborted) plan.value = next
})
</script>

<template>
  <div class="frame page progression-page">
    <nav class="breadcrumbs" aria-label="当前位置">
      <NuxtLink to="/announcements">公告</NuxtLink><span aria-hidden="true">›</span><span aria-current="page">渐进计划</span>
    </nav>
    <PortalHeading tag="REALM ROADMAP" title="渐进计划" description="从经典旧世到诺森德，按阶段查看开放的等级和副本。" />
    <p v-if="error && !plan" class="notice" role="alert">暂时无法加载渐进计划，请稍后重试。</p>
    <template v-if="plan">
      <section class="panel roadmap-summary" aria-label="开放概况">
        <dl>
          <div><dt>当前阶段</dt><dd class="current-label">{{ plan.current ? stageLabel(plan.current) : '暂无已启用阶段' }}</dd></div>
          <div><dt>下一阶段</dt><dd class="next-label">{{ plan.next ? stageLabel(plan.next) : '暂无后续阶段' }}</dd></div>
        </dl>
        <div class="summary-meta">
          <span><strong>{{ enabled }} / {{ plan.stages.length }}</strong> 个阶段已启用</span>
          <span>{{ plan.source === 'server-config' ? '来源：服务器模块配置' : '来源：社区公布的计划' }}</span>
        </div>
        <p v-if="plan.source === 'fallback'" class="summary-warning">暂时无法读取服务器配置，以下为社区公布的计划。</p>
      </section>
      <ol class="timeline" aria-label="阶段时间线">
        <li v-for="(stage, index) in plan.stages" :key="stage.key" class="milestone" :class="{ now: stage.key === plan.current?.key, upcoming: stage.key === plan.next?.key, open: stage.enabled }">
          <div class="milestone-level">
            <span>{{ stage.level }}</span>
            <small>阶段 {{ String(index + 1).padStart(2, '0') }}</small>
          </div>
          <div class="milestone-pin" aria-hidden="true">
            <component :is="stage.key === plan.current?.key ? Flag : stage.enabled ? Check : stage.key === plan.next?.key ? ArrowDown : LockKeyhole" :size="18" focusable="false" />
          </div>
          <article class="panel milestone-card" :aria-current="stage.key === plan.current?.key ? 'step' : undefined">
            <div v-if="stage.key === plan.current?.key" class="milestone-art" aria-hidden="true" />
            <div class="milestone-heading">
              <h2>{{ stage.title }}</h2>
              <span class="badge">{{ stage.key === plan.current?.key ? '当前' : stage.enabled ? '已启用' : stage.key === plan.next?.key ? '下一阶段' : '未启用' }}</span>
            </div>
            <p>{{ stage.details }}</p>
          </article>
        </li>
      </ol>
    </template>
  </div>
</template>

<style scoped>
.breadcrumbs{display:flex;gap:.65rem;align-items:center;color:var(--muted);font-size:.86rem;margin-bottom:1rem}
.breadcrumbs a:hover,.breadcrumbs a:focus-visible{color:var(--text)}
.roadmap-summary{display:flex;align-items:center;justify-content:space-between;gap:14px 2rem;flex-wrap:wrap;padding:1.2rem 1.45rem;background:#142037}
.roadmap-summary dl{margin:0;display:grid;gap:.5rem}
.roadmap-summary dl div{display:flex;gap:.8rem;align-items:baseline}
.roadmap-summary dt{color:var(--muted);font-size:.86rem;min-width:4em}
.roadmap-summary dd{margin:0;font-weight:800}
.current-label{color:#86e7fa}.next-label{color:#ffd47b}
.summary-meta{display:grid;gap:.2rem;color:var(--muted);font-size:.82rem}
.summary-meta strong{color:var(--text)}
.summary-warning{width:100%;color:#ffd47b;margin:0;font-size:.83rem}
.timeline{--axis:min(32%,18rem);--pin-size:42px;position:relative;list-style:none;padding:0;margin:2rem 0 0}
.timeline::before{content:"";position:absolute;top:2rem;bottom:2rem;left:var(--axis);width:2px;background:linear-gradient(#69cced,#4f478a 30%,#293955);transform:translateX(-50%)}
.milestone{position:relative;display:grid;grid-template-columns:minmax(0,var(--axis)) minmax(0,1fr);gap:0;margin-bottom:1rem}
.milestone-level{text-align:right;display:grid;align-content:start;gap:.25rem;padding:1.35rem 2rem 0 0;font-weight:750}
.milestone-level small{font-size:.72rem;font-weight:500;color:var(--muted);letter-spacing:.06em}
.milestone-pin{position:absolute;left:var(--axis);top:.8rem;display:grid;place-items:center;width:var(--pin-size);height:var(--pin-size);border-radius:50%;border:1px solid #33486a;background:#101b2e;color:var(--muted);transform:translateX(-50%);font-size:1.1rem}
.milestone-card{min-width:0;margin-left:2rem;padding:1rem 1.25rem;overflow:hidden}
.milestone-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.milestone-heading h2{margin:0;font-size:1.08rem}
.milestone-heading .badge{flex-shrink:0}
.milestone-card p{margin:.45rem 0 0;color:var(--muted)}
.milestone-art{height:clamp(6rem,16vw,11rem);margin-bottom:1rem;border-radius:10px;background:linear-gradient(120deg,#12243a00,#0b182a20),url('/art/rift.svg') center 48%/cover no-repeat,#0d1931}
.milestone.open .milestone-pin{border-color:#60b6d4;color:#86e7fa}
.milestone.now .milestone-card{border-color:#397f9d;background:#142238}
.milestone.now .milestone-pin{background:#86e7fa;color:#0e2333}
.milestone.upcoming .milestone-card{border-color:#655237}
.milestone.upcoming .milestone-pin{border-color:#8b6943;color:#ffd47b}
@media(max-width:600px){
  .roadmap-summary{padding:1rem}
  .timeline{--axis:16px;--pin-size:32px}
  .milestone{display:block;padding-left:2.5rem}
  .milestone-level{display:flex;text-align:left;align-items:center;gap:.5rem;padding:.1rem 0 .35rem;font-size:.82rem}
  .milestone-pin{top:0}
  .milestone-card{margin-left:0;padding:.85rem}
}
</style>
