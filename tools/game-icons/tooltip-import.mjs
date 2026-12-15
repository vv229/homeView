import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const files={Spell:234,SpellDuration:4,ScalingStatDistribution:22,ScalingStatValues:24}
const max=64*1024*1024
const root=fileURLToPath(new URL('../../',import.meta.url))
function accepts(data,fields) {
  if(!data || data.length<20 || data.length>max || data.toString('ascii',0,4)!=='WDBC') return false
  const count=data.readUInt32LE(4),bytes=data.readUInt32LE(12)
  return count>0&&data.readUInt32LE(8)===fields&&bytes===fields*4&&20+count*bytes+data.readUInt32LE(16)===data.length
}
async function fromDisk(dir,name,fields) {
  const p=path.join(dir,name+'.dbc')
  try {
    const info=await lstat(p)
    if(!info.isFile()||info.size>max)return null
    const data=await readFile(p)
    return accepts(data,fields)?data:null
  } catch(error){if(error.code!=='ENOENT')throw error;return null}
}
function hasChineseSpellText(data) {
  const count=data.readUInt32LE(4), width=data.readUInt32LE(12)
  // Explore a handful of common localized spells, then a bounded sample.
  let hits=0
  for(let i=0;i<count;i+=Math.max(1,Math.floor(count/140))){
    const row=20+i*width, strings=20+count*width
    for(const col of [174,170,175]) {
      const pointer=data.readUInt32LE(row+col*4),start=strings+pointer
      if(!pointer||start>=data.length)continue
      const end=data.indexOf(0,start)
      if(end>start&&end-start<=8192&&/\p{Script=Han}/u.test(data.toString('utf8',start,end)) && ++hits>=3) return true
    }
  }
  return false
}
async function main() {
  const input=process.argv[2] || 'D:/Game/wow335'
  const source=await realpath(input).catch(()=>{throw Error('找不到本地客户端或已解包的 DBC 目录：'+input)})
  const selected=new Map()
  for(const [name,fields] of Object.entries(files)) {
    const raw=await fromDisk(source,name,fields)
    if(raw)selected.set(name,raw)
  }
  // A directory of already extracted DBC files is supported without StormLib.
  if(!selected.size) {
    const {withGameArchiveLookup}=await import('./import.mjs')
    await withGameArchiveLookup(source,tryAsset=>{
      for(const [name,fields] of Object.entries(files)) {
        const file='DBFilesClient\\'+name+'.dbc'
        let backup
        const data=tryAsset(file,max,data=>{
          if(!accepts(data,fields))return null
          if(name!=='Spell'||hasChineseSpellText(data))return data
          backup??=data
          return null
        })||backup
        if(data)selected.set(name,data)
      }
    })
  }
  if(!selected.size)throw Error('未找到兼容 3.3.5a 的法术或成长属性 DBC。')
  const datadir=path.join(root,'data'),out=path.join(datadir,'dbc')
  for(const dir of [datadir,out]){
    await mkdir(dir,{recursive:true})
    if(!(await lstat(dir)).isDirectory()) throw Error('DBC 输出不能指向符号链接。')
  }
  for(const [name,bytes] of selected){
    try{await writeFile(path.join(out,name+'.dbc'),bytes,{flag:'wx'});console.log('已导入 '+name+'.dbc')}
    catch(error){if(error.code!=='EEXIST')throw error;console.log('已保留已有的 '+name+'.dbc')}
  }
  const spell=selected.get('Spell')
  if(!spell||!hasChineseSpellText(spell)) console.log('未确认简体中文法术列；网站会优先识别中文文本，找不到时使用可用语言。')
  const missing=Object.keys(files).filter(name=>!selected.has(name))
  if(missing.length) console.log('本次未找到：'+missing.join('、'))
  console.log('本地导入已完成，无需重新导入商品或改动游戏数据库。重启网站后生效。')
}
main().catch(error=>{console.error(error.message);process.exitCode=1})
