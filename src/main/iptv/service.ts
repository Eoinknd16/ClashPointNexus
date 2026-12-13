import { app } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { gunzipSync } from 'zlib'
import type { IptvChannel, IptvData, IptvPlaylist, IptvProgramme } from '@shared/iptvTypes'

function configPath(): string {
  return app.isPackaged ? join(app.getPath('userData'), 'iptv.config.json') : join(process.cwd(), 'iptv.config.json')
}

export function getPlaylists(): IptvPlaylist[] {
  try {
    const raw = JSON.parse(readFileSync(configPath(), 'utf-8'))
    return Array.isArray(raw) ? raw.filter((p) => p && typeof p.url === 'string') : []
  } catch {
    return []
  }
}

export function savePlaylists(list: IptvPlaylist[]): IptvPlaylist[] {
  const clean = list
    .filter((p) => p && typeof p.url === 'string' && /^https?:\/\//i.test(p.url.trim()))
    .map((p) => ({
      name: String(p.name || 'My playlist').slice(0, 60),
      url: p.url.trim(),
      epg: p.epg ? String(p.epg).trim() : '',
      groups: Array.isArray(p.groups) ? p.groups.map(String) : null,
      hidden: Array.isArray(p.hidden) ? p.hidden.map(String) : []
    }))
  writeFileSync(configPath(), JSON.stringify(clean, null, 2))
  cache = null
  return clean
}

/** Adds a playlist, or updates the one with the same link (the phone's "Send to PC" lands here). */
export function addPlaylist(p: Partial<IptvPlaylist> & { url: string }): IptvPlaylist[] {
  const list = getPlaylists()
  const i = list.findIndex((x) => x.url === p.url)
  const next: IptvPlaylist = {
    name: p.name || (i >= 0 ? list[i].name : 'My playlist'),
    url: p.url,
    epg: p.epg ?? (i >= 0 ? list[i].epg : ''),
    groups: p.groups !== undefined ? p.groups : i >= 0 ? list[i].groups : null,
    hidden: p.hidden ?? (i >= 0 ? list[i].hidden : [])
  }
  if (i >= 0) list[i] = next
  else list.push(next)
  return savePlaylists(list)
}

async function fetchText(url: string, timeoutMs = 25_000): Promise<string> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'Nexus/1.0' } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const buf = Buffer.from(await res.arrayBuffer())
    // Guides are often .xml.gz.
    if (buf[0] === 0x1f && buf[1] === 0x8b) return gunzipSync(buf).toString('utf-8')
    return buf.toString('utf-8')
  } finally {
    clearTimeout(t)
  }
}

function attr(line: string, name: string): string | null {
  const m = new RegExp(`${name}="([^"]*)"`, 'i').exec(line)
  return m ? m[1].trim() || null : null
}

interface Parsed {
  channels: Array<Omit<IptvChannel, 'key' | 'num'> & { chno: number | null }>
  epgUrl: string | null
}

function parseM3u(text: string): Parsed {
  const lines = text.split(/\r?\n/)
  const channels: Parsed['channels'] = []
  let epgUrl: string | null = null
  let pending: { name: string; group: string; logo: string | null; tvgId: string | null; chno: number | null } | null = null
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith('#EXTM3U')) {
      epgUrl = attr(line, 'url-tvg') ?? attr(line, 'x-tvg-url')
      continue
    }
    if (line.startsWith('#EXTINF')) {
      const comma = line.lastIndexOf(',')
      const chno = Number(attr(line, 'tvg-chno'))
      pending = {
        name: (comma >= 0 ? line.slice(comma + 1) : '').trim() || attr(line, 'tvg-name') || 'Channel',
        group: attr(line, 'group-title') || 'Other',
        logo: attr(line, 'tvg-logo'),
        tvgId: attr(line, 'tvg-id'),
        chno: Number.isFinite(chno) && chno > 0 ? chno : null
      }
      continue
    }
    if (line.startsWith('#')) continue
    if (pending) {
      channels.push({ ...pending, url: line })
      pending = null
    }
  }
  return { channels, epgUrl: epgUrl ? epgUrl.split(',')[0].trim() : null }
}

function xmltvTime(s: string): number {
  // 20261213210000 +0000
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-]\d{4})?/.exec(s.trim())
  if (!m) return NaN
  const [, y, mo, d, h, mi, se, tz] = m
  let t = Date.UTC(+y, +mo - 1, +d, +h, +mi, +se)
  if (tz) {
    const sign = tz[0] === '-' ? -1 : 1
    t -= sign * (Number(tz.slice(1, 3)) * 60 + Number(tz.slice(3, 5))) * 60_000
  }
  return t
}

function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim()
}

function parseXmltv(xml: string, wanted: Set<string>, from: number, to: number): Record<string, IptvProgramme[]> {
  const out: Record<string, IptvProgramme[]> = {}
  const re = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(xml))) {
    const head = m[1]
    const ch = /channel="([^"]*)"/.exec(head)?.[1]
    if (!ch || !wanted.has(ch)) continue
    const s = xmltvTime(/start="([^"]*)"/.exec(head)?.[1] ?? '')
    const e = xmltvTime(/stop="([^"]*)"/.exec(head)?.[1] ?? '')
    if (!Number.isFinite(s) || !Number.isFinite(e) || e < from || s > to) continue
    const title = decode(/<title[^>]*>([\s\S]*?)<\/title>/.exec(m[2])?.[1] ?? '')
    const desc = decode(/<desc[^>]*>([\s\S]*?)<\/desc>/.exec(m[2])?.[1] ?? '')
    ;(out[ch] ??= []).push({ s, e, title, desc })
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.s - b.s)
  return out
}

let cache: { at: number; data: IptvData } | null = null
let loading: Promise<IptvData> | null = null

/** Channels and guide for every playlist, cached for 3 hours (force to reload now). */
export async function getIptvData(force = false): Promise<IptvData> {
  if (!force && cache && Date.now() - cache.at < 3 * 3_600_000) return cache.data
  if (loading) return loading
  loading = (async () => {
    const lists = getPlaylists()
    const channels: IptvChannel[] = []
    const groupCount = new Map<string, { count: number; on: boolean }>()
    const guide: Record<string, IptvProgramme[]> = {}
    let error: string | null = null
    let nextNum = 1
    for (const [li, pl] of lists.entries()) {
      try {
        const parsed = parseM3u(await fetchText(pl.url))
        const wantedTvg = new Set<string>()
        const keyByTvg = new Map<string, string[]>()
        for (const c of parsed.channels) {
          const pick = `${c.group}\u0001${c.name}`
          const on = (pl.groups === null || pl.groups.includes(c.group)) && !pl.hidden.includes(pick)
          const g = groupCount.get(c.group) ?? { count: 0, on: pl.groups === null || pl.groups.includes(c.group) }
          g.count++
          groupCount.set(c.group, g)
          if (!on) continue
          const key = `${li}\u0001${pick}`
          const num = c.chno ?? nextNum
          nextNum = Math.max(nextNum, num) + 1
          channels.push({ key, num, name: c.name, group: c.group, logo: c.logo, url: c.url, tvgId: c.tvgId })
          if (c.tvgId) {
            wantedTvg.add(c.tvgId)
            keyByTvg.set(c.tvgId, [...(keyByTvg.get(c.tvgId) ?? []), key])
          }
        }
        const epg = pl.epg || parsed.epgUrl
        if (epg && wantedTvg.size) {
          try {
            const progs = parseXmltv(await fetchText(epg, 60_000), wantedTvg, Date.now() - 3_600_000, Date.now() + 8 * 3_600_000)
            for (const [tvg, list] of Object.entries(progs)) for (const key of keyByTvg.get(tvg) ?? []) guide[key] = list
          } catch (e) {
            error = `The TV guide for ${pl.name} didn't load (${(e as Error).message}).`
          }
        }
      } catch (e) {
        error = `${pl.name} didn't load (${(e as Error).message}). Check the link.`
      }
    }
    channels.sort((a, b) => a.num - b.num)
    const data: IptvData = {
      channels,
      guide,
      groups: [...groupCount.entries()].map(([name, g]) => ({ name, count: g.count, on: g.on })),
      error
    }
    cache = { at: Date.now(), data }
    return data
  })().finally(() => {
    loading = null
  })
  return loading
}
