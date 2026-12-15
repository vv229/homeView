const stageDefinitions = [
  ['60_1_1', '60级', '黑石塔', '开放黑石塔。'],
  ['60_1_2', '60级', '熔火之心', '开放熔火之心团队副本。'],
  ['60_2_1', '60级', '奥妮克希亚的巢穴', '开放奥妮克希亚的巢穴团队副本。'],
  ['60_2_2', '60级', '黑翼之巢', '开放黑翼之巢团队副本。'],
  ['60_3_1', '60级', '祖尔格拉布', '开放祖尔格拉布团队副本。'],
  ['60_3_2', '60级', '安其拉废墟', '开放安其拉废墟（AQ20）。'],
  ['60_3_3', '60级', '安其拉神殿', '开放安其拉神殿（AQ40）。'],
  ['61_64', '61–64级', '外域初期副本', '开放 61–64 级地下城。'],
  ['65_69', '65–69级', '外域后期副本', '开放 65–69 级地下城。'],
  ['70_1_1', '70级', '飞行与普通地下城', '开放 70 级、飞行和普通地下城。'],
  ['70_1_2', '70级', '英雄地下城', '开放 70 级英雄地下城。'],
  ['70_2_1', '70级', '格鲁尔与玛瑟里顿', '开放格鲁尔的巢穴、玛瑟里顿的巢穴和竞技场第 1 赛季。'],
  ['70_2_2', '70级', '卡拉赞', '开放卡拉赞团队副本。'],
  ['70_2_3', '70级', '奥格瑞拉', '开放奥格瑞拉。'],
  ['70_3_1', '70级', '毒蛇神殿', '开放毒蛇神殿团队副本。'],
  ['70_3_2', '70级', '风暴要塞', '开放风暴要塞（The Eye）和沙塔尔天空卫队。'],
  ['70_4_1', '70级', '海加尔山之战', '开放海加尔山之战、竞技场第 2 赛季和灵翼之龙。'],
  ['70_4_2', '70级', '黑暗神殿', '开放黑暗神殿团队副本。'],
  ['70_5', '70级', '祖阿曼', '开放祖阿曼和竞技场第 3 赛季。'],
  ['70_6_1', '70级', '奎尔丹纳斯岛', '开放奎尔丹纳斯岛和魔导师平台。'],
  ['70_6_2', '70级', '太阳之井高地', '开放太阳之井高地和竞技场第 4 赛季。'],
  ['70_6_3', '70级', 'P6.3（预留）', '原模块配置未注明该阶段的内容。'],
  ['71_74', '71–74级', '诺森德初期副本', '开放 71–74 级地下城。'],
  ['75_79', '75–79级', '诺森德后期副本', '开放 75–79 级地下城。'],
  ['80_1_1', '80级', '普通地下城', '开放巫妖王之怒普通地下城。'],
  ['80_1_2', '80级', '英雄地下城', '开放巫妖王之怒英雄地下城。'],
  ['80_1_3', '80级', '纳克萨玛斯', '开放纳克萨玛斯、永恒之眼、黑曜石圣殿和阿尔卡冯的宝库。'],
  ['80_2', '80级', '奥杜尔', '开放奥杜尔、冠军的试炼和竞技场第 6 赛季。'],
  ['80_3', '80级', '十字军的试炼', '开放奥妮克希亚的巢穴、十字军的试炼和竞技场第 7 赛季。'],
  ['80_4_1', '80级', '冰冠堡垒', '开放冰冠堡垒、冰冠堡垒系列地下城和竞技场第 8 赛季。'],
  ['80_4_2', '80级', '红玉圣殿', '开放红玉圣殿团队副本。'],
  ['Custom', '自定义', '自定义阶段', '实际开放内容以服务器公告为准。'],
] as const

type StageKey = (typeof stageDefinitions)[number][0]
export type Stage = { key: StageKey; level: string; title: string; details: string; enabled: boolean }
export type Plan = {
  source: 'published' | 'server-config' | 'fallback'
  stages: Stage[]
  current: Stage | null
  next: Stage | null
}

const allowed = new Set<string>(stageDefinitions.map(([key]) => key))
export function parseProgressionFlags(text: string) {
  const result = new Map<StageKey, boolean>()
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*ProgressionSystem\.Bracket_([A-Za-z0-9_]+)\s*=\s*(?:([01])|"([01])")\s*(?:[#;].*)?$/.exec(line)
    if (match && allowed.has(match[1]!)) result.set(match[1] as StageKey, (match[2] ?? match[3]) === '1')
  }
  return result
}

export function progressionPlan(source: Plan['source'] = 'published', flags?: Map<StageKey, boolean>): Plan {
  // Stage flags are independent; do not infer that earlier stages are open.
  const stages = stageDefinitions.map(([key, level, title, details]) => ({
    key, level, title, details, enabled: flags ? flags.get(key) === true : key === '60_1_1',
  }))
  let currentIndex = -1
  for (const [index, stage] of stages.entries()) if (stage.enabled) currentIndex = index
  return { source, stages, current: stages[currentIndex] ?? null, next: stages[currentIndex + 1] ?? null }
}

export function stageLabel(stage: Stage) {
  return `${stage.level} · ${stage.title}`
}
