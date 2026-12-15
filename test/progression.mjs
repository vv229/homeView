import assert from 'node:assert/strict'
import { parseProgressionFlags, progressionPlan, stageLabel } from '../shared/progression.ts'

const published = progressionPlan()
assert.equal(published.stages.length, 32)
assert.deepEqual(published.stages.filter(stage => stage.enabled).map(stage => stage.key), ['60_1_1'])
assert.equal(stageLabel(published.current), '60级 · 黑石塔')
assert.equal(stageLabel(published.next), '60级 · 熔火之心')
assert.equal(published.stages.find(stage => stage.key === '80_4_2').title, '红玉圣殿')

const flags = parseProgressionFlags(`
  # ProgressionSystem.Bracket_60_1_1 = 1
  ProgressionSystem.Bracket_60_1_2 = "1" # Enabled
  ProgressionSystem.Bracket_60_2_1 = 0
  ProgressionSystem.Bracket_60_2_2 = 2
  ProgressionSystem.Bracket_Other = 1
  SOAP.Password = private-value
`)
assert.deepEqual([...flags], [['60_1_2', true], ['60_2_1', false]])
const live = progressionPlan('server-config', flags)
assert.equal(live.current.key, '60_1_2')
assert.equal(live.next.key, '60_2_1')
assert.equal(live.stages[0].enabled, false)
assert.ok(!JSON.stringify(live).includes('private-value'))

const disabled = progressionPlan('server-config', parseProgressionFlags('ProgressionSystem.Bracket_60_1_1 = 0'))
assert.equal(disabled.current, null)
assert.equal(disabled.next.key, '60_1_1')
console.log('Progression tests passed.')
