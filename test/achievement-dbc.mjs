import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { parseAchievementDbc, describeAchievement } from '../server/utils/achievement-dbc.ts'

const strings=[Buffer.from([0])]
let length=1
function string(value) {
  const part=Buffer.from(value+'\0')
  strings.push(part)
  const offset=length
  length+=part.length
  return offset
}
function row({id,name,description,locale=4,points=0,flags=0}) {
  const data=Buffer.alloc(248)
  data.writeUInt32LE(id,0)
  data.writeUInt32LE(string(name),(4+locale)*4)
  data.writeUInt32LE(string(description),(21+locale)*4)
  data.writeUInt32LE(points,39*4)
  data.writeUInt32LE(flags,41*4)
  return data
}
const longDescription='在指定副本完成挑战并击败最终头目。需要依序完成不同的目标，日期与积分均来自成就记录和成就资料。'
const records=[
  row({id:1000,name:'勇闯试炼之地',description:longDescription,points:25}),
  row({id:1001,name:'Trial Completed',description:'Complete the trial.',locale:0}),
  row({id:1002,name:'内部测试',description:'不展示隐藏项目',flags:2}),
]
const header=Buffer.alloc(20)
header.write('WDBC')
header.writeUInt32LE(records.length,4);header.writeUInt32LE(62,8);header.writeUInt32LE(248,12);header.writeUInt32LE(length,16)
const file=Buffer.concat([header,...records,...strings])
const definitions=parseAchievementDbc(file)
const rendered=describeAchievement(1000,'测试角色',1797300000,definitions)
assert.equal(rendered.name,'勇闯试炼之地')
assert.equal(rendered.description,longDescription)
assert.equal(rendered.points,25)
assert.equal(rendered.earnedAt,new Date(1797300000000).toISOString())
assert.equal(describeAchievement(1001,'测试角色',1797300000,definitions).points,0)
assert.equal(definitions.get(1002).hidden,true)
assert.equal(describeAchievement(11,'测试角色',1797300000,definitions).name,'60级')
assert.equal(describeAchievement(11,'测试角色',1797300000,definitions).points,10)
assert.equal(describeAchievement(777,'测试角色',0,definitions).points,null)
assert.throws(()=>parseAchievementDbc(file.subarray(0,-1)),/format/)
if(process.env.TEST_ACHIEVEMENT_FIXTURE) await writeFile(process.env.TEST_ACHIEVEMENT_FIXTURE,file,{mode:0o600})
console.log('PASS: WDBC metadata, locale selection, points, dates, hidden flags and level fallback.')
