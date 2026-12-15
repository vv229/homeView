import {createError,type H3Event} from 'h3'
import {authLimit,passwordHash,passwordMatches,startSession} from './community-auth'
import {change,rows,transaction} from './community-db'
import {completeInitialGameProvision,gameProvisionConfigured,gameProvisionEnabled,gamePasswordHelp} from './ac-provision'
import {validGamePassword} from './provision-soap'
import {sendVerification,verificationMailConfig} from './verification-mail'
import { createHash, randomBytes } from 'node:crypto'

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')
type Pending = {id:number;username:string;password_hash:string;email_verified_at:Date|null}
const registrationError = (statusCode:number,message:string): never => { throw createError({statusCode,data:{message}}) }
export function normalizeEmail(value: string) {
  const email = value.trim().toLowerCase()
  const parts = email.split('@')
  if (email.length > 254 || parts.length !== 2 || !parts[0] || parts[0].length > 64 ||
      !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/.test(parts[0]) ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(parts[1] ?? '')) {
    registrationError(400,'请输入有效的邮箱地址。')
  }
  return email
}
export async function startRegistration(event:H3Event, email:string, username:string, password:string) {
  await authLimit(event,'register',8)
  const mail = verificationMailConfig()
  if (gameProvisionEnabled() && username.length > 16) {
    registrationError(400,'游戏联动已开启：用户名最多 16 个字符。')
  }
  const hash = await passwordHash(password)
  const token = randomBytes(32).toString('hex')
  try {
    await transaction(async db => {
      // Only unverified signups can expire; the account has not received a balance or a session.
      await change(`DELETE u FROM users u JOIN email_verifications v ON v.user_id=u.id
        WHERE u.email_verified_at IS NULL AND v.expires_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 24 HOUR)
        AND (u.email=? OR u.username=?)`,[email,username],db)
      const [existing] = await rows<Pending>('SELECT id,username,password_hash,email_verified_at FROM users WHERE email=? AND username=? FOR UPDATE',[email,username],db)
      let id: number
      if (existing && !existing.email_verified_at && await passwordMatches(password, existing.password_hash)) id = existing.id
      else if (existing) registrationError(409,'该邮箱或用户名已被使用。')
      else id = (await change('INSERT INTO users (username, display_name, password_hash, email) VALUES (?,?,?,?)',[username,username,hash,email],db)).insertId
      await change(`INSERT INTO email_verifications (user_id,token_hash,expires_at)
        VALUES (?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE))
        ON DUPLICATE KEY UPDATE token_hash=?,expires_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE)`,[id!,tokenHash(token),tokenHash(token)],db)
    })
  } catch (error) {
    if ((error as {code?:string})?.code === 'ER_DUP_ENTRY') registrationError(409,'该邮箱或用户名已被使用。')
    throw error
  }
  await sendVerification(mail,email,token)
  return { ok:true }
}
export async function confirmRegistration(event:H3Event, token:string, password:string, gamePassword?:string) {
  await authLimit(event,'verify',15)
  if (!/^[a-f0-9]{64}$/.test(token)) registrationError(400,'验证链接无效。')
  const key = tokenHash(token)
  const [candidate] = await rows<{user_id:number;password_hash:string}>(`SELECT v.user_id,u.password_hash
    FROM email_verifications v JOIN users u ON u.id=v.user_id
    WHERE v.token_hash=? AND v.expires_at>UTC_TIMESTAMP() AND u.email_verified_at IS NULL`,[key])
  if (!candidate || !await passwordMatches(password,candidate.password_hash)) registrationError(400,'验证链接无效或密码不正确。过期可重新提交注册以获取新邮件。')
  const game = gameProvisionConfigured()
  const provisionPassword = gamePassword ?? password
  if (game && !validGamePassword(provisionPassword)) {
    registrationError(400, '请填写单独的游戏密码。'+gamePasswordHelp)
  }
  const user = await transaction(async db => {
    // Lock users before verification rows, matching the signup/resend lock order.
    const [u] = await rows<Pending>('SELECT id,username,password_hash,email_verified_at FROM users WHERE id=? FOR UPDATE',[candidate.user_id],db)
    if (!u || u.email_verified_at || u.password_hash !== candidate.password_hash) registrationError(400,'链接已使用或失效。')
    const deleted = await change('DELETE FROM email_verifications WHERE user_id=? AND token_hash=? AND expires_at>UTC_TIMESTAMP()',[u.id,key],db)
    if (!deleted.affectedRows) registrationError(400,'链接已使用或失效。')
    await change('UPDATE users SET email_verified_at=UTC_TIMESTAMP(), game_status=? WHERE id=?',[game ? 'processing' : 'not_created',u.id],db)
    await change('INSERT INTO points_accounts (user_id) VALUES (?)',[u.id],db)
    return u
  })
  const provision = game
    ? await completeInitialGameProvision(user,provisionPassword)
    : {ok:true,gameStatus:'not_created',autoRetryPending:false}
  await startSession(event,user.id,user.password_hash)
  return provision
}
