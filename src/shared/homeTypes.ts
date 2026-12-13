import type { GameEntry } from './steamTypes'
import type { CatalogItem, CatalogType } from './stremioTypes'

export type ContinueSuggestion =
  | { kind: 'game'; title: string; subtitle: string; poster: string | null; progressPercent: null; game: GameEntry }
  | {
      kind: 'tv'
      title: string
      subtitle: string
      poster: string | null
      /** 0-100, or null if the title has no known duration to measure against. */
      progressPercent: number | null
      tab: CatalogType
      item: CatalogItem
    }

/** Counts for Home's stats card -- computed main-side so Home doesn't pull
 * the full Steam library and watch library across IPC just to count them. */
export interface HomeLibraryStats {
  movies: number
  series: number
  games: number
}

/** One card on the new Home: a title to resume, a library title, or a game.
 * Everything the hero shows is precomputed main-side so the renderer only
 * lays it out. */
export interface HomeFeedItem {
  key: string
  kind: 'tv' | 'game'
  title: string
  /** Short label over the title, e.g. "NEW EPISODE", "CONTINUE". */
  badge: string
  /** One line of facts: "Series · 2024 · Drama · IMDb 8.7". */
  meta: string
  description: string | null
  /** "Cast A, Cast B · Dir. Someone", or null when none is known. */
  people: string | null
  /** Under the card: "S2 E6 · 24m left". */
  subtitle: string
  /** The main button's label: "Resume S2 E6", "Play". */
  cta: string
  progressPercent: number | null
  /** Wide art for the full-screen backdrop. */
  backdrop: string | null
  /** Art for the card itself (landscape where there is one). */
  card: string | null
  logo: string | null
  tab?: CatalogType
  item?: CatalogItem
  game?: GameEntry
}

export interface HomeFeedRow {
  key: string
  label: string
  items: HomeFeedItem[]
}

export interface HomeFeed {
  rows: HomeFeedRow[]
}
