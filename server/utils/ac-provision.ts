// Use only the official worldserver SOAP command. No auth SQL writes.
export function gameProvisionEnabled() {
  return process.env.AC_SOAP_ENABLED === 'true'
}
function soapConfig() {
  const endpoint = new URL(process.env.AC_SOAP_URL || 'http://127.0.0.1:7878/')
  if (!['127.0.0.1', '[::1]'].includes(endpoint.hostname) || !['http:','https:'].includes(endpoint.protocol) ||
      endpoint.username || endpoint.password || endpoint.search || endpoint.hash || endpoint.pathname !== '/') throw Error('Invalid loopback SOAP endpoint')
  const user = process.env.AC_SOAP_USER
  const pass = process.env.AC_SOAP_PASSWORD
  if (!user || !pass || user.includes(':')) throw Error('Missing SOAP authentication')
  return { endpoint, user, pass }
}
export function gameProvisionConfigured() {
  if (!gameProvisionEnabled()) return false
  try { soapConfig(); return true } catch { return false }
}

export async function provisionActivatedUser(event: import('h3').H3Event, id: number, communityPassword: string, gamePassword: string) {
  if (!gameProvisionConfigured()) throw createError({statusCode:503,data:{message:'游戏建号服务尚未配置，请先配置本机 AzerothCore SOAP。'}})
  await authLimit(event,'game-provision:' + id,5)
  const [user] = await rows<{username:string;password_hash:string;email_verified_at:Date|null;game_status:string}>(
    'SELECT username,password_hash,email_verified_at,game_status FROM users WHERE id=?',[id])
  if (!user || !user.email_verified_at) throw createError({statusCode:403,data:{message:'请先验证社区邮箱。'}})
  if (!await passwordMatches(communityPassword,user.password_hash)) throw createError({statusCode:401,data:{message:'社区密码不正确。'}})
  if (!/^[a-z0-9_]{3,16}$/.test(user.username) || !validGamePassword(gamePassword)) {
    throw createError({statusCode:400,data:{message:'游戏用户名需为 3–16 位字母、数字或下划线；游戏密码需为 10–16 位字母、数字或 !@#%_+.-。'}})
  }
  // Allow only a deliberate user-initiated retry. The official create command
  // refuses existing names, which we never adopt or update.
  const claim = await change(`UPDATE users SET game_status='processing'
    WHERE id=? AND email_verified_at IS NOT NULL AND password_hash=? AND game_status IN ('not_created','needs_review')`,[id,user.password_hash])
  if (!claim.affectedRows) throw createError({statusCode:409,data:{message:'游戏账号已创建、正在处理，或账户密码已变更。请刷新后查看。'}})
  const gameStatus=await createGameAccount(user.username,gamePassword) ? 'created' : 'needs_review'
  await change('UPDATE users SET game_status=? WHERE id=?',[gameStatus,id])
  return {ok:true,gameStatus}
}

export function validGamePassword(value: string) {
  return /^[A-Za-z0-9!@#%_+.\-]{10,16}$/.test(value)
}
export async function createGameAccount(user: string, password: string) {
  if (!gameProvisionEnabled() || !/^[a-z0-9_]{3,16}$/.test(user) || !validGamePassword(password)) return false
  try {
    const {endpoint, user: admin, pass} = soapConfig()
    const value = 'account create ' + user + ' ' + password
    const response = await fetch(endpoint, {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(6000),
      headers:{'Content-Type':'text/xml; charset=utf-8', SOAPAction:'"urn:AC#executeCommand"', Authorization:'Basic ' + Buffer.from(admin + ':' + pass).toString('base64')},
      body:'<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ac="urn:AC"><s:Body><ac:executeCommand><command>' + value + '</command></ac:executeCommand></s:Body></s:Envelope>',
    })
    if (!response.ok) return false
    const xml = await response.text()
    // gSOAP responds with a SOAP fault if the command failed. Do not parse DTDs or expose output.
    return /<(?:[\w.-]+:)?executeCommandResponse(?:\s[^>]*|)>/.test(xml) &&
      /<(?:[\w.-]+:)?result(?:\s[^>]*|)>/.test(xml) && !/<(?:[\w.-]+:)?Fault(?:\s|>)/i.test(xml)
  } catch { return false }
}
