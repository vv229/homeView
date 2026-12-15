import { open } from 'node:fs/promises'
import type { GameAchievement } from '~/shared/community'

type Definition = {name:string;description:string|null;points:number;locale:number;hidden?:boolean}
const RECORD_SIZE=248
const MAX_BYTES=16*1024*1024
// AzerothCore WotLK 3.3.5a Achievement.dbc: 62 four-byte fields.
// https://www.azerothcore.org/wiki/achievement
export function parseAchievementDbc(file:Buffer) {
  if (file.length<20 || file.length>MAX_BYTES || file.toString('ascii',0,4)!=='WDBC') throw Error('Invalid WDBC header')
  const rows=file.readUInt32LE(4), fields=file.readUInt32LE(8), recordSize=file.readUInt32LE(12), strings=file.readUInt32LE(16)
  const stringStart=20+rows*recordSize
  if(fields!==62 || recordSize!==RECORD_SIZE || strings<1 || stringStart+strings!==file.length) throw Error('Unexpected Achievement.dbc format')

  const definitions=new Map<number,Definition>()
  const locales=[4,5,0,1,2,3,6,7,8,9,10,11,12,13,14,15] // zhCN, zhTW, enUS, then remaining locales
  function text(record:number, column:number) {
    const offset=file.readUInt32LE(record+column*4)
    if(!offset || offset>=strings) return ''
    const start=stringStart+offset
    const end=file.indexOf(0,start)
    if(end<0 || end-start>8192) return ''
    return file.toString('utf8',start,end).trim()
  }
  for(let ix=0;ix<rows;ix++) {
    const record=20+ix*recordSize
    const id=file.readUInt32LE(record)
    const flags=file.readUInt32LE(record+41*4)
    // Preserve visibility semantics: hide internal metrics and hidden achievements.
    if(!id) continue
    if(flags & 3) {
      definitions.set(id,{name:'',description:null,points:0,locale:0,hidden:true})
      continue
    }
    for(const locale of locales) {
      const name=text(record,4+locale)
      if(!name) continue
      const description=text(record,21+locale) || locales.map(k=>text(record,21+k)).find(Boolean) || null
      definitions.set(id,{name,description,points:file.readUInt32LE(record+39*4),locale})
      break
    }
  }
  return definitions
}

let loadOnce:Promise<Map<number,Definition>>|undefined
export function achievementDefinitions() {
  loadOnce ??= (async () => {
    const path=process.env.AC_ACHIEVEMENT_DBC?.trim() || 'data/dbc/Achievement.dbc'
    try {
      const file=await open(path,'r')
      try {
        const info=await file.stat()
        if(!info.isFile() || info.size<20 || info.size>MAX_BYTES) throw Error('Invalid DBC size')
        const bytes=Buffer.alloc(info.size)
        const result=await file.read(bytes,0,bytes.length,0)
        if(result.bytesRead!==bytes.length) throw Error('Truncated DBC file')
        return parseAchievementDbc(bytes)
      } finally { await file.close() }
    } catch {
      if(process.env.AC_ACHIEVEMENT_DBC) console.warn('[community] Achievement.dbc is unavailable or not WotLK WDBC; using built-in labels where available.')
      return new Map<number,Definition>()
    }
  })()
  return loadOnce
}

export function describeAchievement(id:number, player:string, earnedSeconds:number, definitions:Map<number,Definition>):GameAchievement {
  const definition=definitions.get(id)
  const level=(Number.isInteger(id) && id>=6 && id<=13) ? (id-5)*10 : null
  const localized=definition?.locale===4 || definition?.locale===5
  const name=level!==null && !localized ? level+'级' : definition?.name ?? '成就 #'+id
  const description=level!==null && !localized ? '升到'+level+'级。' : definition?.description ?? null
  const earnedAt=Number.isInteger(earnedSeconds) && earnedSeconds>0 && earnedSeconds<=4294967295
    ? new Date(earnedSeconds*1000).toISOString() : null
  return { id,player,name,description,level,earnedAt,points:definition?.points ?? (level!==null ? 10 : null) }
}
