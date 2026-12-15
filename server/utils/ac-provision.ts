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
