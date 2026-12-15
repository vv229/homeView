import mysql, {type Pool,type RowDataPacket} from 'mysql2/promise'
import type { Game, Hero } from '~/shared/community'
import { stageLabel } from '../../shared/progression'
import { getProgressionPlan } from './progression-plan'
import { achievementDefinitions, describeAchievement } from './achievement-dbc'

function httpUrl(value?: string) {
  try { const url = new URL(value ?? ''); return ['https:', 'http:'].includes(url.protocol) ? url.href : null }
  catch { return null }
}
const raceNames: Record<number,string> = {1:'人类',2:'兽人',3:'矮人',4:'暗夜精灵',5:'亡灵',6:'牛头人',7:'侏儒',8:'巨魔',10:'血精灵',11:'德莱尼'}
const classNames: Record<number,string> = {1:'战士',2:'圣骑士',3:'猎人',4:'潜行者',5:'牧师',6:'死亡骑士',7:'萨满祭司',8:'法师',9:'术士',11:'德鲁伊'}
type Character = RowDataPacket & {guid:number;name:string;race:number;class:number;level:number;online:number}
const fields = 'guid,name,race,class,level,online'
const active = "deleteDate IS NULL AND name<>''"
let pool: Pool | undefined
function gamePool() {
  if (process.env.AC_READ_ENABLED !== 'true') return null
  const host = process.env.AC_DB_HOST || '127.0.0.1'
  if (!['127.0.0.1','localhost','::1'].includes(host) || !process.env.AC_DB_USER || !process.env.AC_DB_PASSWORD) throw Error('Read-only loopback connection not configured')
  pool ??= mysql.createPool({host,port:Number(process.env.AC_DB_PORT || 3306),user:process.env.AC_DB_USER,password:process.env.AC_DB_PASSWORD,
    allowPublicKeyRetrieval:true, connectionLimit:3, queueLimit:12, connectTimeout:2000})
  return pool
}
function hero(x:Character):Hero {
  return { guid:x.guid,name:x.name,race:raceNames[x.race] ?? '未知',className:classNames[x.class] ?? '未知',level:x.level,online:Boolean(x.online) }
}
let snapshot: {data:Game;until:number} | undefined
let building: Promise<Game> | undefined
export function getGameDirectory(): Promise<Game> {
  if (snapshot && Date.now()<snapshot.until) return Promise.resolve(snapshot.data)
  if (building) return building
  building = buildDirectory().then(data => {
    snapshot={data,until:Date.now()+(data.status.state === 'unavailable' ? 5000 : 14000)}
    return data
  }).finally(() => {building=undefined})
  return building
}
async function buildDirectory(): Promise<Game> {
  const current = process.env.AC_GAME_PHASE?.trim() ? null : (await getProgressionPlan()).current
  const info:Game = {
    status:{state:'unconfigured',online:null,phase:process.env.AC_GAME_PHASE?.trim() || (current ? stageLabel(current) : null),uptime:null},
    players:[],achievements:[],
    links:{launch:httpUrl(process.env.GAME_LAUNCH_URL),map:httpUrl(process.env.GAME_MAP_URL),dkp:httpUrl(process.env.GAME_DKP_URL)},
  }
  try {
    const db=gamePool()
    if (!db) return info
    const [[[count]], [players], [achievements], [uptime], definitions] = await Promise.all([
      db.execute<(RowDataPacket & {total:number})[]>('SELECT COUNT(*) AS total FROM acore_characters.characters WHERE online=1 AND ' + active),
      db.execute<Character[]>('SELECT '+fields+' FROM acore_characters.characters WHERE online=1 AND '+active+' ORDER BY level DESC,guid DESC LIMIT 50'),
      db.execute<(RowDataPacket & {name:string;achievement:number;earned:number})[]>(`SELECT c.name,a.achievement,a.date AS earned
        FROM acore_characters.character_achievement a JOIN acore_characters.characters c ON c.guid=a.guid
        WHERE c.deleteDate IS NULL AND c.name<>'' ORDER BY a.date DESC,a.achievement DESC,a.guid DESC LIMIT 20`).catch(() => [[]] as const),
      db.execute<(RowDataPacket & {uptime:number})[]>('SELECT uptime FROM acore_auth.uptime WHERE realmid=? ORDER BY starttime DESC LIMIT 1',[Number(process.env.AC_REALM_ID || 1)]).catch(() => [[]] as const),
      achievementDefinitions(),
    ])
    return {...info,status:{...info.status,state:'connected',online:Number(count?.total ?? 0),uptime:uptime[0] ? Math.floor(uptime[0].uptime/3600)+' 小时 '+ Math.floor(uptime[0].uptime%3600/60)+' 分' : null},
      players:players.map(hero),achievements:achievements.filter(a=>!definitions.get(a.achievement)?.hidden).map(a=>describeAchievement(a.achievement,a.name,a.earned,definitions))}
  } catch { return {...info,status:{...info.status,state:'unavailable'}} }
}
export async function getArmory(name:string, guid:number | null) {
  const data: {configured:boolean; items:Hero[]; profile:Hero|null; equipment:{slot:number;itemId:number;name:string;level:number}[]} =
    {configured:process.env.AC_READ_ENABLED === 'true',items:[],profile:null,equipment:[]}
  try {
    const db=gamePool()
    if (!db) return data
    if (guid !== null) {
      const [matches]=await db.execute<Character[]>('SELECT '+fields+' FROM acore_characters.characters WHERE guid=? AND '+active,[guid])
      if (!matches[0]) return data
      const [gear]=await db.execute<(RowDataPacket & {slot:number;itemId:number;name:string;level:number})[]>(`SELECT i.slot, t.entry AS itemId, t.name, t.ItemLevel AS level
        FROM acore_characters.character_inventory i JOIN acore_characters.item_instance e ON e.guid=i.item AND e.owner_guid=i.guid
        JOIN acore_world.item_template t ON t.entry=e.itemEntry WHERE i.guid=? AND i.bag=0 AND i.slot BETWEEN 0 AND 18 ORDER BY i.slot`,[guid])
      return {...data,profile:hero(matches[0]),equipment:gear}
    }
    const [items]=await db.execute<Character[]>('SELECT '+fields+' FROM acore_characters.characters WHERE '+active+
      (name ? " AND name LIKE ? ESCAPE '='" : '')+' ORDER BY level DESC,guid DESC LIMIT 50',
      name ? [name.replace(/[=%_]/g,c=>'='+c)+'%'] : [])
    return {...data,items:items.map(hero)}
  } catch { throw createError({statusCode:503,data:{message:'游戏只读库暂不可用，请检查连接和对应表的 SELECT 权限。'}}) }
}
