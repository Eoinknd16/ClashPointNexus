import type { HomeFeed, HomeFeedItem, HomeFeedRow } from '@shared/homeTypes'
import type { CatalogType } from '@shared/stremioTypes'
import type { WatchProgress } from '@shared/progressTypes'
import type { GameEntry } from '@shared/steamTypes'
import { seasonSortKey } from '@shared/stremioTypes'
import { getAllProgressForType } from '../progress/config'
import { listLibrary } from '../library/config'
import { getSteamLibrary } from '../steam/service'
import { fetchHomeMeta, fetchSeriesMeta } from '../stremio/cinemeta'

const CONTINUE_CAP = 10
const LIBRARY_CAP = 10
const GAMES_CAP = 10

function steamArt(appId: number, kind: 'header' | 'library_hero'): string {
  return `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/${kind}.jpg`
}

function minutesLeft(p: WatchProgress): number | null {
  if (!p.durationSeconds || p.durationSeconds <= 0) return null
  return Math.max(0, Math.round((p.durationSeconds - p.positionSeconds) / 60))
}

function percent(p: WatchProgress): number | null {
  if (!p.durationSeconds || p.durationSeconds <= 0) return null
  return Math.max(0, Math.min(100, Math.round((p.positionSeconds / p.durationSeconds) * 100)))
}

function leftLabel(mins: number | null): string {
  if (mins == null) return ''
  if (mins >= 60) return `${Math.floor(mins / 60)}h ${mins % 60}m left`
  return `${mins}m left`
}

function peopleLine(cast: string[], director: string[]): string | null {
  const parts: string[] = []
  if (cast.length) parts.push(cast.slice(0, 3).join(', '))
  if (director.length) parts.push(`Dir. ${director[0]}`)
  return parts.length ? parts.join(' · ') : null
}

function metaLine(type: CatalogType, year: string | null, genres: string[], rating: string | null): string {
  const parts = [type === 'series' ? 'Series' : 'Film']
  if (year) parts.push(year)
  if (genres.length) parts.push(genres.slice(0, 2).join(', '))
  if (rating) parts.push(`IMDb ${rating}`)
  return parts.join(' · ')
}

async function tvItem(p: WatchProgress): Promise<HomeFeedItem | null> {
  const meta = await fetchHomeMeta(p.type, p.id)
  if (!meta) return null
  let badge = 'CONTINUE'
  let subtitle = leftLabel(minutesLeft(p)) || 'Continue watching'
  let cta = 'Resume'
  let progressPercent = percent(p)
  if (p.type === 'series' && p.season != null && p.episode != null) {
    const ep = `S${p.season} E${p.episode}`
    subtitle = [ep, leftLabel(minutesLeft(p))].filter(Boolean).join(' · ')
    cta = `Resume ${ep}`
    try {
      const series = await fetchSeriesMeta(p.id)
      const sorted = [...series.episodes].sort(
        (a, b) => seasonSortKey(a.season) - seasonSortKey(b.season) || a.episode - b.episode
      )
      const at = sorted.findIndex((e) => e.season === p.season && e.episode === p.episode)
      const next = at >= 0 ? sorted[at + 1] : undefined
      const almostDone = (progressPercent ?? 0) >= 90
      if (next && almostDone) {
        const aired = next.released ? Date.parse(next.released) <= Date.now() : false
        if (aired) {
          badge = 'NEW EPISODE'
          subtitle = `S${next.season} E${next.episode} · up next`
          cta = `Play S${next.season} E${next.episode}`
          progressPercent = null
        }
      }
    } catch {
      // No episode list: the plain resume line above stands.
    }
  }
  return {
    key: `${p.type}:${p.id}`,
    kind: 'tv',
    title: meta.name,
    badge,
    meta: metaLine(p.type, meta.year, meta.genres, meta.imdbRating),
    description: meta.description,
    people: peopleLine(meta.cast, meta.director),
    subtitle,
    cta,
    progressPercent,
    backdrop: meta.background ?? meta.poster,
    card: meta.background ?? meta.poster,
    logo: meta.logo,
    tab: p.type,
    item: {
      id: p.id,
      type: p.type,
      name: meta.name,
      poster: meta.poster,
      description: meta.description,
      year: meta.year,
      released: null,
      genres: meta.genres
    }
  }
}

async function libraryItem(type: CatalogType, id: string, fallbackName: string, poster: string | null): Promise<HomeFeedItem> {
  const meta = await fetchHomeMeta(type, id).catch(() => null)
  const name = meta?.name ?? fallbackName
  return {
    key: `lib:${type}:${id}`,
    kind: 'tv',
    title: name,
    badge: 'IN YOUR LIBRARY',
    meta: meta ? metaLine(type, meta.year, meta.genres, meta.imdbRating) : type === 'series' ? 'Series' : 'Film',
    description: meta?.description ?? null,
    people: meta ? peopleLine(meta.cast, meta.director) : null,
    subtitle: type === 'series' ? 'Series' : 'Film',
    cta: 'Play',
    progressPercent: null,
    backdrop: meta?.background ?? meta?.poster ?? poster,
    card: meta?.background ?? meta?.poster ?? poster,
    logo: meta?.logo ?? null,
    tab: type,
    item: {
      id,
      type,
      name,
      poster: meta?.poster ?? poster,
      description: meta?.description ?? null,
      year: meta?.year ?? null,
      released: null,
      genres: meta?.genres ?? []
    }
  }
}

function hoursLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min played`
  return `${Math.round(minutes / 60)} h played`
}

function lastPlayedLabel(unixSeconds: number): string {
  if (!unixSeconds) return 'Not played yet'
  const days = Math.floor((Date.now() / 1000 - unixSeconds) / 86400)
  if (days <= 0) return 'Played today'
  if (days === 1) return 'Played yesterday'
  if (days < 14) return `Played ${days} days ago`
  return `Played ${new Date(unixSeconds * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
}

function gameItem(g: GameEntry): HomeFeedItem {
  const facts = [g.imageAppId ? 'Steam' : 'Shortcut', hoursLabel(g.playtimeForeverMinutes)]
  if (g.updatePending) facts.push('Update ready')
  return {
    key: `game:${g.id}`,
    kind: 'game',
    title: g.name,
    badge: g.installed ? 'YOUR GAMES' : 'NOT INSTALLED',
    meta: facts.join(' · '),
    description: null,
    people: null,
    subtitle: lastPlayedLabel(g.lastPlayed),
    cta: g.installed ? 'Play' : 'Install',
    progressPercent: null,
    backdrop: g.imageAppId ? steamArt(g.imageAppId, 'library_hero') : g.imageDataUrl ?? null,
    card: g.imageAppId ? steamArt(g.imageAppId, 'header') : g.imageDataUrl ?? null,
    logo: null,
    game: g
  }
}

let lastFeed: HomeFeed | null = null

/** The rows on the new Home: what you were watching, what you saved, and
 * your games. Each part fails on its own -- a Cinemeta hiccup still leaves
 * the games row, and no Steam key still leaves the TV rows. */
export async function getHomeFeed(): Promise<HomeFeed> {
  const progress = [...getAllProgressForType('movie'), ...getAllProgressForType('series')]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, CONTINUE_CAP)

  const continuing = Promise.all(progress.map((p) => tvItem(p).catch(() => null))).then((xs) =>
    xs.filter((x): x is HomeFeedItem => x !== null)
  )

  const inProgress = new Set(progress.map((p) => `${p.type}:${p.id}`))
  const saved = listLibrary()
    .filter((e) => !inProgress.has(`${e.type}:${e.id}`))
    .slice(0, LIBRARY_CAP)
  const library = Promise.all(saved.map((e) => libraryItem(e.type, e.id, e.name, e.poster)))

  const games = getSteamLibrary()
    .then((lib) =>
      [...lib.games]
        .sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.lastPlayed - a.lastPlayed)
        .slice(0, GAMES_CAP)
        .map(gameItem)
    )
    .catch(() => [] as HomeFeedItem[])

  const [c, l, g] = await Promise.all([continuing.catch(() => []), library.catch(() => []), games])
  const rows: HomeFeedRow[] = []
  if (c.length) rows.push({ key: 'continue', label: 'Continue watching', items: c })
  if (g.length) rows.push({ key: 'games', label: 'Your games', items: g })
  if (l.length) rows.push({ key: 'library', label: 'Your library', items: l })
  lastFeed = { rows }
  return lastFeed
}

/** The last feed built this session, for an instant Home paint on return. */
export function getCachedHomeFeed(): HomeFeed | null {
  return lastFeed
}
