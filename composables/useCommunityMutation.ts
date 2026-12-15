import { friendlyError } from '~/shared/community'
export function useCommunityMutation() {
  const pending = ref(false), message = ref(''), feedback = ref('')
  async function submit<T = {ok:boolean}>(action: string, body: Record<string,unknown>, after: (value:T) => Promise<void> | void) {
    if (pending.value) return
    pending.value = true
    message.value = ''
    feedback.value = ''
    try {
      const result = await $fetch<T>('/api/community/' + action, { method:'POST', body })
      await after(result)
    } catch (error) { message.value = friendlyError(error) }
    finally { pending.value = false }
  }
  return { pending, message, feedback, submit }
}
