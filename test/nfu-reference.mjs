import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
registerHooks({resolve(spec,context,next){
  if(spec==='../../shared/nfu-reference')return next(spec+'.ts',context)
  return next(spec,context)
}})
const {parseNfuItemPage}=await import('../server/utils/nfu-reference.ts')
const snippet='<table><tr><td><b class="q4">Fixture &amp; data</b><br><span class="q2">装备：样例</span><br><script>DROP</script><img src="bad"><div class="newsjktit">FOOTER</div></td></tr></table>'
const page='<script>_[50692].tooltip_zhcn = '+JSON.stringify(snippet)+';</script>'
assert.deepEqual(parseNfuItemPage(page,50692),{language:'zhcn',lines:[{text:'Fixture & data',tone:'title'},{text:'装备：样例',tone:'effect'}]})
assert.equal(parseNfuItemPage(page,1),null)
assert.equal(parseNfuItemPage('404',50692),null)
if(process.argv[2]){
 const actual=parseNfuItemPage(await readFile(process.argv[2],'utf8'),50692)
 assert.equal(actual?.language,'zhcn')
 assert(actual.lines.some(r=>r.text.includes('521 - 782')))
 assert(actual.lines.some(r=>r.tone==='effect'&&r.text.includes('死疽之触')))
}
console.log('PASS: exact NFU item selection, Chinese tooltip, effect styling, markup exclusion and outage fallback')
