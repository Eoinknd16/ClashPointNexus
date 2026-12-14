import { app, BrowserWindow, ipcMain, net } from 'electron'
import { autoUpdater } from 'electron-updater'
import { createHash, createPublicKey, verify } from 'crypto'
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { UpdateStatus } from '@shared/updateTypes'

const isDev = !app.isPackaged

/**
 * Update channel: 'stable' (default) only gets releases promoted to stable on GitHub;
 * 'beta' gets every release, including pre-releases that haven't been promoted yet.
 */
export type UpdateChannel = 'stable' | 'beta'
function channelFile(): string {
  return join(app.getPath('userData'), 'update-channel.json')
}
export function getChannel(): UpdateChannel {
  try {
    if (existsSync(channelFile())) return JSON.parse(readFileSync(channelFile(), 'utf8')).channel === 'beta' ? 'beta' : 'stable'
  } catch {
    // fall through to stable
  }
  return 'stable'
}
function applyChannel(): void {
  autoUpdater.allowPrerelease = getChannel() === 'beta'
  // Going back to stable keeps the newer beta installed until stable catches up.
  autoUpdater.allowDowngrade = false
}

let status: UpdateStatus = { state: 'idle', version: null, error: null, progressPercent: null }

/**
 * Updates are only installed once they're checked to be genuinely ours. Every release carries
 * nexus-release.sig.json (made by .github/scripts/sign-release.mjs in the Release workflow): the
 * SHA-512 of each file, signed with Nexus's Ed25519 release key, which lives only in the repo's
 * GitHub secrets. The downloaded installer has to match a file in it and the signature has to
 * check out against one of these public keys, or it isn't installed.
 * "c5084dda" signs every release; "74ae584c" is the offline backup.
 */
const RELEASE_KEYS: Record<string, string> = {
  c5084dda: 'lULNbX3JVlGiU7CyMBwoPcwyW6RmJL14lz1W0cSlGb0=',
  '74ae584c': 'HWYdaeXqh4hOBJXALpxYdly5WdJuj9bgimCx4qwnXkg='
}
const RELEASES = 'https://github.com/Eoinknd16/ClashPointNexus/releases/download'

/** The version whose downloaded installer passed the check; only that one may be installed. */
let verifiedVersion: string | null = null

function sha512File(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha512')
    createReadStream(path)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')))
      .on('error', reject)
  })
}

/** Throws (with a reason a person can read) unless `file` is the signed installer of `version`. */
export async function verifyUpdate(version: string, file: string): Promise<void> {
  const res = await net.fetch(`${RELEASES}/v${version}/nexus-release.sig.json`)
  if (!res.ok) throw new Error(`couldn't get its signature (HTTP ${res.status})`)
  const env = (await res.json()) as { signed?: unknown; signature?: unknown; key?: unknown }
  const pk = typeof env.key === 'string' ? RELEASE_KEYS[env.key] : undefined
  if (!pk || typeof env.signed !== 'string' || typeof env.signature !== 'string') throw new Error("it isn't signed")
  const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(pk, 'base64').toString('base64url') }, format: 'jwk' })
  if (!verify(null, Buffer.from(env.signed, 'utf8'), key, Buffer.from(env.signature, 'base64'))) {
    throw new Error("its signature doesn't match")
  }
  const manifest = JSON.parse(env.signed) as { product?: string; version?: string; files?: Record<string, string> }
  if (manifest.product !== 'pc' || manifest.version !== version) throw new Error("it isn't signed for this version")
  const hash = await sha512File(file)
  if (!Object.values(manifest.files ?? {}).includes(hash)) throw new Error("the download doesn't match its signature")
}

function setStatus(next: UpdateStatus): void {
  status = next
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send('updater:status', status)
  }
}

/** Always registered, even in dev — `check`/`quitAndInstall` just report
 * "unsupported" there instead of the renderer getting a missing-channel error. */
export function registerUpdaterIpc(): void {
  ipcMain.handle('updater:getStatus', () => status)
  ipcMain.handle('updater:getVersion', () => app.getVersion())
  ipcMain.handle('updater:getChannel', () => getChannel())
  ipcMain.handle('updater:setChannel', async (_e, channel: UpdateChannel) => {
    const c: UpdateChannel = channel === 'beta' ? 'beta' : 'stable'
    writeFileSync(channelFile(), JSON.stringify({ channel: c }))
    applyChannel()
    if (!isDev) autoUpdater.checkForUpdates().catch(() => {})
    return c
  })

  ipcMain.handle('updater:check', async () => {
    if (isDev) {
      setStatus({ state: 'unsupported', version: null, error: null, progressPercent: null })
      return
    }
    setStatus({ state: 'checking', version: null, error: null, progressPercent: null })
    try {
      applyChannel()
      await autoUpdater.checkForUpdates()
    } catch (error) {
      setStatus({
        state: 'error',
        version: null,
        error: error instanceof Error ? error.message : String(error),
        progressPercent: null
      })
    }
  })

  ipcMain.handle('updater:quitAndInstall', () => {
    // Silent + force-relaunch: without these args, NSIS opens its full
    // assisted-install wizard (Next/Install/Finish), which needs a mouse.
    // `isSilentInstall=true` runs the installer with the standard NSIS `/S`
    // flag instead — no UI at all — and `isForceRunAfter=true` relaunches
    // the app automatically once it's done, so the whole thing is hands-off.
    if (status.state === 'downloaded' && status.version && status.version === verifiedVersion) autoUpdater.quitAndInstall(true, true)
  })
}

/**
 * Checks GitHub Releases (configured via package.json's "build.publish") for a
 * newer version, downloads it in the background, and installs it the next
 * time the app quits — or immediately if the user picks "Restart to Install"
 * in Settings once it's downloaded. Only wired up in packaged builds;
 * `npm run dev` has no update feed to check against.
 */
export function initAutoUpdater(): void {
  autoUpdater.autoDownload = true
  // Turned on per update, once its download has passed verifyUpdate().
  autoUpdater.autoInstallOnAppQuit = false
  applyChannel()

  autoUpdater.on('checking-for-update', () => {
    setStatus({ state: 'checking', version: null, error: null, progressPercent: null })
  })
  autoUpdater.on('update-available', (info) => {
    autoUpdater.autoInstallOnAppQuit = false
    verifiedVersion = null
    setStatus({ state: 'downloading', version: info.version, error: null, progressPercent: 0 })
  })
  autoUpdater.on('update-not-available', () => {
    setStatus({ state: 'not-available', version: null, error: null, progressPercent: null })
  })
  autoUpdater.on('download-progress', (progress) => {
    setStatus({
      state: 'downloading',
      version: status.version,
      error: null,
      progressPercent: Math.round(progress.percent)
    })
  })
  autoUpdater.on('update-downloaded', (info) => {
    autoUpdater.autoInstallOnAppQuit = false
    verifiedVersion = null
    setStatus({ state: 'downloading', version: info.version, error: null, progressPercent: 100 })
    verifyUpdate(info.version, info.downloadedFile)
      .then(() => {
        verifiedVersion = info.version
        autoUpdater.autoInstallOnAppQuit = true
        setStatus({ state: 'downloaded', version: info.version, error: null, progressPercent: 100 })
      })
      .catch((error) => {
        setStatus({
          state: 'error',
          version: null,
          error: `Update ${info.version} wasn't installed: ${error instanceof Error ? error.message : String(error)}`,
          progressPercent: null
        })
      })
  })
  autoUpdater.on('error', (error) => {
    setStatus({ state: 'error', version: null, error: error.message, progressPercent: null })
  })

  autoUpdater.checkForUpdatesAndNotify().catch((error) => {
    setStatus({
      state: 'error',
      version: null,
      error: error instanceof Error ? error.message : String(error),
      progressPercent: null
    })
  })
}
