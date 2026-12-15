<script setup lang="ts">
import { Activity, ArrowRight, ArrowUpRight, ChartNoAxesColumn, Database, Flag, Gift, House, Inbox, Map, Megaphone, Menu, MessagesSquare, Orbit, PenLine, Shield, ShoppingBag, Swords, Timer, Trophy, UserRound, Users, X } from '@lucide/vue'
const props = defineProps<{name:string}>()
const icons = {activity:Activity,'arrow-right':ArrowRight,'arrow-up-right':ArrowUpRight,'chart-no-axes-column':ChartNoAxesColumn,database:Database,flag:Flag,gift:Gift,house:House,inbox:Inbox,map:Map,megaphone:Megaphone,menu:Menu,'messages-square':MessagesSquare,orbit:Orbit,'pen-line':PenLine,shield:Shield,'shopping-bag':ShoppingBag,swords:Swords,timer:Timer,trophy:Trophy,'user-round':UserRound,users:Users,x:X}
const icon = computed(() => icons[props.name.replace(/^lucide:/,'') as keyof typeof icons] ?? Inbox)
</script>
<template>
  <component :is="icon" :size="18" aria-hidden="true" focusable="false" class="portal-icon" />
</template>
<style scoped>.portal-icon{width:1em;height:1em;display:inline-block;vertical-align:-.14em;flex:none}</style>
