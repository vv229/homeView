import {mkdtemp,mkdir,readFile,rm,writeFile,readdir} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {Archive} from '@jamiephan/stormlib'
import {Blp,BlpImage,BLP_COLOR_FORMAT,BLP_IMAGE_FORMAT} from '@wowserhq/format'
import {PNG} from 'pngjs'
import {importGameIcons,parseItemDisplayIcons} from './import.mjs'

const root=await mkdtemp(path.join(tmpdir(),'homeview-icons-'))
const client=path.join(root,'client'), data=path.join(client,'Data'), output=path.join(root,'out')
function define(rows){
  const strings=[Buffer.from([0])];let length=1
  const records=rows.map(([id,first,second])=>{
    const record=Buffer.alloc(100);record.writeUInt32LE(id)
    for(const [col,raw] of [[5,first],[6,second]]){
      if(!raw) continue
      const str=Buffer.from(raw+'\0','ascii')
      record.writeUInt32LE(length,col*4);strings.push(str);length+=str.length
    }
    return record
  })
  const head=Buffer.alloc(20);head.write('WDBC');head.writeUInt32LE(rows.length,4)
  head.writeUInt32LE(25,8);head.writeUInt32LE(100,12);head.writeUInt32LE(length,16)
  return Buffer.concat([head,...records,...strings])
}
function texture(red,green,blue){
  const pixels=new Uint8Array(16)
  for(let i=0;i<pixels.length;i+=4) pixels.set([red,green,blue,255],i)
  const image=new BlpImage(2,2,pixels,BLP_IMAGE_FORMAT.IMAGE_ABGR8888)
  const blp=new Blp()
  blp.setImage(image,BLP_COLOR_FORMAT.COLOR_RAW,false)
  return Buffer.from(blp.save())
}
async function digest(filepath) { return createHash('sha256').update(await readFile(filepath)).digest('hex') }
try{
  await mkdir(path.join(data,'zhCN'),{recursive:true})
  const dbc=define([[1501,'INV_TEST',''],[1502,'','Interface\\Icons\\INV_TEST.blp'],[1503,'INV_MISSING',''],[1504,'..\\secret','']])
  assert.deepEqual([...parseItemDisplayIcons(dbc)],[[1501,'INV_TEST'],[1502,'INV_TEST'],[1503,'INV_MISSING']])
  assert.throws(()=>parseItemDisplayIcons(dbc.subarray(0,-2)),/25 字段/)
  const common=path.join(data,'common.MPQ'),locale=path.join(data,'zhCN','locale-zhCN.MPQ'),patch=path.join(data,'patch-2.MPQ')
  for(const [file,name,contents] of [
    [common,'Interface\\Icons\\INV_TEST.blp',texture(220,20,25)],
    [locale,'DBFilesClient\\ItemDisplayInfo.dbc',dbc],
    [patch,'Interface\\Icons\\INV_TEST.blp',texture(15,200,30)],
  ]){
    const set=Archive.create(file,{maxFileCount:64})
    try{assert.equal(set.addBuffer(name,contents),true)}finally{set.close()}
  }
  const inputs=await Promise.all([common,locale,patch].map(digest))
  const result=await importGameIcons(client,output)
  assert.equal(result.displays,3);assert.equal(result.missing,1)
  assert.equal(result.written+result.reused,2)
  assert.deepEqual((await readdir(output)).sort(),['1501.png','1502.png'])
  assert.deepEqual([...PNG.sync.read(await readFile(path.join(output,'1501.png'))).data.slice(0,4)],[15,200,30,255])
  await writeFile(path.join(output,'1501.png'),'keep existing')
  assert.equal((await importGameIcons(client,output)).kept,2)
  assert.equal(await readFile(path.join(output,'1501.png'),'utf8'),'keep existing')
  assert.deepEqual(await Promise.all([common,locale,patch].map(digest)),inputs)
  console.log('PASS: inputs remain unchanged; localized WDBC + real MPQ archives, newest patch BLP2 decoding, deduplication, fallback and preservation of existing files.')
} finally { await rm(root,{recursive:true,force:true}) }
