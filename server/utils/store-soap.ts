import {isStoreService,storeServices} from '../../shared/store-services'
export async function sendCheckoutMail(orderId:number, character:string, parcel:{id:number;count:number}[]) {
  if(!Number.isSafeInteger(orderId) || orderId<1 || !/^[\p{L}][\p{L}\p{M}]{0,11}$/u.test(character) ||
      parcel.length<1 || parcel.length>12 || parcel.some(x=>!Number.isSafeInteger(x.id)||x.id<1||x.id>16777215||!Number.isSafeInteger(x.count)||x.count<1||x.count>12000)) return false
  return sendStoreCommand('send items '+character+' "Community Order #'+orderId+'" "Your community points exchange." '+parcel.map(item=>item.id+':'+item.count).join(' '))
}
export async function applyStoreService(code:unknown, guid:number) {
  if(!isStoreService(code)||!Number.isSafeInteger(guid)||guid<1||guid>4294967295) return false
  return sendStoreCommand('character '+storeServices[code].command+' '+guid)
}
async function sendStoreCommand(command:string) {
  try {
    const endpoint=new URL(process.env.AC_SOAP_URL || 'http://127.0.0.1:7878/')
    const user=process.env.AC_SOAP_USER, password=process.env.AC_SOAP_PASSWORD
    if(!['127.0.0.1','[::1]'].includes(endpoint.hostname)||!['http:','https:'].includes(endpoint.protocol)||
       endpoint.pathname!=='/'||endpoint.username||endpoint.password||endpoint.search||endpoint.hash||!user||user.includes(':')||!password) return false
    const response=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'text/xml; charset=utf-8',SOAPAction:'"urn:AC#executeCommand"',Authorization:'Basic '+Buffer.from(user+':'+password).toString('base64')},
      body:'<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ac="urn:AC"><s:Body><ac:executeCommand><command>'+
        command+'</command></ac:executeCommand></s:Body></s:Envelope>'})
    if(!response.ok) return false
    const xml=await response.text()
    return /<(?:[\w.-]+:)?executeCommandResponse(?:\s[^>]*|)>/.test(xml)&&
      /<(?:[\w.-]+:)?result(?:\s[^>]*|)>/.test(xml)&&!/<(?:[\w.-]+:)?Fault(?:\s|>)/i.test(xml)
  }catch {return false}
}
