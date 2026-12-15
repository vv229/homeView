import { createError, type H3Event } from 'h3'
import { authLimit, clearSessionCookie, passwordHash, passwordMatches } from './community-auth'
import { change, rows, transaction } from './community-db'
import { changeGamePasswordThroughSoap, gameProvisionConfigured } from './ac-provision'
import { validGamePassword } from './provision-soap'
import { confirmGamePasswordTarget } from './store-game-data'

type PasswordTarget = {
  username:string; password_hash:string; game_status:string
  game_account_id:number|null; game_account_joined:number|null
}

function fail(statusCode:number,message:string):never {
  throw createError({statusCode,data:{message}})
}

export async function updateCommunityPassword(event:H3Event,id:number,current:string,next:string) {
  await authLimit(event,'password:'+id,12)
  const [initial]=await rows<{password_hash:string}>('SELECT password_hash FROM users WHERE id=?',[id])
  if (!initial || !await passwordMatches(current,initial.password_hash)) fail(401,'当前密码不正确。')
  const hash=await passwordHash(next)
  let gameConfirmed=false
  try {
    await transaction(async db=>{
      const [user]=await rows<PasswordTarget>(`SELECT username,password_hash,game_status,game_account_id,game_account_joined
        FROM users WHERE id=? FOR UPDATE`,[id],db)
      if (!user || user.password_hash!==initial.password_hash) fail(409,'密码已更改，请重新登录。')
      if (user.game_status==='processing') fail(409,'游戏账号正在创建，请稍后再修改密码。')
      if (user.game_status==='created') {
        if (!/^[a-z0-9_]{3,16}$/.test(user.username)) fail(409,'游戏账号名称无法核对，本次未修改密码。')
        if (!validGamePassword(next)) fail(400,'同步改密需使用 10–16 位英文字母、数字或英文符号，不含空格。')
        if (!gameProvisionConfigured()) fail(503,'游戏改密服务尚未配置。本次未修改密码，请先配置本机 AzerothCore SOAP。')
        await confirmGamePasswordTarget(user)
        await changeGamePasswordThroughSoap(user.username,next)
        gameConfirmed=true
      }
      // Keep the row locked across SOAP so concurrent password changes never
      // enqueue two different passwords based on the same current credential.
      const updated=await change('UPDATE users SET password_hash=? WHERE id=?',[hash,id],db)
      if (!updated.affectedRows) fail(409,'社区密码未写入，请重试。')
      await change('DELETE FROM sessions WHERE user_id=?',[id],db)
    })
  } catch (error) {
    if (gameConfirmed) {
      // SOAP and the SQL database cannot commit atomically. Never auto-replay
      // or attempt to roll back the game using the previous website password.
      fail(503,'游戏密码已更新，但网站未能确认保存。请先用新密码验证网站是否可登录；若不能，用原网站密码重新提交同一个新密码。')
    }
    throw error
  }
  clearSessionCookie(event)
  return {ok:true,gamePasswordSynced:gameConfirmed}
}
