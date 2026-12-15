import mysql, {type Pool,type RowDataPacket} from 'mysql2/promise'
import { change, rows } from './community-db'

let pool:Pool|undefined
export function shopGamePool() {
  if(process.env.AC_READ_ENABLED!=='true') throw createError({statusCode:503,data:{message:'尚未配置游戏数据库的只读连接。'}})
  const host=process.env.AC_DB_HOST || '127.0.0.1'
  if(!['127.0.0.1','localhost','::1'].includes(host) || !process.env.AC_DB_USER || !process.env.AC_DB_PASSWORD) {
    throw createError({statusCode:503,data:{message:'需要本机的游戏数据库只读凭据。'}})
  }
  pool??=mysql.createPool({host,port:Number(process.env.AC_DB_PORT || 3306),user:process.env.AC_DB_USER,password:process.env.AC_DB_PASSWORD,allowPublicKeyRetrieval:true,
    connectionLimit:3,queueLimit:12,connectTimeout:2000,timezone:'Z'})
  return pool
}
type GameAccount=RowDataPacket & {id:number;username:string;joined:number}
type LinkedUser={id:number;username:string;game_status:string;game_account_id:number|null;game_account_joined:number|null;verifiedUnix:number|null}
async function selectGame<T extends RowDataPacket>(sql:string, params:(number|string)[]) {
  try {
    return (await shopGamePool().execute<T[]>(sql,params))[0]
  } catch(error) {
    if(typeof error==='object' && error && 'statusCode' in error) throw error
    throw createError({statusCode:503,data:{message:'无法读取游戏角色或物品。请检查只读账号和商店扩展 SELECT 授权。'}})
  }
}
async function getGameAccount(username:string) {
  return (await selectGame<GameAccount>('SELECT id,username,UNIX_TIMESTAMP(joindate) AS joined FROM acore_auth.account WHERE username=?',[username.toUpperCase()]))[0]
}
export async function readStoreIdentity(id:number) {
  return (await rows<LinkedUser>(`SELECT id,username,game_status,game_account_id,game_account_joined,CASE WHEN email_verified_at IS NOT NULL THEN UNIX_TIMESTAMP(COALESCE(game_confirmed_at,email_verified_at)) ELSE NULL END AS verifiedUnix
    FROM users WHERE id=?`,[id]))[0]
}
async function recordIdentity(id:number,username:string,game:GameAccount) {
  if(!Number.isSafeInteger(game.id) || game.id<1 || !Number.isSafeInteger(Number(game.joined)) || Number(game.joined)<=0) {
    throw createError({statusCode:409,data:{message:'游戏账号标识不可用，请管理员核对。'}})
  }
  const changed=await change(`UPDATE users SET game_account_id=?,game_account_joined=? WHERE id=? AND username=?
    AND game_status='created' AND game_account_id IS NULL`,[game.id,Number(game.joined),id,username])
  if(!changed.affectedRows) {
    const existing=await readStoreIdentity(id)
    if(existing?.game_account_id!==game.id || Number(existing.game_account_joined)!==Number(game.joined)) {
      throw createError({statusCode:409,data:{message:'绑定状态已改变，请刷新账户。'}})
    }
  }
}
export async function bindNewGameIdentity(userId:number,username:string) {
  // Used immediately after SOAP confirms creation; never claim a pre-existing account.
  const account=await getGameAccount(username)
  const age=account ? Date.now()/1000-Number(account.joined) : Number.POSITIVE_INFINITY
  if(!account || age<-300 || age>300) throw createError({statusCode:409,data:{message:'无法确认刚创建的游戏账号身份。'}})
  await recordIdentity(userId,username,account)
}
export async function bindStoreLegacyIdentity(userId:number) {
  const user=await readStoreIdentity(userId)
  if(user?.game_account_id) return
  if(!user?.verifiedUnix || user.game_status!=='created') {
    throw createError({statusCode:409,data:{message:'社区邮箱与游戏账号需先完成验证和创建。'}})
  }
  const account=await getGameAccount(user.username)
  // A pre-upgrade automatic signup occurred close to email activation. Older
  // ambiguous or separately created accounts need an operator, not a name-only link.
  const offset=account ? Number(account.joined)-Number(user.verifiedUnix) : Number.POSITIVE_INFINITY
  if(!account || offset < -30 || offset > 600) {
    throw createError({statusCode:409,data:{message:'无法自动核对旧游戏账号的创建记录，请管理员核验。不会接管同名账号。'}})
  }
  await recordIdentity(userId,user.username,account)
}
export async function confirmGamePasswordTarget(user:Pick<LinkedUser,'username'|'game_account_id'|'game_account_joined'>) {
  // No name-only or timestamp-nearby onboarding during a privileged reset.
  const id=user.game_account_id, joined=Number(user.game_account_joined)
  if (!id || !Number.isSafeInteger(joined) || joined<=0) {
    throw createError({statusCode:409,data:{message:'游戏账号尚未完成身份绑定，请联系管理员核对；本次未修改密码。'}})
  }
  let matched: RowDataPacket[]
  try {
    matched=await selectGame<RowDataPacket>(`SELECT a.id FROM acore_auth.account a
      WHERE a.id=? AND a.username=? AND UNIX_TIMESTAMP(a.joindate)=?
      AND NOT EXISTS (SELECT 1 FROM acore_auth.account_access g WHERE g.id=a.id AND g.gmlevel>0)`,
      [id,user.username.toUpperCase(),joined])
  } catch {
    throw createError({statusCode:503,data:{message:'无法通过只读库核对游戏账号，请检查配置和 account_access 的 SELECT 权限；本次未修改密码。'}})
  }
  if (!matched.length) {
    throw createError({statusCode:409,data:{message:'游戏账号与原绑定不符，或属于管理员账号；本次未修改密码。'}})
  }
}
type StoreCharacter = RowDataPacket & {guid:number;name:string;level:number}
export async function getStoreCharacters(user:LinkedUser | undefined, guid?:number) {
  if(!user?.game_account_id || !user.game_account_joined || user.game_status!=='created') return []
  const params:(number|string)[]=[user.game_account_id, user.username.toUpperCase(),Number(user.game_account_joined)]
  if(guid!==undefined) params.push(guid)
  return selectGame<StoreCharacter>(`SELECT c.guid,c.name,c.level FROM acore_characters.characters c JOIN acore_auth.account a ON a.id=c.account
    WHERE a.id=? AND a.username=? AND UNIX_TIMESTAMP(a.joindate)=? AND c.deleteDate IS NULL AND c.name<>'' ` +
    (guid!==undefined?'AND c.guid=? ':'')+'ORDER BY c.level DESC,c.guid LIMIT 50',params)
}
export async function getStoreServiceCharacter(user:LinkedUser|undefined,guid:number) {
  if(!user?.game_account_id||!user.game_account_joined||user.game_status!=='created') return undefined
  return (await selectGame<StoreCharacter & {online:number;atLogin:number}>(`SELECT c.guid,c.name,c.level,c.online,c.at_login AS atLogin
    FROM acore_characters.characters c JOIN acore_auth.account a ON a.id=c.account
    WHERE a.id=? AND a.username=? AND UNIX_TIMESTAMP(a.joindate)=? AND c.guid=?
      AND c.deleteDate IS NULL AND c.name<>''`,[user.game_account_id,user.username.toUpperCase(),Number(user.game_account_joined),guid]))[0]
}
export async function getStoreItems(ids:number[]) {
  const keys=[...new Set(ids)]
  if(!keys.length) return []
  if(keys.length>100||keys.some(id=>!Number.isSafeInteger(id)||id<1||id>16777215)) throw createError({statusCode:400,data:{message:'物品编号不正确。'}})
  const items=await selectGame<(RowDataPacket & {id:number;name:string;maxStack:number})>(
    'SELECT entry AS id,name,stackable AS maxStack FROM acore_world.item_template WHERE entry IN ('+keys.map(()=>'?').join(',')+')',keys)
  return items.map(item=>({id:item.id,name:item.name,maxStack:item.maxStack>0?item.maxStack:1}))
}

type PendingWorldItem = RowDataPacket & {id:number;name:string;displayId:number;itemClass:number}
export async function pendingWorldItems(term:string, after:number) {
  // The game connection cannot see community tables. Pass only mapped item IDs,
  // as data rather than SQL, so exclusions include disabled products as well.
  const mapped=await rows<{game_item_id:number}>('SELECT DISTINCT game_item_id FROM shop_products WHERE game_item_id IS NOT NULL')
  const exact=/^\d+$/.test(term)
  if(exact && (!Number.isSafeInteger(Number(term)) || Number(term)<1 || Number(term)>16777215)) return {items:[],next:null}
  const pattern='%'+term.replace(/[=%_]/g,c=>'='+c)+'%'
  const world=async (localized:boolean)=>{
    const args:(number|string)[]=[JSON.stringify(mapped.map(row=>row.game_item_id)),after]
    const match=term ? exact ? ' AND t.entry=?' : (localized ? " AND (t.name LIKE ? ESCAPE '=' OR l.Name LIKE ? ESCAPE '=')" : " AND t.name LIKE ? ESCAPE '='") : ''
    if(term) args.push(exact?Number(term):pattern)
    if(term && !exact && localized) args.push(pattern)
    const sql="SELECT t.entry AS id,"+(localized?"COALESCE(NULLIF(l.Name,''),t.name)":"t.name")+" AS name,t.displayid AS displayId,t.class AS itemClass "
      +"FROM acore_world.item_template t "+(localized?"LEFT JOIN acore_world.item_template_locale l ON l.ID=t.entry AND l.locale='zhCN' ":"")
      +"WHERE NOT EXISTS (SELECT 1 FROM JSON_TABLE(?, '$[*]' COLUMNS(item INT PATH '$')) m WHERE m.item=t.entry) AND t.entry>0 AND t.entry>?"+match+' ORDER BY t.entry LIMIT 25'
    return (await shopGamePool().execute<PendingWorldItem[]>(sql,args))[0]
  }
  let found:PendingWorldItem[]
  try { found=await world(true) }
  catch(e) {
    const code=(e as {code?:string})?.code
    if(!['ER_TABLEACCESS_DENIED_ERROR','ER_COLUMNACCESS_DENIED_ERROR','ER_NO_SUCH_TABLE','ER_BAD_FIELD_ERROR'].includes(code??'')) throw e
    found=await world(false)
  }
  const items=found.slice(0,24).map(({id,name,displayId,itemClass})=>({id,name,displayId,itemClass}))
  return {items,next:found.length>24 ? items[items.length-1]!.id : null}
}

export async function readWorldHeirlooms() {
  // Quality 7 is the WotLK heirloom quality. Include custom server items, not
  // merely a fixed list of retail IDs. The game connection has SELECT only.
  const select=async (localized:boolean)=>{
    const name=localized ? "COALESCE(NULLIF(l.Name,''),t.name)" : 't.name'
    const join=localized ? "LEFT JOIN acore_world.item_template_locale l ON l.ID=t.entry AND l.locale='zhCN' " : ''
    return (await shopGamePool().execute<PendingWorldItem[]>(
      'SELECT t.entry AS id,'+name+' AS name,t.displayid AS displayId,t.class AS itemClass FROM acore_world.item_template t '+join+
      'WHERE t.Quality=7 AND t.entry>0 ORDER BY t.entry'))[0]
  }
  try { return await select(true) }
  catch(e) {
    const code=(e as {code?:string})?.code
    if(!['ER_TABLEACCESS_DENIED_ERROR','ER_COLUMNACCESS_DENIED_ERROR','ER_NO_SUCH_TABLE','ER_BAD_FIELD_ERROR'].includes(code??'')) throw e
    return select(false)
  }
}
