<script setup lang="ts">
import type { Game, GameAchievement } from '~/shared/community'
defineProps<{items:GameAchievement[];state?:Game['status']['state']}>()
const dateFormat=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'})
function displayDate(iso:string) { return dateFormat.format(new Date(iso)) }
</script>

<template>
  <section class="panel section-card achievements" aria-labelledby="achievement-heading">
    <div class="section-header">
      <h2 id="achievement-heading"><Icon name="lucide:trophy" /> 最近成就</h2>
      <span v-if="items.length" class="muted count">最新 {{ items.length }} 条</span>
    </div>
    <div v-if="items.length" class="achievement-scroll" role="region" aria-label="最近成就列表，可滚动" tabindex="0">
      <ol class="achievement-list">
        <li v-for="item in items" :key="item.player + ':' + item.id" class="achievement-row">
          <div class="achievement-emblem" aria-hidden="true"><span v-if="item.level">{{ item.level }}</span><Icon v-else name="lucide:trophy" /></div>
          <div class="achievement-copy">
            <h3>{{ item.name }}</h3>
            <p>{{ item.description || '暂无成就说明' }}</p>
            <span class="muted earned-by">{{ item.player }}</span>
          </div>
          <div class="achievement-meta">
            <time v-if="item.earnedAt" :datetime="item.earnedAt">{{ displayDate(item.earnedAt) }}</time>
            <span v-if="item.points !== null" class="achievement-points"><Icon name="lucide:shield" /> {{ item.points }} <span>分</span></span>
          </div>
        </li>
      </ol>
    </div>
    <PortalEmpty v-else class="achievement-empty" :title="state==='unavailable' ? '暂时无法读取成就数据' : '暂无成就记录'"
      :description="state==='unconfigured' ? '接通游戏数据源后显示最新成就。' : undefined" />
  </section>
</template>

<style scoped>
.achievements{height:365px;display:flex;flex-direction:column;min-width:0;align-self:start}
.count{font-size:.76rem;white-space:nowrap}
.achievement-scroll{flex:1;min-height:0;overflow-y:auto;overscroll-behavior-y:contain;scrollbar-gutter:stable;scrollbar-color:#58658b transparent;padding:2px 6px 2px 1px}
.achievement-list{display:grid;gap:7px;margin:0;padding:0;list-style:none}
.achievement-row{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 10px;border:1px solid #3c3855;border-radius:9px;background:linear-gradient(100deg,#30263380,#141d31 54%)}
.achievement-emblem{width:40px;height:40px;display:grid;place-items:center;color:#ffdd8b;border:1px solid #8c6b38;border-radius:9px;background:radial-gradient(circle at 35% 22%,#68533e,#251f28 72%);box-shadow:inset 0 0 0 3px #0003;font-size:1.1rem;font-weight:850}
.achievement-copy{min-width:0;overflow-wrap:anywhere}
.achievement-copy h3{margin:0;font-size:.92rem;line-height:1.3;font-weight:800;color:#fff0c5}
.achievement-copy p{margin:2px 0;color:#d7dfef;font-size:.79rem;line-height:1.4;white-space:pre-line}
.earned-by{display:block;font-size:.72rem}
.achievement-meta{display:grid;justify-items:end;gap:4px;align-self:start;padding-top:2px;color:var(--muted);font-size:.72rem;white-space:nowrap}
.achievement-points{display:inline-flex;align-items:center;gap:3px;color:#ffda83;background:#432f26;border:1px solid #78573c;border-radius:6px;padding:1px 5px;font-weight:750}
.achievement-empty{margin:auto}
@media(max-width:450px){
  .achievement-row{grid-template-columns:32px minmax(0,1fr) auto;gap:7px;padding:8px}
  .achievement-emblem{width:32px;height:32px;font-size:.9rem}
  .achievement-meta{font-size:.65rem}
}
</style>
