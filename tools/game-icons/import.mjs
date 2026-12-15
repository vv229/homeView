import { lstat, link, mkdir, readdir, realpath, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Archive, MPQ_OPEN_READ_ONLY } from '@jamiephan/stormlib'
import { Blp, BLP_IMAGE_FORMAT } from '@wowserhq/format'
import { PNG } from 'pngjs'

const DBC='DBFilesClient\\ItemDisplayInfo.dbc'
const MAX_DBC=48*1024*1024
const MAX_ICON=4*1024*1024
const repo=fileURLToPath(new URL('../../',import.meta.url))

// WotLK 3.3.5a WDBC: ItemDisplayInfo fields 5 and 6 are inventory icon strings.
export function parseItemDisplayIcons(file) {
  if(file.length<20||file.length>MAX_DBC||file.toString('ascii',0,4)!=='WDBC') throw Error('不是有效的 ItemDisplayInfo.dbc')
  const count=file.readUInt32LE(4),fields=file.readUInt32LE(8),rowSize=file.readUInt32LE(12),strings=file.readUInt32LE(16)
  const stringStart=20+count*rowSize
  if(fields!==25||rowSize!==100||!strings||stringStart+strings!==file.length) throw Error('只支持 3.3.5a ItemDisplayInfo.dbc 的 25 字段格式')
  const icons=new Map()
  for(let i=0;i<count;i++){
    const row=20+i*rowSize,id=file.readUInt32LE(row)
    if(!id) continue
    for(const column of [5,6]){
      const offset=file.readUInt32LE(row+column*4)
      if(!offset||offset>=strings) continue
      const start=stringStart+offset,end=file.indexOf(0,start)
      if(end<=start||end-start>180) continue
      let name=file.toString('ascii',start,end)
      name=name.replace(/^Interface[\\/]Icons[\\/]/i,'').replace(/\.blp$/i,'')
      if(!/^[a-z0-9_-]+$/i.test(name)) continue
      // Preserve the exact WDBC token for archive lookup. MPQ names are case-insensitive.
      icons.set(id,name);break
    }
  }
  return icons
}
function readFromArchive(archive,name,max){
  let file
  try{
    file=archive.openFile(name)
    const bytes=file.getSize()
    if(!bytes||bytes>max) return null
    return file.readAll()
  }catch{return null}
  finally { if(file) file.close() }
}
async function archiveList(client) {
  const files=await readdir(client,{withFileTypes:true})
  const entry=files.find(x=>x.isDirectory()&&x.name.toLowerCase()==='data')
  if(!entry) throw Error('在客户端目录中未找到 Data 文件夹')
  const data=path.join(client,entry.name)
  const dirs=[['',data],...(await readdir(data,{withFileTypes:true})).filter(x=>x.isDirectory()&&/^[a-z]{2}[A-Z]{2}$/.test(x.name)).map(x=>[x.name,path.join(data,x.name)])]
  const records=[]
  for(const [locale,dir] of dirs) for(const row of await readdir(dir,{withFileTypes:true})){
    if(!row.isFile()||!/\.mpq$/i.test(row.name)) continue
    const base=row.name.toLowerCase().replace(/\.mpq$/,'')
    // Prefer numbered/custom patches to expansion and common archives.
    const flag=/^patch(?:-|$)/.test(base)
    const tail=base.split('-').at(-1)
    const n=/^\d{1,4}$/.test(tail) ? Number(tail) : /^[a-z]$/.test(tail) ? 100+tail.charCodeAt(0) : 1
    const localeWeight={zhCN:30,zhTW:20,enUS:10,enGB:8}[locale]??0
    const rank=(flag ? 10000+n*100 : /^(lichking)/.test(base) ? 4000 : /^(expansion)/.test(base) ? 3000 : /^locale/.test(base) ? 2000 : /^common-2/.test(base) ? 1500 : 1000)+localeWeight
    records.push({file:path.join(dir,row.name),name:row.name,locale,flag,rank})
  }
  if(!records.length) throw Error('没有找到客户端 Data 下的 MPQ 文件')
  if(records.length>64) throw Error('客户端下 MPQ 文件过多；请使用干净的 3.3.5a 客户端目录')
  return records.sort((a,b)=>b.rank-a.rank||a.file.localeCompare(b.file))
}
function encodeIcon(data) {
  if(!data||data.length<20||data.toString('ascii',0,4)!=='BLP2') return null
  // Limit textures to the expected inventory-icon size before decoding.
  const width=data.readUInt32LE(12),height=data.readUInt32LE(16)
  if(width<1||height<1||width>512||height>512) return null
  try{
    const blp=new Blp().load(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
    const frame=blp.getImage(0,BLP_IMAGE_FORMAT.IMAGE_ABGR8888)
    if(frame.width!==width||frame.height!==height||frame.data.length!==width*height*4) return null
    const png=new PNG({width,height})
    png.data=Buffer.from(frame.data)
    return PNG.sync.write(png)
  }catch{return null}
}
export async function withGameArchiveLookup(client,visit) {
  const records=await archiveList(client),sources=[],chains=[]
  try{
    for(const record of records){
      try{sources.push({...record, archive:Archive.open(record.file,{flags:MPQ_OPEN_READ_ONLY})})}
      catch{console.warn('跳过一个无法读取的 MPQ：'+record.name)}
    }
    if(!sources.length) throw Error('未能打开客户端 MPQ')
    const patches=sources.filter(x=>x.flag).reverse()
    // 3.3.5a normally contains complete icon files. Also support a patch chain
    // when StormLib can merge it, without modifying the original archive.
    if(patches.length){
      for(const source of sources.filter(r=>!r.flag)){
        let base
        try{
          base=Archive.open(source.file,{flags:MPQ_OPEN_READ_ONLY})
          let linked=false
          for(const patch of patches){
            if(patch.locale&&patch.locale!==source.locale) continue
            try { if(base.openPatchArchive(patch.file)) linked=true } catch { /* independent patch */ }
          }
          if(linked) chains.push(base);else base.close()
        }catch{ if(base?.isOpen) base.close() }
      }
    }
    // Use the same precedence for all local assets; build the list once.
    const archives=[...sources.filter(s=>s.flag).map(s=>s.archive),...chains,...sources.filter(s=>!s.flag).map(s=>s.archive)]
    function tryAsset(name,max,accept) {
      for(const archive of archives) {
        const data=readFromArchive(archive,name,max)
        if(!data) continue
        try{const value=accept(data); if(value) return value}catch{ /* try next local archive */ }
      }
      return null
    }
    return await visit(tryAsset)
  }finally{
    for(const archive of [...chains,...sources.map(x=>x.archive)]) if(archive.isOpen) archive.close()
  }
}
export async function importGameIcons(client,output) {
  return withGameArchiveLookup(client,async tryAsset=>{
    const icons=tryAsset(DBC,MAX_DBC,data=>parseItemDisplayIcons(data))
    if(!icons?.size) throw Error('未找到可读取的 3.3.5a ItemDisplayInfo.dbc；请确认客户端含完整 Data 与语言包')
    await mkdir(output,{recursive:true})
    const outputRoot=await realpath(output)
    if(!(await lstat(output)).isDirectory()) throw Error('图标输出不能是符号链接')
    const cache=new Map()
    let written=0,reused=0,missing=0,kept=0
    for(const [id,name] of icons){
      const dest=path.join(outputRoot,id+'.png')
      try{await stat(dest); kept++;continue}catch(error){if(error.code!=='ENOENT')throw error}
      const key=name.toLowerCase()
      if(cache.has(key)){
        const existing=cache.get(key)
        if(!existing){missing++;continue}
        try{await link(existing,dest);reused++;continue}catch(error){
          if(error.code==='EEXIST'){kept++;continue}
          // Hard links aren't available on every filesystem.
        }
      }
      const png=tryAsset('Interface\\Icons\\'+name+'.blp',MAX_ICON,encodeIcon)
      if(!png){cache.set(key,null);missing++;continue}
      try{await writeFile(dest,png,{flag:'wx'});cache.set(key,dest);written++}
      catch(error){if(error.code==='EEXIST')kept++;else throw error}
    }
    return {displays:icons.size,written,reused,missing,kept}
  })
}

async function main(){
  const input=process.argv[2] || 'D:/Game/wow335'
  const client=await realpath(input).catch(()=>{throw Error('找不到客户端目录：'+input)})
  const output=path.join(repo,'public','shop-art','game')
  // Avoid unintentionally writing generated icons through a redirected output directory.
  for(const target of [path.join(repo,'public'),path.join(repo,'public','shop-art'),output]){
    try{
      const info=await lstat(target)
      if(!info.isDirectory()||info.isSymbolicLink()) throw Error('图标输出目录不是普通本机目录')
    }catch(error){if(error.code!=='ENOENT')throw error}
  }
  const result=await importGameIcons(client,output)
  console.log('物品外观：'+result.displays+'；新写入：'+result.written+'；复用：'+result.reused+'；已保留：'+result.kept+'；缺失：'+result.missing+'。')
  if(!result.written&&!result.reused&&!result.kept){console.error('未导出任何图标。请检查是否是完整的 3.3.5a 客户端。');process.exitCode=1}
}
if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
 main().catch(error=>{console.error(error.message);process.exitCode=1})
}
