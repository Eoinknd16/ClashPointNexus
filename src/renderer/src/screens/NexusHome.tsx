import { memo, startTransition, useEffect, useMemo, useRef, useState } from 'react'
import { FolderOpen, Globe, Joystick, Monitor, Package2, Play, Settings as SettingsIcon, type LucideIcon } from 'lucide-react'
import { SystemBar, SECTIONS, type Section } from '../components/SystemBar'
import { useNavListener } from '../input/useNavListener'
import { emitNav } from '../input/navBus'
import { useNavigationStore, type ScreenId } from '../state/navigationStore'
import type { HomeFeed, HomeFeedItem } from '@shared/homeTypes'

interface Shortcut {
  id: string
  title: string
  icon: LucideIcon
  screen?: ScreenId
  action?: () => void
}

const SHORTCUTS: Shortcut[] = [
  { id: 'browse', title: 'Browse', icon: Globe, screen: 'browse' },
  { id: 'files', title: 'Files', icon: FolderOpen, screen: 'files' },
  { id: 'apps', title: 'Apps', icon: Package2, screen: 'apps' },
  { id: 'settings', title: 'Settings', icon: SettingsIcon, screen: 'settings' },
  { id: 'desktop', title: 'Desktop', icon: Monitor, action: () => void window.api.globalInput.goToDesktop() }
]
const ARCADE: Shortcut = { id: 'arcade', title: 'Arcade', icon: Joystick, screen: 'arcade' }

/** A row as Home shows it: feed rows plus the shortcuts row at the end. */
type Row =
  | { key: string; label: string; kind: 'feed'; items: HomeFeedItem[] }
  | { key: 'shortcuts'; label: string; kind: 'shortcuts'; items: Shortcut[] }

type Zone = 'bar' | 'actions' | 'rows'

const BAR_STOPS = SECTIONS.length + 2 // tabs, then search, then settings
const CARD_W = 300
const CARD_W_FOCUSED = 392
const CARD_GAP = 22

// Survives Home unmounting, so coming back paints the last feed instantly
// while a fresh one loads behind it.
let feedMemo: HomeFeed | null = null

export function NexusHome(): JSX.Element {
  const goTo = useNavigationStore((s) => s.goTo)
  const [feed, setFeed] = useState<HomeFeed | null>(feedMemo)
  const [arcade, setArcade] = useState(false)
  const [zone, setZone] = useState<Zone>('rows')
  const [barIndex, setBarIndex] = useState(0)
  const [actionIndex, setActionIndex] = useState(0)
  const [rowIndex, setRowIndex] = useState(0)
  const [colByRow, setColByRow] = useState<Record<string, number>>({})

  useEffect(() => {
    if (!feedMemo) {
      window.api.home
        .getCachedFeed()
        .then((cached) => {
          if (cached && !feedMemo) startTransition(() => setFeed(cached))
        })
        .catch(() => {})
    }
    window.api.home
      .getFeed()
      .then((fresh) => {
        feedMemo = fresh
        startTransition(() => setFeed(fresh))
      })
      .catch(() => startTransition(() => setFeed((f) => f ?? { rows: [] })))
    window.api.plugins
      .listInstalled()
      .then((installed) => setArcade(installed.some((p) => p.manifest.id === 'arcade')))
      .catch(() => {})
  }, [])

  const rows: Row[] = useMemo(() => {
    const out: Row[] = (feed?.rows ?? []).map((r) => ({ ...r, kind: 'feed' as const }))
    out.push({ key: 'shortcuts', label: 'Shortcuts', kind: 'shortcuts', items: arcade ? [...SHORTCUTS, ARCADE] : SHORTCUTS })
    return out
  }, [feed, arcade])

  const safeRow = Math.min(rowIndex, rows.length - 1)
  const row = rows[safeRow]
  const col = Math.min(colByRow[row.key] ?? 0, row.items.length - 1)
  const focused: HomeFeedItem | null = row.kind === 'feed' ? row.items[col] ?? null : null
  // The hero keeps showing the last feed title while you're on Shortcuts.
  const lastFeedFocus = useRef<HomeFeedItem | null>(null)
  if (focused) lastFeedFocus.current = focused
  const hero = focused ?? lastFeedFocus.current ?? firstItem(feed)

  function setCol(c: number): void {
    setColByRow((m) => ({ ...m, [row.key]: Math.max(0, Math.min(row.items.length - 1, c)) }))
  }

  function open(item: HomeFeedItem): void {
    if (item.kind === 'game' && item.game) goTo('games', { kind: 'game', game: item.game })
    else if (item.tab && item.item) goTo('tv', { kind: 'tv', tab: item.tab, item: item.item })
  }

  function runShortcut(s: Shortcut): void {
    if (s.action) s.action()
    else if (s.screen) goTo(s.screen)
  }

  function pickSection(s: Section): void {
    if (s.id !== 'home') goTo(s.id)
  }

  function openSearch(): void {
    goTo('tv')
    // TV owns search; it opens its keyboard on this once it's mounted.
    setTimeout(() => emitNav('search'), 350)
  }

  // LB/RB from Home: Home is the first section, so only RB goes anywhere.
  function nextSection(): void {
    goTo(SECTIONS[1].id)
  }

  useNavListener((action) => {
    if (action === 'search') return openSearch()
    if (action === 'nextStream') return nextSection()

    if (zone === 'bar') {
      switch (action) {
        case 'left':
          return setBarIndex((i) => Math.max(0, i - 1))
        case 'right':
          return setBarIndex((i) => Math.min(BAR_STOPS - 1, i + 1))
        case 'down':
          return setZone(hero ? 'actions' : 'rows')
        case 'confirm':
          if (barIndex < SECTIONS.length) return pickSection(SECTIONS[barIndex])
          if (barIndex === SECTIONS.length) return openSearch()
          return goTo('settings')
        case 'back':
          return setZone('rows')
        default:
          return
      }
    }

    if (zone === 'actions') {
      switch (action) {
        case 'left':
          return setActionIndex(0)
        case 'right':
          return setActionIndex(1)
        case 'up':
          return setZone('bar')
        case 'down':
        case 'back':
          return setZone('rows')
        case 'confirm':
          if (hero) open(hero)
          return
        default:
          return
      }
    }

    switch (action) {
      case 'left':
        return setCol(col - 1)
      case 'right':
        return setCol(col + 1)
      case 'up':
        if (safeRow > 0) return setRowIndex(safeRow - 1)
        return setZone(hero ? 'actions' : 'bar')
      case 'down':
        return setRowIndex(Math.min(rows.length - 1, safeRow + 1))
      case 'confirm':
        if (row.kind === 'feed' && focused) return open(focused)
        if (row.kind === 'shortcuts') return runShortcut(row.items[col])
        return
      case 'menu':
        return setZone('bar')
      default:
        return
    }
  }, 'home')

  const loading = feed === null

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black text-white">
      <Backdrop url={hero?.backdrop ?? null} />

      <SystemBar
        active="home"
        focusedTab={zone === 'bar' && barIndex < SECTIONS.length ? barIndex : null}
        focusedExtra={
          zone === 'bar' && barIndex === SECTIONS.length ? 'search' : zone === 'bar' && barIndex > SECTIONS.length ? 'settings' : null
        }
        onPick={pickSection}
        onSearch={openSearch}
        onSettings={() => goTo('settings')}
      />

      {hero ? (
        <Hero
          item={hero}
          actionFocus={zone === 'actions' ? actionIndex : null}
          onOpen={() => open(hero)}
        />
      ) : (
        !loading && <Welcome />
      )}

      <div className="absolute inset-x-0 bottom-[84px] z-10 pl-14">
        <div className="mb-4 flex items-baseline gap-4">
          <h2 key={row.key} className="nx-slide-in text-2xl font-extrabold">
            {row.label}
          </h2>
          <span className="text-sm text-white/45">
            {rows
              .filter((_, i) => i !== safeRow)
              .map((r) => r.label)
              .join('  ·  ')}
          </span>
        </div>
        <div className="h-[230px] overflow-visible">
          <div
            key={row.key}
            className="nx-rise nx-ease flex items-end transition-transform duration-500"
            style={{ gap: CARD_GAP, transform: `translate3d(${-Math.max(0, col - 1) * (CARD_W + CARD_GAP)}px,0,0)` }}
          >
            {row.kind === 'feed'
              ? row.items.map((item, i) => (
                  <FeedCard
                    key={item.key}
                    item={item}
                    focused={zone === 'rows' && i === col}
                    selected={i === col}
                    onHover={() => {
                      setZone('rows')
                      setCol(i)
                    }}
                    onClick={() => open(item)}
                  />
                ))
              : row.items.map((s, i) => (
                  <ShortcutCard
                    key={s.id}
                    shortcut={s}
                    focused={zone === 'rows' && i === col}
                    onHover={() => {
                      setZone('rows')
                      setCol(i)
                    }}
                    onClick={() => runShortcut(s)}
                  />
                ))}
            {loading && row.kind === 'shortcuts' && <SkeletonCards />}
          </div>
        </div>
      </div>

      <footer className="absolute inset-x-14 bottom-7 z-10 flex items-center gap-7 text-[13px] text-white/50">
        <Hint k="A">Open</Hint>
        <Hint k="Y">Search</Hint>
        <Hint k="LB RB">Sections</Hint>
        <Hint k="R3">Guide</Hint>
        <span className="flex-1" />
        <span>Mouse: point and click · Keyboard: arrows, Enter, Ctrl K</span>
      </footer>
    </div>
  )
}

function firstItem(feed: HomeFeed | null): HomeFeedItem | null {
  return feed?.rows[0]?.items[0] ?? null
}

function Hint({ k, children }: { k: string; children: string }): JSX.Element {
  return (
    <span className="flex items-center gap-2">
      <kbd className="rounded-md bg-white/10 px-2 py-0.5 text-xs font-bold text-white">{k}</kbd>
      {children}
    </span>
  )
}

/**
 * Full-screen art that cross-fades and slowly drifts. A new picture is only
 * swapped in once it has loaded and focus has rested on it for a moment, so
 * flicking along a row doesn't start a download per card.
 */
const Backdrop = memo(function Backdrop({ url }: { url: string | null }): JSX.Element {
  const [layers, setLayers] = useState<Array<{ id: number; url: string }>>([])
  const nextId = useRef(0)

  useEffect(() => {
    if (!url) return
    let cancelled = false
    const timer = setTimeout(() => {
      const img = new Image()
      img.onload = () => {
        if (cancelled) return
        const id = ++nextId.current
        setLayers((ls) => [...ls.slice(-1), { id, url }])
        setTimeout(() => setLayers((ls) => ls.filter((l) => l.id >= id)), 1000)
      }
      img.src = url
    }, 220)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [url])

  return (
    <div aria-hidden className="absolute inset-0">
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(1100px 700px at 78% 25%, rgb(var(--color-accent) / 0.35), transparent 62%), radial-gradient(800px 600px at 95% 80%, rgb(var(--color-accent-2) / 0.25), transparent 70%), #050507'
        }}
      />
      {layers.map((l) => (
        <div key={l.id} className="nx-backdrop-layer" style={{ backgroundImage: `url("${l.url}")` }} />
      ))}
      <div className="nx-sheen absolute -top-1/3 left-0 h-[170%] w-64 bg-gradient-to-r from-transparent via-white/[0.05] to-transparent" />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(5,5,7,0.96) 0%, rgba(5,5,7,0.7) 36%, rgba(5,5,7,0) 70%), linear-gradient(0deg, #050507 0%, rgba(5,5,7,0.88) 30%, rgba(5,5,7,0) 60%), linear-gradient(180deg, rgba(5,5,7,0.65) 0%, rgba(5,5,7,0) 20%)'
        }}
      />
    </div>
  )
})

function Hero({
  item,
  actionFocus,
  onOpen
}: {
  item: HomeFeedItem
  actionFocus: number | null
  onOpen: () => void
}): JSX.Element {
  const [logoFailed, setLogoFailed] = useState(false)
  useEffect(() => setLogoFailed(false), [item.key])
  const ring = 'ring-2 ring-white ring-offset-4 ring-offset-black/0'

  return (
    <section key={item.key} className="nx-rise absolute left-14 top-[136px] z-10 flex w-[640px] flex-col gap-3.5">
      <div className="flex items-center gap-2.5 text-sm font-semibold text-white/80">
        <span className="rounded-md bg-accent px-2.5 py-1 text-xs font-bold tracking-wider text-white">{item.badge}</span>
        <span className="truncate">{item.meta}</span>
      </div>
      {item.logo && !logoFailed ? (
        <img
          src={item.logo}
          alt={item.title}
          onError={() => setLogoFailed(true)}
          className="max-h-[120px] max-w-[520px] self-start object-contain object-left drop-shadow-[0_10px_30px_rgba(0,0,0,0.6)]"
        />
      ) : (
        <h1 className="line-clamp-2 text-[76px] font-black leading-[0.95] tracking-tight drop-shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
          {item.title}
        </h1>
      )}
      {item.description && <p className="line-clamp-3 max-w-[600px] text-lg leading-relaxed text-white/85">{item.description}</p>}
      {item.people && <p className="text-sm text-white/55">{item.people}</p>}
      <div className="mt-2 flex gap-3">
        <button
          onClick={onOpen}
          className={`flex h-14 items-center gap-2.5 rounded-2xl bg-white px-7 text-[17px] font-bold text-black shadow-[0_12px_40px_-8px_rgba(255,255,255,0.35)] transition-transform hover:-translate-y-0.5 ${
            actionFocus === 0 ? ring : ''
          }`}
        >
          <Play className="h-4 w-4" fill="currentColor" />
          {item.cta}
        </button>
        <button
          onClick={onOpen}
          className={`h-14 rounded-2xl bg-white/15 px-6 text-[17px] font-semibold text-white ring-1 ring-white/10 transition-transform hover:-translate-y-0.5 ${
            actionFocus === 1 ? ring : ''
          }`}
        >
          {item.kind === 'game' ? 'Game details' : 'Episodes & info'}
        </button>
      </div>
    </section>
  )
}

function FeedCard({
  item,
  focused,
  selected,
  onHover,
  onClick
}: {
  item: HomeFeedItem
  focused: boolean
  selected: boolean
  onHover: () => void
  onClick: () => void
}): JSX.Element {
  const w = selected ? CARD_W_FOCUSED : CARD_W
  return (
    <button
      onMouseEnter={onHover}
      onClick={onClick}
      aria-label={item.title}
      className="group flex shrink-0 flex-col gap-2 text-left"
      style={{ width: w, transition: 'width 0.45s cubic-bezier(0.2,0.8,0.2,1)' }}
    >
      <div
        className={`relative w-full overflow-hidden rounded-2xl bg-white/5 transition-[box-shadow,opacity] duration-500 ${
          focused ? 'nx-breathe' : selected ? '' : 'opacity-75 group-hover:opacity-100'
        }`}
        style={{
          aspectRatio: '16 / 9',
          boxShadow: focused
            ? '0 0 0 3px #fff, 0 26px 70px -10px rgb(var(--color-accent) / 0.55)'
            : '0 10px 30px -12px rgba(0,0,0,0.7)'
        }}
      >
        {item.card && <img src={item.card} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
        <span className={`absolute inset-x-3.5 bottom-3.5 line-clamp-2 font-extrabold leading-tight ${selected ? 'text-xl' : 'text-base'}`}>
          {item.title}
        </span>
        {item.progressPercent != null && item.progressPercent > 0 && (
          <span className="absolute bottom-0 left-0 h-1 bg-accent" style={{ width: `${item.progressPercent}%` }} />
        )}
      </div>
      <span className="truncate text-[13px] text-white/60">{item.subtitle}</span>
    </button>
  )
}

function ShortcutCard({
  shortcut,
  focused,
  onHover,
  onClick
}: {
  shortcut: Shortcut
  focused: boolean
  onHover: () => void
  onClick: () => void
}): JSX.Element {
  const Icon = shortcut.icon
  return (
    <button
      onMouseEnter={onHover}
      onClick={onClick}
      className={`flex h-[150px] w-[200px] shrink-0 flex-col items-start justify-between rounded-2xl bg-white/[0.07] p-5 text-left ring-1 ring-white/10 transition-all duration-300 hover:bg-white/[0.12] ${
        focused ? 'nx-breathe bg-white/[0.14]' : ''
      }`}
      style={{ boxShadow: focused ? '0 0 0 3px #fff, 0 20px 50px -12px rgb(var(--color-accent) / 0.5)' : undefined }}
    >
      <Icon className="h-8 w-8" />
      <span className="text-lg font-bold">{shortcut.title}</span>
    </button>
  )
}

function SkeletonCards(): JSX.Element {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-[169px] w-[300px] shrink-0 animate-pulse rounded-2xl bg-white/[0.06]" />
      ))}
    </>
  )
}

function Welcome(): JSX.Element {
  return (
    <section className="nx-rise absolute left-14 top-[150px] z-10 flex w-[640px] flex-col gap-4">
      <h1 className="text-[64px] font-black leading-none">Welcome to Nexus</h1>
      <p className="text-lg text-white/75">
        Things you watch and play show up here. Start in Movies &amp; TV or Games, or press Y to search.
      </p>
    </section>
  )
}
