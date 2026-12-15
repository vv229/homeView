import {defineEventHandler,setResponseHeader} from 'h3'
import {requireUser} from '../utils/community-auth'
import {gameProvisionRetryPending} from '../utils/ac-provision'

export default defineEventHandler(async event=>{
  setResponseHeader(event,'Cache-Control','no-store')
  const user=await requireUser(event)
  return {pending:gameProvisionRetryPending(user.id)}
})
