import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import { parseProgressionFlags, progressionPlan, type Plan } from '../../shared/progression'

const MAX_CONFIG_SIZE = 256 * 1024
let cached: { path: string; until: number; pending: Promise<Plan> } | undefined

async function readPlan(path: string): Promise<Plan> {
  try {
    // Never echo config text, the local path or filesystem errors into the API.
    const file = await open(path, constants.O_RDONLY | (constants.O_NONBLOCK || 0))
    try {
      const info = await file.stat()
      if (!info.isFile() || info.size > MAX_CONFIG_SIZE) return progressionPlan('fallback')
      const bytes = Buffer.alloc(MAX_CONFIG_SIZE + 1)
      let size = 0
      while (size < bytes.length) {
        const { bytesRead } = await file.read(bytes, size, bytes.length - size, null)
        if (!bytesRead) break
        size += bytesRead
      }
      if (size > MAX_CONFIG_SIZE) return progressionPlan('fallback')
      const flags = parseProgressionFlags(bytes.toString('utf8', 0, size))
      if (flags.size) return progressionPlan('server-config', flags)
    } finally {
      await file.close()
    }
  } catch { /* Local config may be briefly unavailable during a server update. */ }
  return progressionPlan('fallback')
}

export function getProgressionPlan(): Promise<Plan> {
  const path = process.env.AC_PROGRESSION_CONFIG?.trim()
  if (!path) return Promise.resolve(progressionPlan())
  if (cached?.path !== path || cached.until <= Date.now()) {
    cached = { path, until: Date.now() + 10_000, pending: readPlan(path) }
  }
  return cached.pending
}
