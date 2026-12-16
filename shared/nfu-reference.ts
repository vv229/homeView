export type NfuReference = { language:'zhcn'|'enus'; lines:{text:string;tone:'normal'|'title'|'effect'|'muted'}[] }
export function nfuItemUrl(id:number){
  return 'https://db.nfuwow.com/80/?item='+id+'&locale=4'
}
