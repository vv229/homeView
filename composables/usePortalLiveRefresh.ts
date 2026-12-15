/** Refresh data without navigating, overlapping requests or running in SSR. */
export function usePortalLiveRefresh(refresh: (signal: AbortSignal) => Promise<unknown>) {
  let interval: ReturnType<typeof setInterval> | undefined
  let active: AbortController | undefined
  async function tick() {
    if (active || document.visibilityState === 'hidden') return
    const controller = new AbortController()
    active = controller
    try { await refresh(controller.signal) }
    catch { /* Keep the last rendered data; try again on the next tick. */ }
    finally { if (active === controller) active = undefined }
  }
  onMounted(() => { interval = setInterval(() => { void tick() }, 15000) })
  onBeforeUnmount(() => {
    if (interval) clearInterval(interval)
    active?.abort()
  })
}
