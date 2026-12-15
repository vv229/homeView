<script setup lang="ts">
import { catalogCategory, validShopImage } from '~/shared/store-catalog'
const props=defineProps<{category?:string;src?:string|null;name:string}>()
const failed=ref(false)
watch(()=>props.src,()=>{failed.value=false})
const category=computed(()=>catalogCategory(props.category))
const image=computed(()=>!failed.value&&validShopImage(props.src)?props.src:null)
</script>

<template>
  <div class="store-art" :class="'store-art--'+category.key" :style="{'--item-tint':category.color}">
    <img v-if="image" :src="image" :alt="name" loading="lazy" decoding="async" @error="failed=true">
    <svg v-else viewBox="0 0 120 120" class="store-illustration" aria-hidden="true" focusable="false">
      <path class="rune" d="M60 8 105 34v52L60 112 15 86V34Z M60 17 97 39v42L60 103 23 81V39Z" />
      <g v-if="category.key==='mount'">
        <path class="far" d="M82 34 99 62 91 75 80 70 74 60 64 60 71 77 84 93 40 97 31 83 37 57 52 44 60 28 65 15 75 34Z"/>
        <path class="mid" d="M52 44 66 30 75 38 87 45 97 62 91 72 82 68 75 56 62 53 57 70 68 88 43 91 38 80 41 58Z"/>
        <path class="high" d="m62 32 6-13 7 21-12 7-13 21-6 12 1-19 8-16Z M81 49l7 7-8-2Z"/>
      </g>
      <g v-else-if="category.key==='consumable'">
        <path class="far" d="m48 22 23 0 3 10-5 8 3 10 23 32-6 17H32l-8-16 23-33 5-10-7-8Z"/>
        <path class="mid" d="M51 40h18l2 12 20 29-6 14H36l-6-14 20-28Z"/>
        <path class="high" d="M45 70q15 11 32 1l10 15-5 5H39l-5-5Z M53 24h16l2 6H50Z"/>
        <circle cx="63" cy="82" r="4" class="far"/><circle cx="55" cy="72" r="3" class="high"/>
      </g>
      <g v-else-if="category.key==='service'">
        <path class="far" d="M35 29 92 17l-5 68-15 13-44 9 10-16Z"/>
        <path class="mid" d="m39 32 47-10-6 61-9 10-33 7 8-9Z M23 26l13-3 8 10-4 10-17 3-4-8Z"/>
        <path class="high" d="m49 49 27-6-1 5-26 6Zm0 12 23-5-1 5-23 5Zm-3 12 18-4-1 5-18 4Z"/>
        <circle cx="73" cy="84" r="13" class="far"/><path class="high" d="m73 75 3 6 6 2-6 3-3 7-3-7-7-3 7-2Z"/>
      </g>
      <g v-else-if="category.key==='heirloom'">
        <path class="far" d="M27 46 42 53 59 24 77 52 94 43 85 85 77 94 42 94 33 85Z"/>
        <path class="mid" d="m32 51 14 9 13-24 15 23 14-10-7 32H39Z"/>
        <path class="high" d="m58 46 10 17-10 14-9-14Z M39 85h42l-4 5H43Z"/>
        <circle cx="26" cy="46" r="5" class="high"/><circle cx="93" cy="45" r="5" class="high"/><circle cx="59" cy="27" r="5" class="high"/>
      </g>
      <g v-else-if="category.key==='container'">
        <path class="far" d="m24 45 12-20h47l13 20v43l-8 8H32l-8-8Z"/>
        <path class="mid" d="m28 46 13-17h37l13 17Z M29 49h62v37l-6 5H35l-6-5Z"/>
        <path class="high" d="m38 29 9-4-5 22-5 44-6-4 5-40Z M71 25l8 4 5 18 4 39-6 5-4-44Z"/>
        <path class="far" d="M50 48h20v17H50Z"/><path class="high" d="M55 52h10v12H55Z"/>
      </g>
      <g v-else-if="category.key==='equipment'">
        <path class="far" d="m35 49 43-26 25-5-5 25-38 34-3 19-12-3-14 13-9-10 14-16-5-13Z"/>
        <path class="mid" d="m45 56 36-26 17-7-6 18-34 31Z M40 76l-12 18 4 4 15-15Z"/>
        <path class="high" d="m45 56 36-26 17-7-19 20-22 26Z M34 58l22 24-2 8L29 66Z"/>
      </g>
      <g v-else>
        <path class="far" d="m60 15 31 25 12 22-12 25-31 18-31-18-12-25 12-22Z"/>
        <path class="mid" d="m60 22 25 22 11 18-12 20-24 16-25-16-11-20 11-18Z"/>
        <path class="high" d="m60 32 14 19 14 11-17 8-11 19-11-19-17-8 14-11Z"/>
      </g>
      <path class="spark" d="M25 28v14m-7-7h14m62 43v14m-7-7h14 M86 18v8m-4-4h8"/>
    </svg>
  </div>
</template>

<style scoped>
.store-art{width:100%;aspect-ratio:1;position:relative;overflow:hidden;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 43%,color-mix(in srgb,var(--item-tint) 28%,#101228) 3%,#090e1b 69%);border:1px solid color-mix(in srgb,var(--item-tint) 20%,#21334d);border-radius:9px}
.store-art::before{content:'';position:absolute;inset:8%;border:1px solid color-mix(in srgb,var(--item-tint) 43%,transparent);border-radius:12%;transform:rotate(8deg);opacity:.42;pointer-events:none}
.store-art img{width:100%;height:100%;object-fit:contain;position:absolute;inset:0;padding:3%;background:#0b1321}
.store-illustration{width:min(76%,140px);height:auto;overflow:visible;filter:drop-shadow(0 8px 12px #0008)}
.rune{fill:none;stroke:var(--item-tint);stroke-width:.8;opacity:.33}
.far{fill:#182136;stroke:var(--item-tint);stroke-width:1.6;stroke-linejoin:round}
.mid{fill:color-mix(in srgb,var(--item-tint) 55%,#25375e);stroke:var(--item-tint);stroke-width:.8;stroke-linejoin:round}
.high{fill:color-mix(in srgb,var(--item-tint) 86%,white)}
.spark{fill:none;stroke:var(--item-tint);stroke-width:1.2;opacity:.69}
</style>
