import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'

export type ProvisionOutcome = 'created' | 'refused_before_delivery' | 'unconfirmed'

// AzerothCore takes one space-delimited password token (maximum 16 characters).
export function validGamePassword(value:string) {
  return value.length>=1 && value.length<=16 && !/[^\x21-\x7e]/.test(value)
}

const xmlEntities:Record<string,string>={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}
function validGameUsername(user:string) {
  return user.length>=3 && user.length<=16 && !/[^a-z0-9_]/.test(user)
}
function commandBody(value:string) {
  const command=value.replace(/[&<>"']/g,char=>xmlEntities[char]!)
  return '<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ac="urn:AC"><s:Body><ac:executeCommand><command>'+command+'</command></ac:executeCommand></s:Body></s:Envelope>'
}
export function buildCreateAccountBody(user:string,password:string) {
  if (!validGameUsername(user) || !validGamePassword(password)) return null
  return commandBody('account create '+user+' '+password)
}
export function buildSetAccountPasswordBody(user:string,password:string) {
  if (!validGameUsername(user) || !validGamePassword(password)) return null
  return commandBody('account set password '+user+' '+password+' '+password)
}

/** Use a direct, fresh connection. Only a refused connect syscall guarantees
 * that there was no remote recipient to receive the command. */
export function callProvisionSoap(endpoint:URL, authorization:string, body:string):Promise<ProvisionOutcome> {
  const direct=['127.0.0.1','[::1]'].includes(endpoint.hostname)
    && ['http:','https:'].includes(endpoint.protocol) && endpoint.pathname==='/' && !endpoint.search && !endpoint.hash
    && !endpoint.username && !endpoint.password
  if (!direct) return Promise.resolve('unconfirmed')
  return new Promise(resolve => {
    const request = endpoint.protocol==='https:' ? httpsRequest : httpRequest
    let tcpEstablished=false
    const req=request(endpoint,{
      method:'POST',agent:false,signal:AbortSignal.timeout(6000),
      headers:{'Content-Type':'text/xml; charset=utf-8','Content-Length':Buffer.byteLength(body),
        SOAPAction:'"urn:AC#executeCommand"',Authorization:authorization},
    },res=>{
      if (res.statusCode!==200) {res.resume(); resolve('unconfirmed');return}
      const parts:Buffer[]=[]
      let size=0
      res.on('data',(chunk:Buffer)=>{
        size+=chunk.length
        if (size>64*1024) {res.destroy();resolve('unconfirmed');return}
        parts.push(chunk)
      })
      res.once('error',()=>resolve('unconfirmed'))
      res.once('aborted',()=>resolve('unconfirmed'))
      res.once('end',()=>{
        // gSOAP responds with a SOAP fault if the command failed.
        const xml=Buffer.concat(parts).toString('utf8')
        const ok=/<(?:[\w.-]+:)?executeCommandResponse(?:\s[^>]*|)>/.test(xml)
          && /<(?:[\w.-]+:)?result(?:\s[^>]*|)>/.test(xml) && !/<(?:[\w.-]+:)?Fault(?:\s|>)/i.test(xml)
        resolve(ok ? 'created' : 'unconfirmed')
      })
    })
    req.once('socket',socket=>{ socket.once('connect',()=>{tcpEstablished=true}) })
    req.once('error',(err:NodeJS.ErrnoException)=>{
      resolve(!tcpEstablished && err.code==='ECONNREFUSED' && err.syscall==='connect' ? 'refused_before_delivery' : 'unconfirmed')
    })
    req.end(body)
  })
}
