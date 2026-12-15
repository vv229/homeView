import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import nodemailer from 'nodemailer'

function loopback(hostname: string) {
  return ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(hostname)
}
export function verificationMailConfig() {
  const base = (() => { try { return new URL(process.env.PUBLIC_SITE_URL ?? '') } catch { return null } })()
  const host = process.env.SMTP_HOST?.trim()
  const from = process.env.SMTP_FROM?.trim()
  const port = Number(process.env.SMTP_PORT ?? 587)
  const user = process.env.SMTP_USER
  const pass = process.env.SMTP_PASSWORD
  const rawFamily = process.env.SMTP_IP_FAMILY?.trim() || ''
  const family = rawFamily === '6' ? 6 : rawFamily === '4' ? 4 : undefined
  const localTest = process.env.SMTP_LOCAL_TEST === 'true' && !!host && loopback(host) && !!base && loopback(base.hostname)
  if ((rawFamily && !family) || !base || !host || !from || !Number.isInteger(port) || port < 1 || port > 65535 ||
      base.username || base.password || (base.protocol !== 'https:' && !(base.protocol === 'http:' && loopback(base.hostname))) ||
      (!localTest && (!user || !pass))) {
    throw createError({statusCode:503,data:{message:'邮箱注册尚未配置：需要网站地址和 SMTP 发信服务。'}})
  }
  return { base, host, from, port, user, pass, localTest, family }
}
export async function sendVerification(config: ReturnType<typeof verificationMailConfig>, email: string, token: string) {
  const url = new URL('/account', config.base)
  url.hash = 'verify=' + token
  const secure = !config.localTest && config.port === 465
  try {
    const resolveWithOs = Boolean(config.family && !isIP(config.host))
    const endpoint = resolveWithOs ? (await lookup(config.host, { family:config.family })).address : config.host
    const smtp = nodemailer.createTransport({
      host:endpoint, port:config.port, secure,
      // When forcing an IP family, preserve TLS validation against the original DNS name.
      tls:resolveWithOs ? { servername:config.host, rejectUnauthorized:true } : undefined,
      requireTLS:!config.localTest && !secure, ignoreTLS:config.localTest,
      auth:config.user && config.pass ? { user:config.user, pass:config.pass } : undefined,
      connectionTimeout:5000, greetingTimeout:5000, socketTimeout:7000,
      disableFileAccess:true, disableUrlAccess:true,
    })
    const result = await smtp.sendMail({
      from:config.from, to:email, subject:'确认你的艾泽拉斯社区账号',
      text:'请打开以下链接，并确认注册。链接 30 分钟内有效：\n\n' + url + '\n\n如非本人操作，请忽略本邮件。',
    })
    if (!result.accepted.length) throw Error('Not accepted')
  } catch {
    throw createError({statusCode:503,data:{message:'暂未能发出验证邮件。请稍后用相同邮箱、用户名和密码重新提交。'}})
  }
}
