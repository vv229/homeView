import {parseFragment,type DefaultTreeAdapterTypes} from 'parse5'
import {nfuItemUrl,type NfuReference} from '../../shared/nfu-reference'
type Node=DefaultTreeAdapterTypes.Node
type Tone=NfuReference['lines'][number]['tone']
const maxPage=512*1024
export function parseNfuItemPage(page:string,id:number):NfuReference|null {
  if(!Number.isSafeInteger(id)||id<1||id>16777215||page.length>maxPage)return null
  for(const language of ['zhcn','enus'] as const){
    // Parse NFU's public JSON string, without running any of its JavaScript.
    const re=new RegExp('_\\[\\s*'+id+'\\s*\\]\\.tooltip_'+language+'\\s*=\\s*("(?:\\\\.|[^"\\\\])*")')
    const encoded=re.exec(page)?.[1]
    if(!encoded||encoded.length>32768)continue
    let fragment:string
    try{fragment=JSON.parse(encoded)}catch{continue}
    if(typeof fragment!=='string'||fragment.length>16384)continue
    const lines:NfuReference['lines']=[]
    let buffer='',tone:Tone='normal'
    function flush(){
      const text=buffer.replace(/\s+/g,' ').trim().slice(0,420)
      if(text&&lines.length<40)lines.push({text,tone})
      buffer='';tone='normal'
    }
    function visit(node:Node,inherited:Tone='normal',depth=0){
      if(depth>30||lines.length>=40)return
      if('value' in node && node.nodeName==='#text'){
        if(node.value.trim()&&tone==='normal')tone=inherited
        buffer+=node.value;return
      }
      if(!('tagName' in node))return
      const tag=node.tagName
      const cls=node.attrs.find(a=>a.name==='class')?.value.split(/\s+/)??[]
      if(['script','style','iframe','object','template','svg','img','form'].includes(tag)||
        cls.some(c=>['newsjktit','newsjkpic','cus-id-2-right'].includes(c)))return
      if(tag==='br'){flush();return}
      const block=['table','tr','div','p','li'].includes(tag)
      if(block)flush()
      if((tag==='td'||tag==='th')&&buffer.trim())buffer+=' · '
      const next:Tone=tag==='b'&&cls.some(c=>/^q[0-7]$/.test(c))?'title':cls.includes('q2')?'effect':cls.includes('q0')?'muted':inherited
      for(const child of node.childNodes)visit(child,next,depth+1)
      if(tag==='span') {
        if(cls.includes('moneygold'))buffer+=' 金'
        else if(cls.includes('moneysilver'))buffer+=' 银'
        else if(cls.includes('moneycopper'))buffer+=' 铜'
      }
      if(block)flush()
    }
    for(const n of parseFragment(fragment).childNodes)visit(n)
    flush()
    if(lines.length>=2&&lines.some(row=>row.tone==='title'))return {language,lines}
  }
  return null
}
const pending=new Map<number,Promise<NfuReference|null>>()
export async function getLiveNfuItem(id:number){
  if(!Number.isSafeInteger(id)||id<1||id>16777215)return null
  const existing=pending.get(id)
  if(existing)return existing
  if(pending.size>=8)return null
  const job=(async()=>{
    try{
      const resp=await fetch(nfuItemUrl(id),{
        headers:{accept:'text/html','accept-language':'zh-CN,zh;q=0.9'},
        signal:AbortSignal.timeout(5000),redirect:'error',
      })
      const length=Number(resp.headers.get('content-length')??0)
      if(!resp.ok||!resp.body||length>maxPage||!resp.headers.get('content-type')?.includes('text/html')) {
        await resp.body?.cancel().catch(()=>{});return null
      }
      const reader=resp.body.getReader(), decoder=new TextDecoder()
      let size=0,page=''
      try{
        for(;;){
          const {done,value}=await reader.read()
          if(done)break
          size+=value.byteLength
          if(size>maxPage){await reader.cancel();return null}
          page+=decoder.decode(value,{stream:true})
        }
        page+=decoder.decode()
      }finally{reader.releaseLock()}
      return parseNfuItemPage(page,id)
    }catch{return null}
  })().finally(()=>pending.delete(id))
  pending.set(id,job)
  return job
}
