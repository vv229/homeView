import { open } from 'node:fs/promises'
import path from 'node:path'

// Explicit WDBC field positions for the AzerothCore 3.3.5a client (build 12340):
// src/server/shared/DataStores/DBCStructure.h and DBCfmt.h.
export class TooltipDbc {
  private readonly index=new Map<number,number>()
  private readonly strings:number
  private readonly bytes:Buffer
  private readonly columns:number
  constructor(bytes:Buffer,columns:number,keyColumn=0) {
    this.bytes=bytes;this.columns=columns
    if(bytes.length<20 || bytes.length>64*1024*1024 || bytes.toString('ascii',0,4)!=='WDBC')throw Error('Invalid WDBC file')
    const count=bytes.readUInt32LE(4),rowBytes=bytes.readUInt32LE(12)
    this.strings=20+count*rowBytes
    if(!count||count>120000||bytes.readUInt32LE(8)!==columns||rowBytes!==columns*4||
       this.strings+bytes.readUInt32LE(16)!==bytes.length) throw Error('Incompatible WDBC layout')
    for(let offset=20;offset<this.strings;offset+=rowBytes){
      const key=bytes.readUInt32LE(offset+keyColumn*4)
      if(key)this.index.set(key,offset)
    }
  }
  has(id:number){return this.index.has(id)}
  value(id:number,col:number,signed=false){
    const offset=this.index.get(id)
    if(offset===undefined||col<0||col>=this.columns)return 0
    return signed?this.bytes.readInt32LE(offset+col*4):this.bytes.readUInt32LE(offset+col*4)
  }
  float(id:number,col:number) {
    const offset=this.index.get(id)
    return offset===undefined||col<0||col>=this.columns?0:this.bytes.readFloatLE(offset+col*4)
  }
  string(id:number,col:number){
    const pointer=this.value(id,col),offset=this.strings+pointer
    if(!pointer||offset>=this.bytes.length)return ''
    const end=this.bytes.indexOf(0,offset)
    if(end<=offset||end-offset>8192)return ''
    return this.bytes.toString('utf8',offset,end).replace(/\|c[0-9a-f]{8}|\|r/gi,'').replace(/\|n/g,'\n').trim().slice(0,1000)
  }
  localized(id:number,base:number){
    const zhCN=this.string(id,base+4), zhTW=this.string(id,base+5), fallback=this.string(id,base)
    if(zhCN||zhTW||fallback)return zhCN||zhTW||fallback
    for(let i=1;i<16;i++){const s=this.string(id,base+i);if(s)return s}
    return ''
  }
}
const han=/\p{Script=Han}/u

export function spellDescription(spell:TooltipDbc|null,durations:TooltipDbc|null,id:number) {
  if(!spell?.has(id))return ''
  function resolve(spellId:number,depth:number):string{
    if(!spell?.has(spellId)||depth>2)return ''
    const name=spell.localized(spellId,136)
    const description=spell.localized(spellId,170)
    if(!description)return name
    const value=description
      .replace(/\$@spelldesc(\d+)\b/gi,(raw:string,num:string)=>resolve(Number(num),depth+1)||raw)
      .replace(/\$(\d+)?s([123])(?!\d)/gi,(raw:string,ref:string|undefined,i:string)=>{
        const target=ref?Number(ref):spellId,j=Number(i)-1
        if(!spell.has(target)||spell.float(target,77+j)!==0)return raw
        const base=spell.value(target,80+j,true),dice=spell.value(target,74+j,true)
        return dice===0||dice===1?String(Math.abs(base+dice)):raw
      })
      .replace(/\$(\d+)?d(?![a-z\d])/gi,(raw:string,ref:string|undefined)=>{
        const target=ref?Number(ref):spellId
        const index=spell.value(target,40), ms=durations?.value(index,1,true)??0
        if(ms<=0)return raw
        return han.test(description)?formatTooltipTime(ms):((ms/1000)+' sec')
      })
    // Unsupported client expressions must not appear as raw template code or guessed quantities.
    return /\$(?:[0-9A-Za-z@?{+*/-])/.test(value)?name:value.trim().slice(0,600)
  }
  return resolve(id,0)
}

export function formatTooltipTime(ms:number){
  if(ms>=3600000&&ms%3600000===0)return (ms/3600000)+' 小时'
  if(ms>=60000&&ms%60000===0)return (ms/60000)+' 分钟'
  return (ms/1000)+' 秒'
}

export function scalingBonuses(distribution:TooltipDbc|null,values:TooltipDbc|null,distributionId:number,mask:number,preferredLevel=0) {
  if(!distribution?.has(distributionId)||!values||!Number.isSafeInteger(mask)||mask<=0)return null
  const cap=distribution.value(distributionId,21)
  if(!cap||cap>80)return null
  const level=preferredLevel>0?Math.min(preferredLevel,cap):cap
  if(!values.has(level))return null
  // Ordered mask precedence matches ScalingStatValuesEntry::getssdMultiplier.
  const match=[[0x1,2],[0x2,3],[0x4,4],[0x8,17],[0x10,5],[0x40000,18]].find(([bit])=>(mask&bit!)!==0)
  if(!match)return null
  const multiplier=values.value(level,match[1]!)
  if(!multiplier)return null
  const stats=[]
  for(let i=0;i<10;i++){
    const type=distribution.value(distributionId,1+i,true)
    const weight=distribution.value(distributionId,11+i)
    const product=multiplier*weight
    if(type<0||!Number.isSafeInteger(product))continue
    const value=Math.floor(product/10000)
    if(value>0)stats.push({type,value})
  }
  return stats.length?{level,stats}:null
}

async function readTable(dir:string,name:string,columns:number,key=0){
  let handle
  try {
    handle=await open(path.join(dir,name+'.dbc'),'r')
    const info=await handle.stat()
    if(!info.isFile()||info.size>64*1024*1024)return null
    return new TooltipDbc(await handle.readFile(),columns,key)
  } catch {return null}
  finally{if(handle)await handle.close().catch(()=>{})}
}
function loadTables(){
  const dir=path.resolve(process.env.AC_TOOLTIP_DBC_DIR?.trim()||'data/dbc')
  return Promise.all([
    readTable(dir,'Spell',234),readTable(dir,'SpellDuration',4),
    readTable(dir,'ScalingStatDistribution',22),readTable(dir,'ScalingStatValues',24,1),
  ]).then(([spell,durations,distribution,values])=>({spell,durations,distribution,values}))
}
let cache:ReturnType<typeof loadTables>|undefined
export function gameTooltipTables(){
  return cache??=loadTables()
}
