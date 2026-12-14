import { app } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { CatalogType } from '@shared/stremioTypes'
import type { WatchProgress } from '@shared/progressTypes'

/**
 * The Stremio account on the PC: only Stremio's login key is saved, never the password.
 * It's what lets "resume anywhere" work: stop on the TV or phone, carry on here at the same point,
 * and the other way round (they all keep progress on the same account).
 */
const API = 'https://api.strem.io/api'

interface Account {
  authKey: string
  email: string
}

function accountPath(): string {
  return app.isPackaged ? join(app.getPath('userData'), 'stremio-account.json') : join(process.cwd(), 'stremio-account.json')
}

function load(): Account | null {
  try {
    if (!existsSync(accountPath())) return null
    const a = JSON.parse(readFileSync(accountPath(), 'utf-8')) as Partial<Account>
    return a.authKey ? { authKey: a.authKey, email: a.email ?? '' } : null
  } catch {
    return null
  }
}

let account: Account | null | undefined

function current(): Account | null {
  if (account === undefined) account = load()
  return account
}

async function call<T>(method: string, body: Record<string, unknown>, timeoutMs = 8000): Promise<T> {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const r = await fetch(`${API}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctl.signal
    })
    const j = (await r.json()) as { result?: T; error?: { message?: string } }
    if (j.error) throw new Error(j.error.message || 'Sign-in error')
    return j.result as T
  } finally {
    clearTimeout(t)
  }
}

export function accountInfo(): { email: string | null } {
  const a = current()
  return { email: a ? a.email || 'your account' : null }
}

export async function login(email: string, password: string): Promise<{ email: string }> {
  const r = await call<{ authKey: string }>('login', { type: 'Login', email, password, facebook: false })
  if (!r?.authKey) throw new Error('The account didn’t accept that')
  account = { authKey: r.authKey, email }
  writeFileSync(accountPath(), JSON.stringify(account, null, 2))
  return { email }
}

export function logout(): void {
  const a = current()
  account = null
  writeFileSync(accountPath(), JSON.stringify({}, null, 2))
  if (a) void call('logout', { type: 'Logout', authKey: a.authKey }).catch(() => {})
}

interface LibItem {
  _id: string
  name?: string
  type?: string
  poster?: string
  removed?: boolean
  temp?: boolean
  _ctime?: string
  _mtime?: string
  state?: Record<string, unknown>
  [k: string]: unknown
}

async function getItem(authKey: string, id: string): Promise<LibItem | null> {
  const items = await call<LibItem[]>('datastoreGet', { authKey, collection: 'libraryItem', all: false, ids: [id] }, 4000)
  return (items ?? []).find((i) => i._id === id) ?? null
}

/** The account's position for a title, as a WatchProgress (null if none or not signed in). */
export async function pullProgress(type: CatalogType, id: string): Promise<WatchProgress | null> {
  const a = current()
  if (!a) return null
  const o = await getItem(a.authKey, id)
  const st = (o?.state ?? {}) as { timeOffset?: number; duration?: number; video_id?: string; lastWatched?: string }
  if (!o || !st.timeOffset) return null
  const at = Date.parse(st.lastWatched || o._mtime || '') || 0
  const out: WatchProgress = {
    type,
    id,
    positionSeconds: st.timeOffset / 1000,
    durationSeconds: st.duration ? st.duration / 1000 : null,
    updatedAt: at
  }
  if (type === 'series' && st.video_id && st.video_id !== id) {
    const parts = st.video_id.split(':')
    const ep = Number(parts[parts.length - 1])
    const season = Number(parts[parts.length - 2])
    if (Number.isFinite(ep) && Number.isFinite(season)) {
      out.season = season
      out.episode = ep
      out.episodeId = st.video_id
    }
  }
  return out
}

/** Saves a position to the account (in the same shape the official apps and the TVs use). */
export async function pushProgress(p: WatchProgress, name?: string, poster?: string): Promise<void> {
  const a = current()
  if (!a) return
  const now = new Date().toISOString()
  let o: LibItem | null = await getItem(a.authKey, p.id).catch(() => null)
  if (!o && !name && /^tt\d+/.test(p.id)) {
    // New to the account: give it its real name and poster so it shows properly in Continue Watching.
    const m = await fetch(`https://v3-cinemeta.strem.io/meta/${p.type}/${p.id}.json`)
      .then((r) => r.json() as Promise<{ meta?: { name?: string; poster?: string } }>)
      .catch(() => ({ meta: undefined }))
    name = m.meta?.name
    poster = m.meta?.poster
  }
  o = o ?? {
    _id: p.id,
    name: name ?? p.id,
    type: p.type,
    poster: poster ?? '',
    posterShape: 'poster',
    removed: true,
    temp: true,
    _ctime: now,
    behaviorHints: { defaultVideoId: null, featuredVideoId: null, hasScheduledVideos: false }
  }
  const st = (o.state ?? {}) as Record<string, number | string | boolean | null>
  const vid = p.episodeId ?? (p.season != null && p.episode != null ? `${p.id}:${p.season}:${p.episode}` : p.id)
  const sameVideo = (st.video_id || o._id) === vid
  const dur = p.durationSeconds ?? 0
  const finished = dur > 0 && p.positionSeconds >= dur * 0.9
  const wasFinished = sameVideo && Number(st.duration) > 0 && Number(st.timeOffset) >= Number(st.duration) * 0.9
  o.state = {
    ...st,
    lastWatched: now,
    timeWatched: Math.round((sameVideo ? Number(st.timeWatched) || 0 : 0) + 5000),
    timeOffset: Math.round(p.positionSeconds * 1000),
    overallTimeWatched: Math.round((Number(st.overallTimeWatched) || 0) + 5000),
    timesWatched: (Number(st.timesWatched) || 0) + (finished && !wasFinished ? 1 : 0),
    flaggedWatched: Number(st.flaggedWatched) || 0,
    duration: Math.round(dur * 1000),
    video_id: vid
  }
  o._mtime = now
  await call('datastorePut', { authKey: a.authKey, collection: 'libraryItem', changes: [o] })
}

export function signedIn(): boolean {
  return !!current()
}
