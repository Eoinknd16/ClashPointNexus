import { SectionShell } from '../components/SectionShell'
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowUp,
  Calendar,
  ChevronRight,
  Download,
  Gamepad2,
  Lock,
  Play,
  Puzzle,
  Search,
  Star,
  Trophy,
  type LucideIcon
} from 'lucide-react'
import { CardArt, FocusableCard, type CardItem } from '../components/FocusableCard'
import { BackButton, CloseButton } from '../components/NavButtons'
import { OnScreenKeyboard } from '../components/OnScreenKeyboard'
import { KEY_ROWS, applyKey, clampKeyboardFocus } from '../components/onScreenKeyboardLayout'
import { useNavListener } from '../input/useNavListener'
import { ClassicRows, HOME_SHELLS, ThemedBrowse, type ShellItem, type ThemedRow } from '../components/ThemedBrowse'
import { useThemeStore } from '../state/themeStore'
import { PluginHost } from '../plugins/PluginHost'
import { useStatusStore } from '../state/statusStore'
import { useNavigationStore } from '../state/navigationStore'
import type { AchievementDetail, AchievementProgress, GameEntry, GameStoreInfo } from '@shared/steamTypes'
import { pluginPlacement, type InstalledPlugin } from '@shared/pluginTypes'

const COLUMNS = 5
const FILTERS = ['installed', 'notInstalled', 'all', 'favorites', 'controllerFriendly'] as const
type Filter = (typeof FILTERS)[number]

function filterLabel(f: Filter): string {
  switch (f) {
    case 'installed':
      return 'Installed'
    case 'notInstalled':
      return 'Not Installed'
    case 'all':
      return 'All Games'
    case 'favorites':
      return 'Favorites'
    case 'controllerFriendly':
      return 'Controller Friendly'
  }
}

function filterIcon(f: Filter): LucideIcon | null {
  switch (f) {
    case 'favorites':
      return Star
    case 'controllerFriendly':
      return Gamepad2
    default:
      return null
  }
}
// filterIndex ranges 0..FILTERS.length inclusive — FILTERS.length itself is a
// search bubble, reachable by d-pad but not by the bumpers (switchFilter stays
// clamped to the real filters, so a quick bumper tap can't pop the keyboard).
type Zone = 'filters' | 'grid' | 'detail' | 'achievements' | 'keyboard'

// Steam's CDN has several differently-named assets per app, and not every
// one exists for every appId (older/delisted/unusual titles especially) —
// tried in this order as a fallback chain, not just the first one.
function steamImageCandidates(appId: number): string[] {
  const base = `https://cdn.akamai.steamstatic.com/steam/apps/${appId}`
  return [`${base}/header.jpg`, `${base}/capsule_616x353.jpg`, `${base}/library_hero.jpg`]
}

function gameToShell(g: GameEntry): ShellItem {
  const base = g.imageAppId ? `https://cdn.akamai.steamstatic.com/steam/apps/${g.imageAppId}` : null
  return {
    id: g.id,
    name: g.name,
    poster: base ? `${base}/library_600x900.jpg` : (g.imageDataUrl ?? null),
    art: base ? `${base}/library_hero.jpg` : (g.imageDataUrl ?? null),
    logo: base ? `${base}/logo.png` : null,
    meta: [formatPlaytime(g.playtimeForeverMinutes), g.installed ? 'Installed' : 'Not installed'].join('  ·  '),
    description: g.lastPlayed ? `Last played ${new Date(g.lastPlayed * (g.lastPlayed < 1e12 ? 1000 : 1)).toLocaleDateString()}` : null
  }
}

function formatPlaytime(minutes: number): string {
  if (minutes <= 0) return 'Not played yet'
  const hours = minutes / 60
  return hours >= 10 ? `${Math.round(hours)} hrs` : `${hours.toFixed(1)} hrs`
}

function formatLastPlayed(lastPlayed: number): string {
  if (lastPlayed <= 0) return 'Never played'
  return `Last played ${new Date(lastPlayed * 1000).toLocaleDateString()}`
}

function formatUnlockDate(unlockTimeSeconds: number | null): string {
  if (!unlockTimeSeconds) return ''
  return new Date(unlockTimeSeconds * 1000).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  })
}

function gameStatusLabel(game: GameEntry): string | null {
  if (game.downloadProgressPercent != null) return `Downloading ${game.downloadProgressPercent}%`
  if (game.updatePending) return 'Update available'
  return null
}

function gameStatusIcon(game: GameEntry): LucideIcon | null {
  if (game.downloadProgressPercent != null) return Download
  if (game.updatePending) return ArrowUp
  return null
}

function toCardItem(game: GameEntry): CardItem {
  const steamCandidates = game.imageAppId ? steamImageCandidates(game.imageAppId) : []
  const status = gameStatusLabel(game)
  return {
    id: game.id,
    title: game.name,
    subtitle: status ?? (game.installed ? formatPlaytime(game.playtimeForeverMinutes) : 'Not installed'),
    imageUrl: game.imageDataUrl ?? steamCandidates[0],
    imageFallbacks: game.imageDataUrl ? undefined : steamCandidates.slice(1),
    icon: Gamepad2,
    gradientDirection: 'bg-gradient-to-br',
    favorite: game.favorite
  }
}

// A plugin declaring placement: 'games' (see shared/pluginTypes.ts) is
// appended to whichever filtered/sorted game cards are already showing —
// never replacing or reordering them, so this can never conflict with a
// real Steam entry (or another plugin) over the same slot; it's always
// just one more item at the end of the same list, keyed by its own unique
// id. Deliberately narrower than a full GameEntry: no favorite/achievement/
// controller-support data exists for a plugin here, so it only ever shows
// under the two filters where "yes, this is available to play" is
// unambiguous (installed/all) and never while searching (see below).
function pluginToCardItem(plugin: InstalledPlugin): CardItem {
  return {
    id: `plugin:${plugin.manifest.id}`,
    title: plugin.manifest.name,
    subtitle: 'Plugin',
    imageUrl: plugin.iconUrl ?? undefined,
    icon: Puzzle,
    gradientDirection: 'bg-gradient-to-br'
  }
}

function launchOrInstall(game: GameEntry, setMessage: (message: string) => void): void {
  if (game.launch.type === 'steam' && !game.installed) {
    setMessage(`Installing ${game.name}...`)
    window.api.steam.install(game.launch.appId)
  } else {
    setMessage(`Launching ${game.name}...`)
    window.api.steam.launch(game.launch)
  }
}

export function GamesScreen(): JSX.Element {
  const [allGames, setAllGames] = useState<GameEntry[]>([])
  const [gamePlugins, setGamePlugins] = useState<InstalledPlugin[]>([])
  const [runningPlugin, setRunningPlugin] = useState<{ id: string; name: string } | null>(null)
  const [filter, setFilter] = useState<Filter>('installed')
  const [searchQuery, setSearchQuery] = useState('')
  const [zone, setZone] = useState<Zone>('filters')
  const [filterIndex, setFilterIndex] = useState(0)
  const [gridIndex, setGridIndex] = useState(0)
  const [selectedGame, setSelectedGame] = useState<GameEntry | null>(null)
  const shell = useThemeStore((st) => st.allThemes.find((t) => t.id === st.themeId)?.shell ?? '')
  const themed = HOME_SHELLS.has(shell)
  const [tRow, setTRow] = useState(0)
  const [tCol, setTCol] = useState(0)
  const [kbRow, setKbRow] = useState(0)
  const [kbCol, setKbCol] = useState(0)
  const [kbValue, setKbValue] = useState('')
  const [kbShift, setKbShift] = useState(false)
  const [achievements, setAchievements] = useState<AchievementProgress | null>(null)
  const [achievementDetails, setAchievementDetails] = useState<AchievementDetail[] | null>(null)
  const [achievementDetailsLoading, setAchievementDetailsLoading] = useState(false)
  const [achievementIndex, setAchievementIndex] = useState(0)
  const [storeInfo, setStoreInfo] = useState<GameStoreInfo | null>(null)
  const [storeInfoByApp, setStoreInfoByApp] = useState<Record<number, GameStoreInfo | null>>({})
  const message = useStatusStore((s) => s.message)
  const setMessage = useStatusStore((s) => s.setMessage)
  const goHome = useNavigationStore((s) => s.goHome)
  const consumePendingContinue = useNavigationStore((s) => s.consumePendingContinue)
  const cardRefs = useRef<Array<HTMLDivElement | null>>([])
  const achievementRefs = useRef<Array<HTMLDivElement | null>>([])
  // Read from inside openAchievementsList's .then() below, not the plain
  // selectedAppId closed over at call time — by the time that promise
  // resolves the user may have already picked a different game, and a
  // stale-closure comparison against the same captured value it's supposed
  // to be checked against can never actually detect that.
  const selectedAppIdRef = useRef<number | null>(null)
  const isMountedRef = useRef(true)
  const requestedStoreInfoRef = useRef<Set<number>>(new Set())

  useEffect(
    () => () => {
      isMountedRef.current = false
    },
    []
  )

  // Background enrichment for the Controller Friendly filter, which (unlike
  // the on-demand per-selection fetch below) needs to know every owned
  // game's store info up front, not just whichever one is selected. Runs
  // once per appId ever (requestedStoreInfoRef, a ref so it survives this
  // effect re-running when allGames gets a new reference, e.g. from a
  // favorite toggle) — the actual network throttling lives in the main
  // process (service.ts's getStoreInfo), so firing every request at once
  // here is fine. Deliberately no per-run "cancelled" flag: this is a
  // persistent background task, not a fetch tied to a specific input value,
  // so an in-flight request from an earlier run must still land when it
  // resolves rather than being silently dropped — isMountedRef only turns
  // false on a real unmount, not on every allGames change.
  useEffect(() => {
    for (const game of allGames) {
      if (game.launch.type !== 'steam') continue
      const appId = game.launch.appId
      if (requestedStoreInfoRef.current.has(appId)) continue
      requestedStoreInfoRef.current.add(appId)
      window.api.steam
        .getStoreInfo(appId)
        .then((info) => {
          if (isMountedRef.current) setStoreInfoByApp((prev) => ({ ...prev, [appId]: info }))
        })
        .catch(() => {
          if (isMountedRef.current) setStoreInfoByApp((prev) => ({ ...prev, [appId]: null }))
        })
    }
  }, [allGames])

  // Home screen's "Continue Playing" card deep-links here — unlike TV (which
  // just lands on the detail panel), a game launch is low-stakes enough to
  // fire immediately, matching how clicking any game card already behaves.
  useEffect(() => {
    const pending = consumePendingContinue()
    if (pending?.kind === 'game') launchOrInstall(pending.game, setMessage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (zone !== 'grid') return
    cardRefs.current[gridIndex]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [zone, gridIndex])

  useEffect(() => {
    if (zone !== 'achievements') return
    achievementRefs.current[achievementIndex]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [zone, achievementIndex])

  // Only Steam-launched games have a Steam achievements schema at all — non-
  // Steam shortcuts never do. Fetched on demand per selection rather than for
  // the whole library up front, since it's one extra Web API round-trip per
  // game and most of a library is never opened in a given session. Keyed off
  // the appId (a stable primitive), not the selectedGame object itself —
  // toggling favorite replaces that object with a new reference, which would
  // otherwise re-trigger this fetch for no reason.
  const selectedAppId = selectedGame?.launch.type === 'steam' ? selectedGame.launch.appId : null
  useEffect(() => {
    selectedAppIdRef.current = selectedAppId
  }, [selectedAppId])

  useEffect(() => {
    setAchievements(null)
    // Full details are fetched lazily (see openAchievementsList below), but
    // any list left over from a previously selected game still needs to be
    // cleared here — otherwise picking a new game while a stale list from
    // the last one is sitting in state could flash the wrong game's
    // achievements for a frame before the new fetch (if any) resolves.
    setAchievementDetails(null)
    setAchievementIndex(0)
    if (selectedAppId === null) return
    let cancelled = false
    window.api.steam
      .getAchievements(selectedAppId)
      .then((result) => {
        if (!cancelled) setAchievements(result)
      })
      .catch(() => {
        if (!cancelled) setAchievements(null)
      })
    return () => {
      cancelled = true
    }
  }, [selectedAppId])

  // Steam's public storefront API needs no key/account at all — same
  // on-demand-per-selection reasoning as achievements above.
  useEffect(() => {
    setStoreInfo(null)
    if (selectedAppId === null) return
    let cancelled = false
    window.api.steam
      .getStoreInfo(selectedAppId)
      .then((result) => {
        if (!cancelled) setStoreInfo(result)
      })
      .catch(() => {
        if (!cancelled) setStoreInfo(null)
      })
    return () => {
      cancelled = true
    }
  }, [selectedAppId])

  useEffect(() => {
    window.api.plugins
      .listInstalled()
      .then((installed) => setGamePlugins(installed.filter((p) => pluginPlacement(p.manifest) === 'games')))
      .catch(() => {})
  }, [])

  useEffect(() => {
    let cancelled = false
    window.api.steam
      .getLibrary()
      .then((result) => {
        if (cancelled) return
        setAllGames(result.games)
        if (result.needsApiKey) {
          setMessage('Add a Steam Web API key to steam.config.json to browse your full library')
        } else if (result.error) {
          setMessage(`Steam Web API error: ${result.error}`)
        } else {
          setMessage('Ready')
        }
      })
      .catch((error) => {
        if (cancelled) return
        setMessage(`Failed to load Steam library: ${error instanceof Error ? error.message : String(error)}`)
      })
    return () => {
      cancelled = true
    }
  }, [setMessage])

  // Searching looks across every game regardless of the Installed/All filter —
  // the subtitle line already shows install state, so there's no ambiguity.
  // Most-recently-played first either way, same effect as a separate
  // "Continue Playing" row without needing one.
  const trimmedQuery = searchQuery.trim().toLowerCase()
  const baseGames = trimmedQuery
    ? allGames.filter((g) => g.name.toLowerCase().includes(trimmedQuery))
    : filter === 'installed'
      ? allGames.filter((g) => g.installed)
      : filter === 'notInstalled'
        ? allGames.filter((g) => !g.installed)
        : filter === 'favorites'
          ? allGames.filter((g) => g.favorite)
          : filter === 'controllerFriendly'
            ? allGames.filter((g) => {
                if (g.launch.type !== 'steam') return false
                const support = storeInfoByApp[g.launch.appId]?.controllerSupport
                return support === 'full' || support === 'partial'
              })
            : allGames
  const games = [...baseGames].sort((a, b) => b.lastPlayed - a.lastPlayed)
  // Theme layouts show the library as shelves instead of the grid.
  const shelves: Array<{ key: string; label: string; games: GameEntry[] }> = [
    { key: 'recent', label: 'Recently played', games: [...allGames].filter((g) => g.lastPlayed > 0).sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, 30) },
    { key: 'installed', label: 'Installed', games: allGames.filter((g) => g.installed).sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, 30) },
    { key: 'most', label: 'Most played', games: [...allGames].sort((a, b) => b.playtimeForeverMinutes - a.playtimeForeverMinutes).slice(0, 30) },
    { key: 'fav', label: 'Favorites', games: allGames.filter((g) => g.favorite).slice(0, 30) },
    { key: 'all', label: 'All games', games: [...allGames].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 60) }
  ].filter((r) => r.games.length > 0)
  const shelfRows: ThemedRow[] = shelves.map((r) => ({ key: r.key, label: r.label, items: r.games.map(gameToShell) }))
  const tr = Math.min(tRow, Math.max(0, shelves.length - 1))
  const tc = Math.min(tCol, Math.max(0, (shelves[tr]?.games.length ?? 1) - 1))
  // Appended after every real game, never mixed into the sort/filter above —
  // see pluginToCardItem's own doc comment for why only these two filters.
  const visibleGamePlugins = !trimmedQuery && (filter === 'installed' || filter === 'all') ? gamePlugins : []
  const cards = [...games.map(toCardItem), ...visibleGamePlugins.map(pluginToCardItem)]

  const totalSteamGames = allGames.reduce((n, g) => n + (g.launch.type === 'steam' ? 1 : 0), 0)
  const scannedSteamGames = allGames.reduce(
    (n, g) => n + (g.launch.type === 'steam' && g.launch.appId in storeInfoByApp ? 1 : 0),
    0
  )
  const stillScanningControllerSupport = scannedSteamGames < totalSteamGames

  // Optimistic — flips the local flag immediately (grid badge + detail panel
  // both derive from allGames/selectedGame) and rolls back only if the IPC
  // call itself fails, rather than waiting on a round-trip for something this
  // low-stakes.
  function toggleFavorite(game: GameEntry | null | undefined): void {
    if (!game) return
    const nextFavorite = !game.favorite
    setAllGames((prev) => prev.map((g) => (g.id === game.id ? { ...g, favorite: nextFavorite } : g)))
    setSelectedGame((prev) => (prev && prev.id === game.id ? { ...prev, favorite: nextFavorite } : prev))
    window.api.steam.toggleFavorite(game.id).catch(() => {
      setAllGames((prev) => prev.map((g) => (g.id === game.id ? { ...g, favorite: game.favorite } : g)))
      setSelectedGame((prev) => (prev && prev.id === game.id ? { ...prev, favorite: game.favorite } : prev))
      setMessage(`Couldn't save favorite for ${game.name}`)
    })
  }

  // Fetched on demand, not alongside the summary progress bar — most
  // selections never open the full list, and this is a second Web API call
  // (schema, cached after the first time per game) plus a fresh per-player
  // one on top of what getAchievements already does for the summary.
  function openAchievementsList(): void {
    if (!selectedAppId || !achievements || achievements.total === 0) return
    const requestedAppId = selectedAppId
    setAchievementIndex(0)
    setZone('achievements')
    if (achievementDetails) return
    setAchievementDetailsLoading(true)
    window.api.steam
      .getAchievementDetails(requestedAppId)
      .then((result) => {
        if (selectedAppIdRef.current === requestedAppId) setAchievementDetails(result)
      })
      .catch(() => {
        if (selectedAppIdRef.current === requestedAppId) setAchievementDetails(null)
      })
      .finally(() => {
        if (selectedAppIdRef.current === requestedAppId) setAchievementDetailsLoading(false)
      })
  }

  function switchFilter(direction: 1 | -1): void {
    const next = Math.max(0, Math.min(FILTERS.length - 1, filterIndex + direction))
    setFilterIndex(next)
    setFilter(FILTERS[next])
    setSearchQuery('')
    setGridIndex(0)
  }

  function openKeyboard(initialValue: string): void {
    setKbValue(initialValue)
    setKbShift(false)
    setKbRow(0)
    setKbCol(0)
    setZone('keyboard')
  }

  function submitKeyboard(finalValue: string): void {
    setSearchQuery(finalValue.trim())
    setGridIndex(0)
    setZone('filters')
  }

  function cancelKeyboard(): void {
    setZone('filters')
  }

  function pressVirtualKey(key: string): void {
    const result = applyKey(key, kbValue, kbShift)
    setKbValue(result.value)
    setKbShift(result.shift)
    if (result.done) submitKeyboard(result.value)
  }

  useNavListener((action) => {
    if (zone === 'keyboard') {
      switch (action) {
        case 'up': {
          const next = clampKeyboardFocus(kbRow - 1, kbCol)
          setKbRow(next.row)
          setKbCol(next.col)
          return
        }
        case 'down': {
          const next = clampKeyboardFocus(kbRow + 1, kbCol)
          setKbRow(next.row)
          setKbCol(next.col)
          return
        }
        case 'left':
          setKbCol((c) => Math.max(0, c - 1))
          return
        case 'right':
          setKbCol((c) => clampKeyboardFocus(kbRow, c + 1).col)
          return
        case 'confirm':
          pressVirtualKey(KEY_ROWS[kbRow][kbCol])
          return
        case 'toggleSubtitles':
          pressVirtualKey('BACKSPACE')
          return
        case 'volumeUp':
          pressVirtualKey('SHIFT')
          return
        case 'nextStream':
          submitKeyboard(kbValue)
          return
        case 'back':
        case 'menu':
          cancelKeyboard()
          return
        default:
          return
      }
    }

    if (zone === 'detail') {
      switch (action) {
        case 'confirm':
          if (selectedGame) launchOrInstall(selectedGame, setMessage)
          return
        case 'toggleSubtitles':
          toggleFavorite(selectedGame)
          return
        case 'contextMenu':
          openAchievementsList()
          return
        case 'back':
        case 'menu':
          setSelectedGame(null)
          setZone('grid')
          return
        default:
          return
      }
    }

    if (zone === 'achievements') {
      switch (action) {
        case 'up':
          setAchievementIndex((i) => Math.max(0, i - 1))
          return
        case 'down':
          setAchievementIndex((i) => Math.min((achievementDetails?.length ?? 1) - 1, i + 1))
          return
        case 'back':
        case 'menu':
          setZone('detail')
          return
        default:
          return
      }
    }

    if (themed && (zone === 'filters' || zone === 'grid')) {
      const shelf = shelves[tr]
      switch (action) {
        case 'left':
          return setTCol(Math.max(0, tc - 1))
        case 'right':
          return setTCol(Math.min((shelf?.games.length ?? 1) - 1, tc + 1))
        case 'up':
          if (tr > 0) {
            setTRow(tr - 1)
            setTCol(0)
          }
          return
        case 'down':
          if (tr < shelves.length - 1) {
            setTRow(tr + 1)
            setTCol(0)
          }
          return
        case 'confirm': {
          const g = shelf?.games[tc]
          if (g) {
            setSelectedGame(g)
            setZone('detail')
          }
          return
        }
        case 'toggleSubtitles': {
          const g = shelf?.games[tc]
          if (g) toggleFavorite(g)
          return
        }
        case 'back':
        case 'menu':
          goHome()
          return
        default:
          return
      }
    }

    if (zone === 'filters') {
      switch (action) {
        case 'left':
          setFilterIndex((i) => Math.max(0, i - 1))
          return
        case 'right':
          setFilterIndex((i) => Math.min(FILTERS.length, i + 1))
          return
        case 'down':
          setZone('grid')
          setGridIndex(0)
          return
        case 'confirm':
          if (filterIndex === FILTERS.length) {
            openKeyboard(searchQuery)
          } else {
            setFilter(FILTERS[filterIndex])
            setSearchQuery('')
            setGridIndex(0)
          }
          return
        case 'prevStream':
          switchFilter(-1)
          return
        case 'nextStream':
          switchFilter(1)
          return
        case 'search':
          setFilterIndex(FILTERS.length)
          openKeyboard(searchQuery)
          return
        case 'back':
        case 'menu':
          goHome()
          return
        default:
          return
      }
    }

    // zone === 'grid'
    switch (action) {
      case 'search':
        setZone('filters')
        setFilterIndex(FILTERS.length)
        openKeyboard(searchQuery)
        return
      case 'up':
        if (gridIndex < COLUMNS) {
          setZone('filters')
        } else {
          setGridIndex((i) => Math.max(0, i - COLUMNS))
        }
        return
      case 'down':
        setGridIndex((i) => (i + COLUMNS < cards.length ? i + COLUMNS : i))
        return
      case 'left':
        setGridIndex((i) => (i % COLUMNS === 0 ? i : i - 1))
        return
      case 'right':
        setGridIndex((i) => (i % COLUMNS === COLUMNS - 1 || i === cards.length - 1 ? i : i + 1))
        return
      case 'prevStream':
        switchFilter(-1)
        return
      case 'nextStream':
        switchFilter(1)
        return
      case 'toggleSubtitles':
        if (gridIndex < games.length) toggleFavorite(games[gridIndex])
        return
      case 'confirm': {
        if (gridIndex >= games.length) {
          const plugin = visibleGamePlugins[gridIndex - games.length]
          if (plugin) setRunningPlugin({ id: plugin.manifest.id, name: plugin.manifest.name })
          return
        }
        const game = games[gridIndex]
        if (!game) return
        setSelectedGame(game)
        setZone('detail')
        return
      }
      case 'back':
      case 'menu':
        goHome()
        return
      default:
        return
    }
  }, 'games')

  const selectedCard = selectedGame ? toCardItem(selectedGame) : null
  // The big band at the top follows the focused game, or the first one.
  const heroGame = (zone === 'grid' || zone === 'detail' ? games[gridIndex] : undefined) ?? games[0] ?? null

  return (
    <SectionShell
      active="games"
      backdrop={themed && shell.startsWith('cinema') ? (shelfRows[tr]?.items[tc]?.art ?? null) : undefined}
    >
    <div className="relative flex h-full">
      {themed ? (
        <div className="min-h-0 flex-1">
          {shelves.length === 0 ? (
            <p className="text-white/60">Loading your games…</p>
          ) : shell === 'rows' ? (
            <ClassicRows
              shell={shell}
              rows={shelfRows}
              rowIndex={tr}
              colIndex={tc}
              active={zone === 'grid' || zone === 'filters'}
              onPick={(r, c) => { setTRow(r); setTCol(c) }}
              onOpen={(r, c) => { const g = shelves[r]?.games[c]; if (g) { setSelectedGame(g); setZone('detail') } }}
              onPlay={(r, c) => { const g = shelves[r]?.games[c]; if (g) launchOrInstall(g, setMessage) }}
            />
          ) : (
            <ThemedBrowse
              shell={shell}
              rows={shelfRows}
              rowIndex={tr}
              colIndex={tc}
              active={zone === 'grid' || zone === 'filters'}
              disc
              onPick={(r, c) => { setTRow(r); setTCol(c) }}
              onOpen={(r, c) => { const g = shelves[r]?.games[c]; if (g) { setSelectedGame(g); setZone('detail') } }}
              onPlay={(r, c) => { const g = shelves[r]?.games[c]; if (g) launchOrInstall(g, setMessage) }}
            />
          )}
        </div>
      ) : (
      <motion.div layout className="flex flex-1 flex-col gap-5 overflow-hidden">
        {heroGame && (
          <GameHero
            game={heroGame}
            onPlay={() => launchOrInstall(heroGame, setMessage)}
            onDetails={() => {
              setSelectedGame(heroGame)
              setZone('detail')
            }}
          />
        )}

        <div className="flex gap-3">
          {FILTERS.map((f, i) => {
            const Icon = filterIcon(f)
            return (
              <div
                key={f}
                onClick={() => {
                  setZone('filters')
                  setFilterIndex(i)
                  setFilter(f)
                  setSearchQuery('')
                  setGridIndex(0)
                }}
                className={`flex cursor-pointer items-center gap-2 rounded-full px-5 py-2 text-sm font-medium transition-colors ${
                  filter === f && !searchQuery ? 'bg-white text-black' : 'bg-white/[0.07] text-white/70 hover:text-white'
                } ${zone === 'filters' && filterIndex === i ? 'ring-2 ring-white ring-offset-2 ring-offset-black' : ''}`}
              >
                {Icon && <Icon className="h-4 w-4" />}
                {filterLabel(f)}
              </div>
            )
          })}
          <div
            onClick={() => {
              setZone('filters')
              setFilterIndex(FILTERS.length)
              openKeyboard(searchQuery)
            }}
            className={`flex cursor-pointer items-center gap-2 rounded-full px-5 py-2 text-sm font-medium transition-colors ${
              searchQuery ? 'bg-white text-black' : 'bg-white/[0.07] text-white/70 hover:text-white'
            } ${
              zone === 'filters' && filterIndex === FILTERS.length
                ? 'ring-2 ring-white ring-offset-2 ring-offset-black'
                : ''
            }`}
          >
            <Search className="h-4 w-4" />
            {searchQuery ? `"${searchQuery}"` : 'Search'}
          </div>
        </div>

        {filter === 'controllerFriendly' && stillScanningControllerSupport && (
          <p className="-mt-4 text-xs text-muted">
            Still scanning your library for controller support ({scannedSteamGames}/{totalSteamGames})...
          </p>
        )}

        {/* transform: scale() doesn't reserve extra layout space, so a focused
            card grows past its own grid cell — the gap has to be wide enough
            to absorb that growth (plus the glow) before it reaches the next
            card, and the outer padding covers the container's own edges. */}
        <div className="grid flex-1 auto-rows-min grid-cols-5 gap-[max(2.5rem,var(--tile-grow-pad))] overflow-y-auto p-[var(--tile-grow-pad)]">
          {cards.length === 0 && (
            <span className="text-muted">
              {trimmedQuery
                ? `No games matching "${searchQuery}"`
                : filter === 'favorites'
                  ? 'No favorites yet. Square on a game adds one.'
                  : filter === 'controllerFriendly'
                    ? stillScanningControllerSupport
                      ? 'Still scanning your library. Controller-friendly games will appear here as they are found.'
                      : 'No controller-friendly games found in your library.'
                    : 'No games in this view yet.'}
            </span>
          )}
          {cards.map((card, i) => (
            // Matches --tile-grow-pad, same as the grid's own gap/padding —
            // without it, scrollIntoView's "nearest" snaps this element flush
            // to the scroll container's edge, then the card scales/glows past
            // that edge with no room left. A flat number here (this used to
            // be scroll-m-10, matching the grid's own old flat gap-10) falls
            // out of sync the moment Card Size/Animation Style push actual
            // growth past whatever it was tuned for.
            <div key={card.id} ref={(el) => (cardRefs.current[i] = el)} className="scroll-m-[var(--tile-grow-pad)]">
              <FocusableCard
                item={card}
                focused={zone === 'grid' && gridIndex === i}
                onClick={() => {
                  setZone('grid')
                  setGridIndex(i)
                  if (i >= games.length) {
                    const plugin = visibleGamePlugins[i - games.length]
                    if (plugin) setRunningPlugin({ id: plugin.manifest.id, name: plugin.manifest.name })
                    return
                  }
                  setSelectedGame(games[i])
                  setZone('detail')
                }}
              />
            </div>
          ))}
        </div>

        <footer className="text-sm text-muted">{message}</footer>
      </motion.div>
      )}

      <AnimatePresence mode="popLayout">
        {selectedGame && selectedCard && (
          <motion.div
            key="detail"
            layout
            initial={{ x: 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 60, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className="relative ml-6 flex w-[420px] shrink-0 flex-col gap-6 overflow-y-auto rounded-3xl bg-[rgba(14,14,20,0.9)] p-8 ring-1 ring-white/10"
          >
            <CloseButton
              className="absolute right-6 top-6 z-10"
              onClick={() => {
                setSelectedGame(null)
                setZone('grid')
              }}
            />
            <div className="aspect-[2/1] w-full overflow-hidden rounded-xl bg-surface-hi">
              <CardArt item={selectedCard} className="h-full w-full" />
            </div>

            <div className="flex items-start justify-between gap-3">
              <h2 className="text-2xl font-bold leading-tight">{selectedGame.name}</h2>
              <button
                onClick={() => toggleFavorite(selectedGame)}
                title={selectedGame.favorite ? 'Remove favorite' : 'Add favorite (Square)'}
                className={`shrink-0 transition-opacity ${
                  selectedGame.favorite ? 'opacity-100' : 'opacity-30 hover:opacity-70'
                }`}
              >
                <Star className="h-6 w-6 text-yellow-400" fill="currentColor" />
              </button>
            </div>
            <div className="-mt-4 flex flex-col gap-1">
              <p className="text-muted">
                {selectedGame.installed
                  ? formatPlaytime(selectedGame.playtimeForeverMinutes)
                  : 'Not installed'}
              </p>
              <p className="text-sm text-muted">{formatLastPlayed(selectedGame.lastPlayed)}</p>
              {gameStatusLabel(selectedGame) &&
                (() => {
                  const StatusIcon = gameStatusIcon(selectedGame)
                  return (
                    <p className="flex items-center gap-1.5 text-sm font-medium text-accent">
                      {StatusIcon && <StatusIcon className="h-4 w-4" />}
                      {gameStatusLabel(selectedGame)}
                    </p>
                  )
                })()}
              {achievements && achievements.total > 0 && (
                <button
                  onClick={openAchievementsList}
                  title="View achievements (L3)"
                  className="mt-2 flex flex-col gap-1 text-left"
                >
                  <p className="flex items-center gap-1.5 text-sm text-muted hover:text-white">
                    <Trophy className="h-4 w-4" /> {achievements.unlocked}/{achievements.total} achievements
                    <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                  </p>
                  <div className="h-1.5 w-full rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-accent-gradient"
                      style={{ width: `${Math.round((achievements.unlocked / achievements.total) * 100)}%` }}
                    />
                  </div>
                </button>
              )}
            </div>

            {storeInfo && (
              <div className="flex flex-col gap-2 border-t border-white/5 pt-4">
                {storeInfo.genres.length > 0 && (
                  <p className="text-xs uppercase tracking-wide text-accent">{storeInfo.genres.join(' · ')}</p>
                )}
                {storeInfo.controllerSupport !== 'none' && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
                    <Gamepad2 className="h-3.5 w-3.5" />
                    {storeInfo.controllerSupport === 'full' ? 'Full' : 'Partial'} Controller Support
                  </p>
                )}
                {storeInfo.description && (
                  <p className="line-clamp-4 text-sm text-muted">{storeInfo.description}</p>
                )}
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                  {storeInfo.releaseDate && (
                    <span className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" /> {storeInfo.releaseDate}
                    </span>
                  )}
                  {storeInfo.metacriticScore != null && <span>Metacritic {storeInfo.metacriticScore}</span>}
                </div>
                {storeInfo.developers.length > 0 && (
                  <p className="text-xs text-muted">Developer: {storeInfo.developers.join(', ')}</p>
                )}
                {storeInfo.publishers.length > 0 &&
                  storeInfo.publishers.join(',') !== storeInfo.developers.join(',') && (
                    <p className="text-xs text-muted">Publisher: {storeInfo.publishers.join(', ')}</p>
                  )}
              </div>
            )}

            <button
              onClick={() => launchOrInstall(selectedGame, setMessage)}
              className="mt-auto flex items-center justify-center gap-2 rounded-xl bg-accent-gradient px-6 py-4 text-lg font-semibold text-white shadow-focus"
            >
              {selectedGame.installed ? (
                <>
                  <Play className="h-5 w-5" fill="currentColor" /> Play
                </>
              ) : (
                <>
                  <Download className="h-5 w-5" /> Install
                </>
              )}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="popLayout">
        {zone === 'achievements' && selectedGame && (
          <motion.div
            key="achievements"
            layout
            initial={{ x: 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 60, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className="relative ml-6 flex w-[460px] shrink-0 flex-col gap-4 overflow-y-auto rounded-3xl bg-[rgba(14,14,20,0.9)] p-8 ring-1 ring-white/10"
          >
            <CloseButton
              className="absolute right-6 top-6 z-10"
              onClick={() => {
                setSelectedGame(null)
                setZone('grid')
              }}
            />
            <BackButton className="self-start" onClick={() => setZone('detail')} />
            <div>
              <h2 className="text-xl font-bold leading-tight">{selectedGame.name}</h2>
              {achievements && (
                <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                  <Trophy className="h-4 w-4" /> {achievements.unlocked}/{achievements.total} unlocked
                </p>
              )}
            </div>

            {achievementDetailsLoading && !achievementDetails && (
              <p className="text-sm text-muted">Loading achievements...</p>
            )}
            {!achievementDetailsLoading && achievementDetails?.length === 0 && (
              <p className="text-sm text-muted">No achievements found for this game.</p>
            )}

            <div className="flex flex-col gap-2">
              {achievementDetails?.map((entry, i) => (
                <div
                  key={entry.apiName}
                  ref={(el) => (achievementRefs.current[i] = el)}
                  className={`flex items-center gap-3 rounded-xl p-3 scroll-m-4 ring-1 transition-colors ${
                    zone === 'achievements' && achievementIndex === i
                      ? 'bg-surface-hover ring-accent'
                      : 'ring-transparent'
                  } ${entry.achieved ? '' : 'opacity-60'}`}
                >
                  {entry.iconUrl || entry.iconGrayUrl ? (
                    <img
                      src={entry.achieved ? entry.iconUrl : entry.iconGrayUrl || entry.iconUrl}
                      alt=""
                      className="h-12 w-12 shrink-0 rounded-lg"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-surface-hi">
                      {entry.achieved ? (
                        <Trophy className="h-6 w-6 text-yellow-400" />
                      ) : (
                        <Lock className="h-5 w-5 text-muted" />
                      )}
                    </div>
                  )}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold">{entry.displayName}</span>
                    {entry.description && (
                      <span className="line-clamp-2 text-xs text-muted">{entry.description}</span>
                    )}
                    {entry.achieved && entry.unlockTimeSeconds && (
                      <span className="mt-0.5 text-xs text-accent">
                        Unlocked {formatUnlockDate(entry.unlockTimeSeconds)}
                      </span>
                    )}
                  </div>
                  {!entry.achieved && <Lock className="h-4 w-4 shrink-0 text-muted" />}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {zone === 'keyboard' && (
        <OnScreenKeyboard
          label="Search Games"
          value={kbValue}
          shift={kbShift}
          focusedRow={kbRow}
          focusedCol={kbCol}
          onChange={setKbValue}
          onSubmit={() => submitKeyboard(kbValue)}
          onCancel={cancelKeyboard}
          onKeyPress={pressVirtualKey}
        />
      )}

      {runningPlugin && (
        <PluginHost
          pluginId={runningPlugin.id}
          pluginName={runningPlugin.name}
          onClose={() => setRunningPlugin(null)}
        />
      )}
    </div>
    </SectionShell>
  )
}

/** The band across the top of Games: the focused game's wide art, name,
 * playtime and status, with Play right there. */
function GameHero({
  game,
  onPlay,
  onDetails
}: {
  game: GameEntry
  onPlay: () => void
  onDetails: () => void
}): JSX.Element {
  const [artFailed, setArtFailed] = useState(false)
  useEffect(() => setArtFailed(false), [game.id])
  const art = game.imageAppId
    ? `https://cdn.akamai.steamstatic.com/steam/apps/${game.imageAppId}/library_hero.jpg`
    : game.imageDataUrl
  const status = gameStatusLabel(game)
  return (
    <div className="relative h-[260px] shrink-0 overflow-hidden rounded-3xl bg-white/[0.04] ring-1 ring-white/10">
      {art && !artFailed && (
        <img
          key={game.id}
          src={art}
          alt=""
          onError={() => setArtFailed(true)}
          className="nx-backdrop-layer h-full w-full object-cover"
          style={{ inset: 0 }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/60 to-transparent" />
      <div key={game.id} className="nx-rise absolute inset-y-0 left-0 flex w-[640px] flex-col justify-center gap-3 px-10">
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          <span className="rounded-md bg-white/15 px-2.5 py-1">{game.launch.type === 'steam' ? 'STEAM' : 'SHORTCUT'}</span>
          {status && <span className="rounded-md bg-accent px-2.5 py-1 text-white">{status.toUpperCase()}</span>}
          {game.favorite && <span className="rounded-md bg-white/15 px-2.5 py-1">FAVORITE</span>}
        </div>
        <h2 className="line-clamp-2 text-5xl font-black leading-none tracking-tight">{game.name}</h2>
        <div className="flex gap-6 text-sm text-white/70">
          <span>{formatPlaytime(game.playtimeForeverMinutes)}</span>
          <span>{formatLastPlayed(game.lastPlayed)}</span>
        </div>
        <div className="mt-1 flex gap-3">
          <button
            onClick={onPlay}
            className="flex h-12 items-center gap-2 rounded-xl bg-white px-6 font-bold text-black transition-transform hover:-translate-y-0.5"
          >
            <Play className="h-4 w-4" fill="currentColor" />
            {game.installed || game.launch.type !== 'steam' ? 'Play' : 'Install'}
          </button>
          <button
            onClick={onDetails}
            className="h-12 rounded-xl bg-white/15 px-5 font-semibold ring-1 ring-white/10 transition-transform hover:-translate-y-0.5"
          >
            Details &amp; achievements
          </button>
        </div>
      </div>
    </div>
  )
}
