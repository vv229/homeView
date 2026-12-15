import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {buildCreateAccountBody,buildSetAccountPasswordBody,callProvisionSoap,validGamePassword} from '../server/utils/provision-soap.ts'
const command=buildCreateAccountBody('test_user','123')
assert.match(command,/<command>account create test_user 123<\/command>/)
assert.match(buildCreateAccountBody('test_user', `"'<>&`),/account create test_user &quot;&apos;&lt;&gt;&amp;/)
assert(validGamePassword('1'))
assert(validGamePassword('1234567890123456'))
assert.equal(buildCreateAccountBody('test_user\n','1'),null)
for (const invalid of ['', '12345678901234567', '1 2', '1\t2','1\n','密码','1\0']) {
  assert(!validGamePassword(invalid))
  assert.equal(buildCreateAccountBody('test_user',invalid),null)
}
const reset=buildSetAccountPasswordBody('test_user', 'Fixt<&"123!')
assert.match(reset,/<command>account set password test_user Fixt&lt;&amp;&quot;123! Fixt&lt;&amp;&quot;123!<\/command>/)
assert.equal(buildSetAccountPasswordBody('test_user\n','Fixture1234'),null)
for (const invalid of ['1 2','1\n2','1\0','密码','12345678901234567']) assert.equal(buildSetAccountPasswordBody('test_user',invalid),null)
const fakeHeader='Basic '+Buffer.from('fixture:fixture-password').toString('base64')
const success='<ns:executeCommandResponse><result>Test account created</result></ns:executeCommandResponse>'
let scenario='confirmed', received=0, expectedBody=command
const server=createServer(async(req,res)=>{
  const body=await Array.fromAsync(req)
  assert.equal(Buffer.concat(body).toString(),expectedBody)
  assert.equal(req.headers.authorization,fakeHeader)
  received++
  if(scenario==='disconnect') {req.socket.destroy();return}
  if(scenario==='fault') {res.writeHead(500);res.end('<s:Fault>duplicate</s:Fault>');return}
  res.writeHead(200);res.end(success)
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const endpoint=new URL('http://127.0.0.1:'+server.address().port+'/')
try {
  assert.equal(await callProvisionSoap(endpoint,fakeHeader,command),'created')
  scenario='disconnect'
  assert.equal(await callProvisionSoap(endpoint,fakeHeader,command),'unconfirmed')
  scenario='fault'
  assert.equal(await callProvisionSoap(endpoint,fakeHeader,command),'unconfirmed')
  assert.equal(await callProvisionSoap(new URL('http://localhost/'),fakeHeader,command),'unconfirmed')
  assert.equal(received,3)
  expectedBody=reset; scenario='confirmed'
  assert.equal(await callProvisionSoap(endpoint,fakeHeader,reset),'created')
  scenario='fault'
  assert.equal(await callProvisionSoap(endpoint,fakeHeader,reset),'unconfirmed')
} finally {
  await new Promise(resolve=>server.close(resolve))
}
assert.equal(await callProvisionSoap(endpoint,fakeHeader,command),'refused_before_delivery')
console.log('PASS: only a refused connection is classified as undelivered; SOAP faults and post-request disconnects are not retryable.')
