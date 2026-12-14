import { SectionShell } from '../components/SectionShell'
import { useEffect, useRef, useState } from 'react'
import type { WebviewTag } from 'electron'
import { ChevronLeft, ChevronRight, FolderOpen, Palette, Puzzle, RefreshCw, RotateCw, ShoppingCart, Tv } from 'lucide-react'
import { BackButton } from '../components/NavButtons'
import { useNavListener } from '../input/useNavListener'
import { PluginStorePanel } from '../plugins/PluginStorePanel'
import { useNavigationStore } from '../state/navigationStore'
import { useStatusStore } from '../state/statusStore'
import { useThemeStore } from '../state/themeStore'
import { openThemesFolder, rescanThemesFolder } from '../themes/themeFolderActions'
import { BUILT_IN_THEMES, DEFAULT_THEME_ID } from '../themes/builtInThemes'
import { COMMUNITY_THEMES_REPO, type CommunityThemeSummary } from '@shared/themeTypes'

const STORE_URL = 'https://store.steampowered.com'
const SCROLL_STEP = 160
const CURSOR_SPEED = 16
const CURSOR_DEADZONE = 0.15
const CURSOR_RADIUS = 12

function cursorTransform(x: number, y: number): string {
  return `translate(${x - CURSOR_RADIUS}px, ${y - CURSOR_RADIUS}px)`
}

// Display only, not an activation surface — see StoreScreen's own doc
// comment on "My Themes" for why. Active is still worth showing (real
// information about what's already selected), but there's no "Tap to
// Apply" implication for anything else here anymore.
/** The built-in PC theme for an official theme folder, if there is one. */
function builtInId(folder: string): string | null {
  const id = folder === 'Nexus' ? DEFAULT_THEME_ID : folder.toLowerCase()
  return BUILT_IN_THEMES.some((t) => t.id === id) ? id : null
}

/** One line for each official theme on the Market cards. */
const THEME_BLURBS: Record<string, string> = {
  Nexus: 'The default: full-screen art and one row at a time.',
  Classic: 'Every row on screen at once, like Stremio.',
  'Crimson-Cinema': 'Black and red, wide artwork, one row under the art.',
  'Crimson-Spotlight': 'Huge backdrop with the row centred under it.',
  'Crimson-Channels': 'Crimson with the row names down the side.',
  'Crimson-Cinema-Lite': 'Crimson Cinema with no background art. Faster.',
  'Crimson-Spotlight-Lite': 'Crimson Spotlight with no background art. Faster.',
  'Crimson-Channels-Lite': 'Crimson Channels with no background art. Faster.',
  Premiere: 'Black and champagne gold, a widescreen picture, a serif title.',
  Obsidian: 'A dark glass panel over full art; soft and quiet.',
  Velvet: 'Burgundy and rose gold, tall posters, an evening out.',
  Scope: 'IMAX-style: an ultra-wide frame and a technical readout.',
  Marquee: 'An art-deco picture house with a lit marquee.',
  'Screening-Room': 'Your own cinema: the screen glows over the seats.',
  Collection: 'Numbered spines on a shelf, Criterion-style.',
  Gallery: 'Titles hung as framed art under picture lights.',
  'Record-Crate': 'Flick through sleeves; the one you are on slides out.',
  'Late-Night-Guide': 'Every row is a channel on a TV guide.',
  'Holo-Deck': 'A glowing 3D cover-flow, one row at a time.',
  'The-Weekly': 'A magazine: cover story, top five, next issue.',
  Constellation: 'Each row is a constellation; stars bloom into cards.'
}

type View = 'hub' | 'steamStore'
type Chip = 'all' | 'themes' | 'addons' | 'games'
const CHIPS: Array<{ id: Chip; label: string }> = [
  { id: 'all', label: 'Everything' },
  { id: 'themes', label: 'Themes' },
  { id: 'addons', label: 'Addons & modules' },
  { id: 'games', label: 'Games' }
]
const GRID_COLS = 4

/** One card on the Market grid. */
interface MarketItem {
  key: string
  kind: 'theme' | 'mytheme' | 'plugins' | 'steam' | 'live' | 'action'
  chip: Exclude<Chip, 'all'>
  name: string
  by: string
  desc: string
  runsOn: string
  status: string
  image?: string
  icon: typeof Palette
  act: () => void
}

/**
 * The mockup's "Store" nav item, rebuilt as its own real page instead of
 * dropping straight into the Steam storefront — a single hub (like Home)
 * with a Steam Store card, a shelf of the custom themes already on this
 * machine, and one for discovering/installing more from the community.
 * "My Themes" deliberately excludes the built-in themes that ship with
 * Nexus — they're not something you "have" from here, they're always
 * there, and activating/customizing/removing a theme is Settings >
 * Appearance's job now (see its own per-theme accordion), not this
 * screen's — so this shelf is purely a "here's what you've added" display,
 * not a second, competing way to apply one. The Steam webview itself is
 * unchanged from before — same virtual-cursor-over-a-webview technique —
 * just moved a level deeper, reached by picking the Steam Store card
 * instead of being the only thing this screen ever shows.
 */
export function StoreScreen(): JSX.Element {
  const goHome = useNavigationStore((s) => s.goHome)
  const message = useStatusStore((s) => s.message)
  const setMessage = useStatusStore((s) => s.setMessage)
  const customThemes = useThemeStore((s) => s.customThemes)
  const themeId = useThemeStore((s) => s.themeId)
  const setTheme = useThemeStore((s) => s.setTheme)
  const refreshCustomThemes = useThemeStore((s) => s.refreshCustomThemes)

  const [view, setView] = useState<View>('hub')
  const [showPluginStore, setShowPluginStore] = useState(false)
  const goTo = useNavigationStore((s) => s.goTo)
  // Focus: 'hero' (its two buttons), 'chips', or the grid.
  const [zone, setZone] = useState<'hero' | 'chips' | 'grid'>('hero')
  const [heroIndex, setHeroIndex] = useState(0)
  const [chip, setChip] = useState<Chip>('all')
  const [gridIndex, setGridIndex] = useState(0)
  const [communityThemes, setCommunityThemes] = useState<CommunityThemeSummary[]>([])
  const gridRefs = useRef<Array<HTMLDivElement | null>>([])

  const webviewRef = useRef<WebviewTag | null>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const cursorRef = useRef<HTMLDivElement | null>(null)
  const cursorPosRef = useRef({ x: 400, y: 300 })

  useEffect(() => {
    void refreshCustomThemes()
    window.api.settings.listCommunityThemes().then(setCommunityThemes).catch(() => setCommunityThemes([]))
  }, [])

  const installed = new Set(customThemes.map((t) => t.name))
  const allItems: MarketItem[] = [
    {
      key: 'live', kind: 'live', chip: 'addons', name: 'Live TV', by: 'ClashPoint', runsOn: 'PC · Android · Samsung · Fire TV',
      desc: 'Your own M3U playlists as a TV box, with a guide.', status: 'Installed', icon: Tv, act: () => goTo('live')
    },
    {
      key: 'plugins', kind: 'plugins', chip: 'addons', name: 'Plugins', by: 'Community · reviewed by ClashPoint', runsOn: 'PC',
      desc: 'Extra panels and tools for Nexus on PC.', status: 'Browse', icon: Puzzle, act: () => setShowPluginStore(true)
    },
    {
      key: 'steam', kind: 'steam', chip: 'games', name: 'Steam Store', by: 'Valve', runsOn: 'PC',
      desc: 'Browse and buy games with the controller.', status: 'Open', icon: ShoppingCart, act: () => setView('steamStore')
    },
    ...communityThemes.map(
      (t): MarketItem => ({
        key: `c:${t.folder}`, kind: 'theme', chip: 'themes', name: t.name, by: 'ClashPoint themes', runsOn: 'Every Nexus',
        desc: THEME_BLURBS[t.folder] ?? 'A full theme for every Nexus.',
        status: builtInId(t.folder)
          ? builtInId(t.folder) === themeId ? 'In use' : 'Use'
          : installed.has(t.name) ? (customThemes.find((c) => c.name === t.name)?.id === themeId ? 'In use' : 'Use') : 'Get',
        image: t.previewUrl ?? undefined, icon: Palette,
        act: () => {
          // The official themes are built into Nexus on PC (with their layouts): just switch to it.
          const own = builtInId(t.folder)
          if (own) {
            setTheme(own)
            setMessage(`Using ${t.name}`)
            return
          }
          const mine = customThemes.find((c) => c.name === t.name)
          if (mine) {
            setTheme(mine.id)
            setMessage(`Using ${mine.name}`)
          } else void doInstallCommunityTheme(t)
        }
      })
    ),
    ...customThemes
      .filter((t) => !communityThemes.some((c) => c.name === t.name))
      .map(
        (t): MarketItem => ({
          key: `m:${t.id}`, kind: 'mytheme', chip: 'themes', name: t.name, by: 'Yours', runsOn: 'This PC', desc: 'A theme pack from your Themes folder.',
          status: t.id === themeId ? 'In use' : 'Use', image: t.heroImage, icon: Palette, act: () => setTheme(t.id)
        })
      ),
    {
      key: 'folder', kind: 'action', chip: 'themes', name: 'Your Themes folder', by: 'This PC', runsOn: 'This PC',
      desc: 'Drop a theme folder in and press Rescan.', status: 'Open', icon: FolderOpen, act: () => openThemesFolder()
    },
    {
      key: 'rescan', kind: 'action', chip: 'themes', name: 'Rescan themes', by: 'This PC', runsOn: 'This PC',
      desc: 'Pick up theme packs you added by hand.', status: 'Rescan', icon: RefreshCw,
      act: () => void rescanThemesFolder(refreshCustomThemes, setMessage)
    }
  ]
  const items = allItems.filter((i) => chip === 'all' || i.chip === chip)
  const gi = Math.min(gridIndex, Math.max(0, items.length - 1))

  useEffect(() => {
    if (view !== 'hub' || zone !== 'grid') return
    gridRefs.current[gi]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [view, zone, gi])

  useEffect(() => {
    if (view !== 'steamStore') return
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) return
    cursorPosRef.current = { x: rect.width / 2, y: rect.height / 2 }
    if (cursorRef.current) {
      cursorRef.current.style.transform = cursorTransform(rect.width / 2, rect.height / 2)
    }
  }, [view])

  // Same reasoning as BrowseScreen: never call webview.focus() — the Gamepad
  // API only delivers to whichever document has focus, and this app's own
  // controller nav (including the Back action that gets you out of here)
  // lives in the host document, not the guest page.
  useEffect(() => {
    if (view !== 'steamStore') return
    let rafId: number
    let baselineX: number | null = null
    let baselineY: number | null = null

    const tick = (): void => {
      const pad = navigator.getGamepads().find((p) => p !== null)
      if (pad) {
        const rawX = pad.axes[2] ?? 0
        const rawY = pad.axes[3] ?? 0
        if (baselineX === null || baselineY === null) {
          baselineX = rawX
          baselineY = rawY
        }
        const stickX = rawX - baselineX
        const stickY = rawY - baselineY
        const magnitude = Math.max(Math.abs(stickX), Math.abs(stickY))
        if (magnitude > CURSOR_DEADZONE) {
          const rect = viewportRef.current?.getBoundingClientRect()
          const maxX = rect?.width ?? 1280
          const maxY = rect?.height ?? 720
          const next = {
            x: Math.max(0, Math.min(maxX, cursorPosRef.current.x + stickX * CURSOR_SPEED)),
            y: Math.max(0, Math.min(maxY, cursorPosRef.current.y + stickY * CURSOR_SPEED))
          }
          cursorPosRef.current = next
          if (cursorRef.current) cursorRef.current.style.transform = cursorTransform(next.x, next.y)
          void webviewRef.current?.sendInputEvent({ type: 'mouseMove', x: next.x, y: next.y })
        }
      }
      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [view])

  function click(): void {
    const { x, y } = cursorPosRef.current
    const wv = webviewRef.current
    if (!wv) return
    void wv.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
    void wv.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
  }

  function scroll(dx: number, dy: number): void {
    void webviewRef.current?.executeJavaScript(`window.scrollBy(${dx}, ${dy})`)
  }

  async function doInstallCommunityTheme(summary: CommunityThemeSummary): Promise<void> {
    setMessage(`Installing ${summary.name}...`)
    try {
      const result = await window.api.settings.installCommunityTheme(summary.folder)
      if (result.success && result.theme) {
        await refreshCustomThemes()
        setTheme(result.theme.id)
        setMessage(`Installed and applied ${result.theme.name}`)
      } else {
        setMessage(`Couldn't install ${summary.name}: ${result.error}`)
      }
    } catch (error) {
      setMessage(`Couldn't install ${summary.name}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  useNavListener((action) => {
    if (view === 'steamStore') {
      switch (action) {
        case 'up':
          scroll(0, -SCROLL_STEP)
          return
        case 'down':
          scroll(0, SCROLL_STEP)
          return
        case 'left':
          scroll(-SCROLL_STEP, 0)
          return
        case 'right':
          scroll(SCROLL_STEP, 0)
          return
        case 'confirm':
          click()
          return
        case 'prevStream':
          webviewRef.current?.goBack()
          return
        case 'nextStream':
          webviewRef.current?.goForward()
          return
        case 'toggleSubtitles':
          void webviewRef.current?.loadURL(STORE_URL)
          return
        case 'back':
        case 'menu':
          setView('hub')
          return
        default:
          return
      }
    }

    // view === 'hub'
    if (action === 'back' || action === 'menu') return goHome()
    if (zone === 'hero') {
      if (action === 'left') setHeroIndex(0)
      else if (action === 'right') setHeroIndex(1)
      else if (action === 'down') setZone('chips')
      else if (action === 'confirm') {
        if (heroIndex === 0) goTo('live')
        else setChip('addons')
      }
      return
    }
    if (zone === 'chips') {
      const ci = CHIPS.findIndex((c) => c.id === chip)
      if (action === 'left') setChip(CHIPS[Math.max(0, ci - 1)].id)
      else if (action === 'right') setChip(CHIPS[Math.min(CHIPS.length - 1, ci + 1)].id)
      else if (action === 'up') setZone('hero')
      else if (action === 'down' || action === 'confirm') {
        setGridIndex(0)
        setZone('grid')
      }
      if (action === 'left' || action === 'right') setGridIndex(0)
      return
    }
    switch (action) {
      case 'left':
        if (gi % GRID_COLS > 0) setGridIndex(gi - 1)
        return
      case 'right':
        if (gi % GRID_COLS < GRID_COLS - 1 && gi < items.length - 1) setGridIndex(gi + 1)
        return
      case 'up':
        if (gi < GRID_COLS) setZone('chips')
        else setGridIndex(gi - GRID_COLS)
        return
      case 'down':
        if (gi + GRID_COLS < items.length) setGridIndex(gi + GRID_COLS)
        else if (Math.floor(gi / GRID_COLS) < Math.floor((items.length - 1) / GRID_COLS)) setGridIndex(items.length - 1)
        return
      case 'confirm':
        items[gi]?.act()
        return
      default:
        return
    }
  }, 'store')

  if (view === 'steamStore') {
    return (
      <div className="flex h-screen flex-col bg-bg">
        <header className="flex items-center gap-4 border-b border-white/5 px-10 py-5">
          <BackButton label="Store" onClick={() => setView('hub')} />
          <div className="h-6 w-px shrink-0 bg-white/10" />
          <button
            type="button"
            onClick={() => webviewRef.current?.goBack()}
            aria-label="Back"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-surface-hi text-white transition-colors hover:bg-surface-hover"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => webviewRef.current?.goForward()}
            aria-label="Forward"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-surface-hi text-white transition-colors hover:bg-surface-hover"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void webviewRef.current?.loadURL(STORE_URL)}
            aria-label="Reload"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-surface-hi text-white transition-colors hover:bg-surface-hover"
          >
            <RotateCw className="h-4 w-4" />
          </button>
          <h1 className="flex-1 text-2xl font-bold tracking-tight">Steam Store</h1>
          <span className="text-xs text-muted">Back/Forward: L1/R1 · Square: Home · Confirm: Click</span>
        </header>
        <div ref={viewportRef} className="relative flex-1">
          {/* eslint-disable-next-line react/no-unknown-property */}
          <webview ref={webviewRef} src={STORE_URL} allowpopups className="h-full w-full" />
          <div
            ref={cursorRef}
            className="pointer-events-none absolute left-0 top-0 z-20 h-6 w-6 rounded-full border-2 border-white bg-accent/40 shadow-focus"
            style={{ transform: cursorTransform(cursorPosRef.current.x, cursorPosRef.current.y) }}
          />
        </div>
      </div>
    )
  }

  return (
    <SectionShell active="store">
      <div className="flex h-full flex-col gap-6 overflow-y-auto p-1">
        <div className="flex shrink-0 gap-6">
          {/* Featured module */}
          <div className="nx-rise relative flex flex-1 overflow-hidden rounded-[28px] bg-[radial-gradient(ellipse_at_75%_40%,rgba(60,80,255,0.55),rgba(20,20,60,0.6)_45%,rgba(12,12,18,0.9)_75%)] p-9 ring-1 ring-white/10">
            <div className="relative z-10 flex max-w-[620px] flex-col gap-4">
              <div className="flex gap-2">
                <span className="rounded-md bg-white px-2.5 py-1 text-xs font-extrabold tracking-wider text-black">OFFICIAL MODULE</span>
                <span className="rounded-md bg-white/10 px-2.5 py-1 text-xs font-bold tracking-wider text-white/80">PC · ANDROID · SAMSUNG · FIRE TV</span>
              </div>
              <h2 className="text-6xl font-black leading-none">Live TV</h2>
              <p className="text-lg text-white/75">
                Your own M3U playlists as a proper TV box: channel flicking, a full guide, and picking exactly which channels come in.
              </p>
              <div className="mt-1 flex gap-3">
                <button
                  onClick={() => goTo('live')}
                  className={`h-12 rounded-xl bg-white px-6 font-bold text-black ${zone === 'hero' && heroIndex === 0 ? 'ring-2 ring-white ring-offset-2 ring-offset-black' : ''}`}
                >
                  Open Live TV
                </button>
                <button
                  onClick={() => { setChip('addons'); setZone('grid'); setGridIndex(0) }}
                  className={`h-12 rounded-xl bg-white/[0.08] px-6 font-semibold ring-1 ring-white/15 ${zone === 'hero' && heroIndex === 1 ? 'ring-2 ring-white ring-offset-2 ring-offset-black' : ''}`}
                >
                  All addons
                </button>
              </div>
            </div>
            <div className="pointer-events-none absolute right-14 top-1/2 grid -translate-y-1/2 grid-cols-3 gap-3 opacity-90">
              {Array.from({ length: 9 }, (_, k) => (
                <div key={k} className={`h-14 w-28 rounded-lg ${k === 4 ? 'bg-accent' : 'bg-white/15'}`} />
              ))}
            </div>
          </div>
          {/* For addon makers */}
          <div className="nx-rise flex w-[400px] shrink-0 flex-col gap-3 rounded-[28px] bg-white/[0.05] p-7 ring-1 ring-white/10">
            <h3 className="text-2xl font-extrabold">Make an addon</h3>
            <p className="text-sm text-white/65">
              One manifest runs on every Nexus. ClashPoint reviews each addon and theme before it’s listed here.
            </p>
            <pre className="rounded-xl bg-black/50 p-4 font-mono text-xs text-white/80">{`"runs": ["pc","android","tv"],\n"needs": ["network"]`}</pre>
            <p className="text-sm text-white/50">
              Themes: github.com/{COMMUNITY_THEMES_REPO.owner}/{COMMUNITY_THEMES_REPO.name}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 gap-2">
          {CHIPS.map((c) => (
            <button
              key={c.id}
              onClick={() => { setChip(c.id); setGridIndex(0) }}
              className={`rounded-full px-5 py-2 text-sm font-bold transition-colors ${
                chip === c.id ? 'bg-white text-black' : 'bg-white/[0.07] text-white/70 hover:text-white'
              } ${zone === 'chips' && chip === c.id ? 'ring-2 ring-white ring-offset-2 ring-offset-black' : ''}`}
            >
              {c.label}
            </button>
          ))}
          <span className="ml-3 self-center text-sm text-white/40">{items.length} items</span>
        </div>

        <div className="grid shrink-0 grid-cols-4 gap-5 pb-6">
          {items.map((it, k) => {
            const on = zone === 'grid' && k === gi
            return (
              <div
                key={it.key}
                ref={(el) => (gridRefs.current[k] = el)}
                onMouseEnter={() => { setZone('grid'); setGridIndex(k) }}
                onClick={() => it.act()}
                className={`flex cursor-pointer flex-col overflow-hidden rounded-2xl bg-white/[0.05] ring-1 ring-white/10 transition-transform duration-200 ${
                  on ? 'scale-[1.03] bg-white/[0.09] shadow-[0_0_0_3px_#fff,0_18px_40px_rgba(0,0,0,0.5)]' : ''
                }`}
              >
                <div className="relative aspect-[16/8] bg-gradient-to-br from-accent/40 to-accent-2/30">
                  {it.image ? (
                    <img src={it.image} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <it.icon className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 text-white/80" />
                  )}
                  <span
                    className={`absolute right-3 top-3 rounded-full px-3 py-1 text-xs font-bold ${
                      it.status === 'In use' || it.status === 'Installed' ? 'bg-black/70 text-white' : 'bg-white text-black'
                    }`}
                  >
                    {it.status}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-1 p-4">
                  <span className="truncate text-lg font-bold">{it.name}</span>
                  <span className="truncate text-xs text-white/45">{it.by}</span>
                  <span className="line-clamp-2 text-sm text-white/70">{it.desc}</span>
                  <span className="mt-auto pt-2 text-[11px] font-bold tracking-wider text-white/40">{it.runsOn.toUpperCase()}</span>
                </div>
              </div>
            )
          })}
        </div>

        <footer className="text-sm text-muted">{message}</footer>
        {showPluginStore && <PluginStorePanel onClose={() => setShowPluginStore(false)} />}
      </div>
    </SectionShell>
  )
}
