// Disposable local SMTP/SOAP fixtures: no mail delivery or game-server calls.
import net from 'node:net'
import http from 'node:http'
import { appendFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const mailFile=process.env.TEST_MAIL_FILE
const soapFile=process.env.TEST_SOAP_FILE
assert(mailFile && soapFile,'Set private fixture output files before starting.')
const smtp=net.createServer(socket=>{
  socket.setEncoding('utf8')
  socket.setTimeout(6000,()=>socket.destroy())
  let buffer='', body=[], data=false
  socket.write('220 localhost test fixture\r\n')
  socket.on('error',()=>{})
  socket.on('data',chunk=>{
    buffer+=chunk
    while(buffer.includes('\n')){
      const i=buffer.indexOf('\n')
      const line=buffer.slice(0,i).replace(/\r$/,'')
      buffer=buffer.slice(i+1)
      if(data){
        if(line==='.') {
          appendFileSync(mailFile,JSON.stringify(body.join('\n'))+'\n',{mode:0o600})
          body=[];data=false;socket.write('250 captured\r\n')
        } else body.push(line)
      } else if (/^(EHLO|HELO) /i.test(line)) socket.write('250 localhost\r\n')
      else if (/^(MAIL FROM:|RCPT TO:)/i.test(line)) socket.write('250 OK\r\n')
      else if (/^DATA$/i.test(line)) {data=true;socket.write('354 End with dot\r\n')}
      else if (/^QUIT$/i.test(line)) {socket.end('221 Bye\r\n');return}
      else socket.write('500 Unrecognized\r\n')
    }
  })
})
const soap=http.createServer(async (req,res)=>{
  const chunks=[]
  for await(const chunk of req) chunks.push(chunk)
  const body=Buffer.concat(chunks).toString('utf8')
  const mail=body.match(/<command>send items ([A-Za-z]{2,12}) "Community Order #(\d+)" "Your community points exchange\." ([0-9: ]+)<\/command>/)
  const authorized=req.method==='POST' && req.headers.authorization==='Basic '+Buffer.from('fixture:fixture-only').toString('base64')
  if(mail && authorized && process.env.TEST_DELIVERY_FILE) {
    appendFileSync(process.env.TEST_DELIVERY_FILE,JSON.stringify({name:mail[1],order:Number(mail[2]),parcel:mail[3]})+'\n',{mode:0o600})
    res.setHeader('Content-Type','text/xml')
    if(mail[1]==='Reviewhero') {
      res.writeHead(500)
      res.end('<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault>simulated unclear delivery</s:Fault></s:Body></s:Envelope>')
    } else res.end('<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><ac:executeCommandResponse xmlns:ac="urn:AC"><result>Mail sent</result></ac:executeCommandResponse></s:Body></s:Envelope>')
    return
  }
  const match=body.match(/<command>account create ([a-z0-9_]{3,16}) ((?:&(?:amp|lt|gt|quot|apos);|[^\s&<>"']){1,16})<\/command>/)
  if(!authorized || !match){
    res.writeHead(403);res.end();return
  }
  appendFileSync(soapFile,match[1]+'\n',{mode:0o600})
  res.setHeader('Content-Type','text/xml')
  if(match[1].startsWith('conflict_')) {
    res.writeHead(500)
    res.end('<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault>account exists</s:Fault></s:Body></s:Envelope>')
  } else res.end('<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><ac:executeCommandResponse xmlns:ac="urn:AC"><result>Account created</result></ac:executeCommandResponse></s:Body></s:Envelope>')
})
smtp.listen(Number(process.env.SMTP_PORT||32425),'127.0.0.1')
soap.listen(Number(new URL(process.env.AC_SOAP_URL||'http://127.0.0.1:32426/').port),'127.0.0.1')
