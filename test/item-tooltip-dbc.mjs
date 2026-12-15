import assert from 'node:assert/strict'
import { TooltipDbc, spellDescription, scalingBonuses, formatTooltipTime } from '../server/utils/item-tooltip-dbc.ts'

// Synthetic WDBC files encode only fields relevant to these tests.
export function fixtureDbc(cols,records){
 const strings=[Buffer.from([0])]
 let offset=1
 const rows=records.map(record=>{
  const b=Buffer.alloc(cols*4)
  for(const [key,value] of Object.entries(record)){
   const at=Number(key)*4
   if(typeof value==='string'){
    const t=Buffer.from(value+'\0','utf8');b.writeUInt32LE(offset,at);offset+=t.length;strings.push(t)
   }else b.writeInt32LE(value,at)
  }
  return b
 })
 const header=Buffer.alloc(20);header.write('WDBC');header.writeUInt32LE(rows.length,4);header.writeUInt32LE(cols,8);header.writeUInt32LE(cols*4,12);header.writeUInt32LE(offset,16)
 return Buffer.concat([header,...rows,...strings])
}
export const fixtures={
 Spell:fixtureDbc(234,[
  {0:42292,136:'PvP Trinket',140:'移除控制',170:'English text',174:'解除移动限制和失控效果。'},
  {0:30001,140:'测试效果',174:'提高$s1点，持续$d。',40:3,74:1,80:43},
  {0:30002,140:'只有名称',174:'无法用客户端静态数据计算$?a123[数值]'},
  {0:30003,140:'转引',174:'$@spelldesc42292'}
 ]),
 SpellDuration:fixtureDbc(4,[{0:3,1:60000}]),
 ScalingStatDistribution:fixtureDbc(22,[{0:77,1:35,11:10000,21:80,...Object.fromEntries(Array.from({length:9},(_,i)=>[i+2,-1]))}]),
 ScalingStatValues:fixtureDbc(24,[{0:100,1:70,2:800,3:44},{0:101,1:80,2:900,3:50}])
}
const spell=new TooltipDbc(fixtures.Spell,234),duration=new TooltipDbc(fixtures.SpellDuration,4)
const dist=new TooltipDbc(fixtures.ScalingStatDistribution,22),values=new TooltipDbc(fixtures.ScalingStatValues,24,1)
assert.equal(spellDescription(spell,duration,42292),'解除移动限制和失控效果。')
assert.equal(spellDescription(spell,duration,30001),'提高44点，持续1 分钟。')
assert.equal(spellDescription(spell,duration,30002),'只有名称')
assert.equal(spellDescription(spell,duration,30003),'解除移动限制和失控效果。')
assert.equal(spellDescription(spell,null,30001),'测试效果')
assert.equal(spellDescription(null,null,42292),'')
assert.deepEqual(scalingBonuses(dist,values,77,2,70),{level:70,stats:[{type:35,value:44}]})
assert.deepEqual(scalingBonuses(dist,values,77,2),{level:80,stats:[{type:35,value:50}]})
assert.deepEqual(scalingBonuses(dist,values,77,3),{level:80,stats:[{type:35,value:900}]})
assert.equal(scalingBonuses(dist,values,77,2,60),null)
assert.equal(scalingBonuses(dist,values,0,2),null)
assert.equal(formatTooltipTime(300000),'5 分钟')
assert.throws(()=>new TooltipDbc(fixtures.Spell,22),/layout/)
assert.throws(()=>new TooltipDbc(fixtures.Spell.subarray(0,-10),234),/layout/)
console.log('PASS: localized spell text, safe spell placeholders, WDBC layouts, level-keyed resilience scaling, cooldown format.')
