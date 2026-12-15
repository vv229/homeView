import {createError,type H3Event} from 'h3'
import {authLimit,passwordMatches} from './community-auth'
import {change,rows} from './community-db'
import { buildCreateAccountBody, buildSetAccountPasswordBody, callProvisionSoap, validGamePassword, type ProvisionOutcome } from './provision-soap'
import { bindNewGameIdentity } from './store-game-data'

// Use only the official worldserver SOAP command. No auth SQL writes.
export const gamePasswordHelp = '游戏密码需为 1–16 位英文字母、数字或英文符号，不能有空格。'
export function gameProvisionEnabled() {
  return process.env.AC_SOAP_ENABLED === 'true'
}
function soapConfig() {
  const endpoint = new URL(process.env.AC_SOAP_URL || 'http://127.0.0.1:7878/')
  if (!['127.0.0.1','[::1]'].includes(endpoint.hostname) || !['http:','https:'].includes(endpoint.protocol) ||
      endpoint.username || endpoint.password || endpoint.search || endpoint.hash || endpoint.pathname!=='/') throw Error('Invalid loopback SOAP endpoint')
  const user=process.env.AC_SOAP_USER, pass=process.env.AC_SOAP_PASSWORD
  if (!user || !pass || user.includes(':')) throw Error('Missing SOAP authentication')
  return {endpoint,user,pass}
}
export function gameProvisionConfigured() {
  if (!gameProvisionEnabled()) return false
  try { soapConfig();return true } catch { return false }
}

type ProvisionUser = {id:number;username:string;password_hash:string}
type Retry = {user:ProvisionUser;password:string;remaining:number;expires:number;timer?:ReturnType<typeof setTimeout>;expiry?:ReturnType<typeof setTimeout>}
const retryQueue = new Map<number,Retry>()
export function gameProvisionRetryPending(userId:number) {
  const entry=retryQueue.get(userId)
  return Boolean(entry && Date.now()<entry.expires)
}
function clearRetry(entry:Retry) {
  if (entry.timer) clearTimeout(entry.timer)
  if (entry.expiry) clearTimeout(entry.expiry)
  entry.password=''
  if (retryQueue.get(entry.user.id)===entry) retryQueue.delete(entry.user.id)
}
function scheduleRetry(entry:Retry) {
  entry.timer=setTimeout(()=>{void runRetry(entry)},15000)
  entry.timer.unref?.()
}
function queueRetry(user:ProvisionUser,password:string) {
  if(retryQueue.has(user.id) || retryQueue.size>=100) return false
  const entry:Retry={user,password,remaining:2,expires:Date.now()+40000}
  retryQueue.set(user.id,entry)
  entry.expiry=setTimeout(()=>clearRetry(entry),40000)
  entry.expiry.unref?.()
  scheduleRetry(entry)
  return true
}
async function runRetry(entry:Retry) {
  try {
    if (!gameProvisionRetryPending(entry.user.id) || retryQueue.get(entry.user.id)!==entry || !entry.password || !gameProvisionConfigured()) {
      clearRetry(entry); return
    }
    const id=entry.user.id
    const claim=await change(`UPDATE users SET game_status='processing'
      WHERE id=? AND email_verified_at IS NOT NULL AND password_hash=? AND game_status='not_created'`,[id,entry.user.password_hash])
    if (!claim.affectedRows) { clearRetry(entry);return }
    if (!entry.password || Date.now()>=entry.expires) {
      await change("UPDATE users SET game_status='not_created' WHERE id=? AND game_status='processing'",[id])
      clearRetry(entry);return
    }
    entry.remaining--
    const result=await requestCreateGameAccount(entry.user.username,entry.password)
    await recordOutcome(entry.user,result)
    if (result==='refused_before_delivery' && entry.remaining>0 && Date.now()+15000<entry.expires) scheduleRetry(entry)
    else clearRetry(entry)
  } catch {
    // A persistence error may have occurred after the SOAP call. Do not replay.
    clearRetry(entry)
    console.warn('[community] Automatic game provisioning stopped after a persistence error.')
  }
}
async function recordOutcome(user:ProvisionUser,result:ProvisionOutcome) {
  const gameStatus=result==='created' ? 'created' : result==='refused_before_delivery' ? 'not_created' : 'needs_review'
  if (result==='created') {
    await change("UPDATE users SET game_status='created',game_confirmed_at=UTC_TIMESTAMP() WHERE id=? AND game_status='processing'",[user.id])
    await bindNewGameIdentity(user.id,user.username).catch(()=>{})
  } else {
    await change("UPDATE users SET game_status=? WHERE id=? AND game_status='processing'",[gameStatus,user.id])
  }
  return gameStatus
}

export async function completeInitialGameProvision(user:ProvisionUser,password:string) {
  const result=await requestCreateGameAccount(user.username,password)
  const gameStatus=await recordOutcome(user,result)
  const autoRetryPending=result==='refused_before_delivery' && queueRetry(user,password)
  return {ok:true,gameStatus,autoRetryPending}
}

export async function provisionActivatedUser(event:H3Event,id:number,communityPassword:string,gamePassword:string) {
  if (!gameProvisionConfigured()) throw createError({statusCode:503,data:{message:'游戏建号服务尚未配置，请先配置本机 AzerothCore SOAP。'}})
  if (gameProvisionRetryPending(id)) throw createError({statusCode:409,data:{message:'游戏账号正在自动重试，请稍后查看。'}})
  await authLimit(event,'game-provision:'+id,5)
  const [user]=await rows<Omit<ProvisionUser,'id'> & {email_verified_at:Date|null;game_status:string}>(
    'SELECT username,password_hash,email_verified_at,game_status FROM users WHERE id=?',[id])
  if (!user || !user.email_verified_at) throw createError({statusCode:403,data:{message:'请先验证社区邮箱。'}})
  if (!await passwordMatches(communityPassword,user.password_hash)) throw createError({statusCode:401,data:{message:'社区密码不正确。'}})
  if (!/^[a-z0-9_]{3,16}$/.test(user.username)) {
    throw createError({statusCode:400,data:{message:'游戏用户名需为 3–16 位字母、数字或下划线。'}})
  }
  if (!validGamePassword(gamePassword)) throw createError({statusCode:400,data:{message:'请填写单独的游戏密码。'+gamePasswordHelp}})
  const claim=await change(`UPDATE users SET game_status='processing'
    WHERE id=? AND email_verified_at IS NOT NULL AND password_hash=? AND game_status IN ('not_created','needs_review')`,[id,user.password_hash])
  if (!claim.affectedRows) throw createError({statusCode:409,data:{message:'游戏账号已创建、正在处理，或账户密码已变更。请刷新后查看。'}})
  return completeInitialGameProvision({id,username:user.username,password_hash:user.password_hash},gamePassword)
}

async function requestAccountCommand(body:string|null):Promise<ProvisionOutcome> {
  if (!gameProvisionEnabled() || !body) return 'unconfirmed'
  try {
    const {endpoint,user:admin,pass}=soapConfig()
    return await callProvisionSoap(endpoint,'Basic '+Buffer.from(admin+':'+pass).toString('base64'),body)
  } catch { return 'unconfirmed' }
}

function requestCreateGameAccount(user:string,password:string):Promise<ProvisionOutcome> {
  return requestAccountCommand(buildCreateAccountBody(user,password))
}

export async function changeGamePasswordThroughSoap(username:string,password:string) {
  if (username.toUpperCase()===process.env.AC_SOAP_USER?.trim().toUpperCase()) {
    throw createError({statusCode:409,data:{message:'不能通过网站修改 SOAP 服务账号的密码。'}})
  }
  const result=await requestAccountCommand(buildSetAccountPasswordBody(username,password))
  if (result==='refused_before_delivery') {
    throw createError({statusCode:503,data:{message:'无法连接游戏服务器，本次没有修改网站或游戏密码。'}})
  }
  if (result!=='created') {
    throw createError({statusCode:503,data:{message:'游戏服务器未确认改密，网站密码未改。请先核查 SOAP 或游戏登录状态，再用原网站密码提交同一个新密码。'}})
  }
}
