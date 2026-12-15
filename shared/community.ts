export const announcementLabels: Record<string,string> = { update:'更新通知', maintenance:'维护公告', dev:'开发日志', ban:'封号记录' }
export type Notice = { id:number; slug:string; category:string; title:string; summary:string; published_at:string; body?:string }
export type Board = { slug:string; name:string; description:string }
export type Post = { id:number; title:string; author:string; category:string; category_name:string; replies:number; featured:boolean; created_at:string; body?:string }
export type Reply = { id:number; author:string; body:string; created_at:string }
export type Viewer = { id:number; username:string; display_name:string; email:string|null; game_status:string }
export type Product = { id:number; name:string; description:string; cost:number; stock:number }
export type Order = { id:number; product_name:string; cost:number; created_at:string }
export type Account = { user:Viewer | null; gameProvisioningConfigured:boolean; balance:number; records:{id:number;delta:number;reason:string;created_at:string}[]; characters:{id:number;realm:string;character_name:string}[] }
export type Hero = {guid:number; name:string; race:string; className:string; level:number; online:boolean}
export type GameAchievement = {id:number; player:string; name:string; description:string|null; earnedAt:string|null; points:number|null; level:number|null}
export type Game = {
  status: { state:'online'|'offline'|'connected'|'unavailable'|'unconfigured'; online:number|null; phase:string|null; uptime:string|null }
  players:Hero[]; achievements:GameAchievement[]
  links:{launch:string|null;map:string|null;dkp:string|null}
}
export type Paged<T> = { items:T[]; next:boolean; page:number }
export function shortDate(value: string) { return value?.slice(0,10) || '—' }
export function friendlyError(error: unknown) {
  const e = error as { data?: { data?: { message?: string } }; statusCode?: number } | null
  return e?.data?.data?.message || (e?.statusCode === 503 ? '社区数据库暂未连接，请稍后重试。' : '暂时无法完成操作，请稍后重试。')
}
