function httpUrl(value?: string) {
  try { const url = new URL(value ?? ''); return ['https:', 'http:'].includes(url.protocol) ? url.href : null }
  catch { return null }
}
// Keep the read-only AzerothCore adapter separate from the community database.
export interface GameDirectory {
  status: { state: 'online' | 'offline' | 'unconfigured'; online: number | null; phase: string | null; uptime: string | null }
  players: { name: string; race: string; level: number }[]
  achievements: { player: string; name: string }[]
  links: { launch: string | null; map: string | null; dkp: string | null }
}
export async function getGameDirectory(): Promise<GameDirectory> {
  return {
    status: { state: 'unconfigured', online: null, phase: null, uptime: null },
    players: [], achievements: [],
    links: { launch: httpUrl(process.env.GAME_LAUNCH_URL), map: httpUrl(process.env.GAME_MAP_URL), dkp: httpUrl(process.env.GAME_DKP_URL) },
  }
}
