import type { H3Event } from 'h3'
import { change, rows, transaction } from './community-db'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const cookie = 'ac_session'
const ttl = 7 * 24 * 60 * 60
const digest = (input: string) => createHash('sha256').update(input).digest('hex')
const derive = (password: string, salt: string) => new Promise<Buffer>((resolve, reject) => {
  scrypt(password, salt, 64, (e, result) => e ? reject(e) : resolve(result))
})
export async function passwordHash(password: string) {
  const salt = randomBytes(16).toString('hex')
  return salt + ':' + (await derive(password, salt)).toString('hex')
}
export async function passwordMatches(password: string, hash?: string) {
  const [salt, stored] = (hash ?? '').split(':')
  const computed = await derive(password, salt || 'community-no-user')
  return Boolean(stored && /^[0-9a-f]{128}$/.test(stored) && timingSafeEqual(computed, Buffer.from(stored, 'hex')))
}
export type Viewer = { id: number; username: string; display_name: string; email: string|null; game_status: string }
function sessionHash(event: H3Event) {
  const token = getCookie(event, cookie)
  return token && /^[a-f0-9]{64}$/.test(token) ? digest(token) : undefined
}
const options = () => ({ httpOnly: true, sameSite: 'lax' as const, secure: process.env.SESSION_COOKIE_SECURE === 'true', path: '/' })
export async function sessionUser(event: H3Event) {
  const hash = sessionHash(event)
  if (!hash) return null
  return (await rows<Viewer>('SELECT u.id,u.username,u.display_name,u.email,u.game_status FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP() AND (u.email IS NULL OR u.email_verified_at IS NOT NULL)', [hash]))[0] ?? null
}
export async function requireUser(event: H3Event) {
  const user = await sessionUser(event)
  if (!user) throw createError({ statusCode: 401, statusMessage: 'Unauthorized', data: { message: '请先登录社区账号。' } })
  return user
}
export async function startSession(event: H3Event, userId: number, verifiedPasswordHash?:string) {
  const token = randomBytes(32).toString('hex')
  const previous = sessionHash(event)
  await transaction(async db => {
    if (verifiedPasswordHash!==undefined) {
      const [latest]=await rows<{password_hash:string}>('SELECT password_hash FROM users WHERE id=? FOR UPDATE',[userId],db)
      if (latest?.password_hash!==verifiedPasswordHash) {
        throw createError({statusCode:401,data:{message:'账户密码已变更，请重新登录。'}})
      }
    }
    if (previous) await change('DELETE FROM sessions WHERE token_hash=?', [previous],db)
    await change('INSERT INTO sessions VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 DAY))', [digest(token), userId],db)
  })
  setCookie(event, cookie, token, { ...options(), maxAge: ttl })
  await change('DELETE FROM sessions WHERE expires_at<=UTC_TIMESTAMP() LIMIT 100').catch(()=>{})
}
export function clearSessionCookie(event:H3Event) {
  deleteCookie(event, cookie, options())
}
export async function endSession(event: H3Event) {
  const hash = sessionHash(event)
  if (hash) await change('DELETE FROM sessions WHERE token_hash=?', [hash])
  clearSessionCookie(event)
}
export async function authLimit(event: H3Event, scope: string, maximum: number) {
  const key = digest(scope + ':' + (getRequestIP(event) ?? 'unknown'))
  await change('DELETE FROM auth_limits WHERE expires_at<=UTC_TIMESTAMP() LIMIT 100')
  await change('INSERT INTO auth_limits VALUES (?,1,DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE)) ON DUPLICATE KEY UPDATE hits=hits+1', [key])
  const count = (await rows<{ hits: number }>('SELECT hits FROM auth_limits WHERE bucket=?', [key]))[0]?.hits ?? 0
  if (count > maximum) throw createError({ statusCode: 429, statusMessage: 'Too Many Requests', data: { message: '操作过于频繁，请稍后再试。' } })
}
