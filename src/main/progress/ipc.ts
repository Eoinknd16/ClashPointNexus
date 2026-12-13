import { ipcMain } from 'electron'
import type { CatalogType } from '@shared/stremioTypes'
import type { WatchProgress } from '@shared/progressTypes'
import { clearProgress, getProgress, saveProgress } from './config'
import { accountInfo, login, logout, pullProgress, pushProgress, signedIn } from '../stremio/account'

// Resume anywhere: with a Stremio account linked, the newer of this PC's position and the account's
// wins (the TVs and phone save there too), and positions saved here go to the account as well.
const pushTimers = new Map<string, ReturnType<typeof setTimeout>>()
const lastPush = new Map<string, number>()

function queuePush(entry: WatchProgress): void {
  if (!signedIn()) return
  const key = `${entry.type}:${entry.id}`
  const send = (): void => {
    pushTimers.delete(key)
    lastPush.set(key, Date.now())
    void pushProgress(entry).catch(() => {})
  }
  const t = pushTimers.get(key)
  if (t) clearTimeout(t)
  // Every minute or so while playing, and a few seconds after the last save (when you stop).
  if (Date.now() - (lastPush.get(key) ?? 0) > 60_000) send()
  else pushTimers.set(key, setTimeout(send, 4000))
}

export function registerProgressIpc(): void {
  ipcMain.handle('progress:get', async (_event, type: CatalogType, id: string) => {
    const local = getProgress(type, id)
    if (!signedIn()) return local
    const remote = await Promise.race([
      pullProgress(type, id).catch(() => null),
      new Promise<null>((r) => setTimeout(() => r(null), 2500))
    ])
    if (remote && (!local || remote.updatedAt > local.updatedAt + 5000)) {
      saveProgress(remote)
      return remote
    }
    return local
  })
  ipcMain.handle('progress:save', (_event, entry: WatchProgress) => {
    saveProgress(entry)
    queuePush(entry)
  })
  ipcMain.handle('progress:clear', (_event, type: CatalogType, id: string) => {
    clearProgress(type, id)
  })
  ipcMain.handle('stremioAccount:get', () => accountInfo())
  ipcMain.handle('stremioAccount:login', async (_event, email: string, password: string) => {
    try {
      return { ok: true as const, ...(await login(String(email).trim(), String(password))) }
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) }
    }
  })
  ipcMain.handle('stremioAccount:logout', () => logout())
}
