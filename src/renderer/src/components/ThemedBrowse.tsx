import { useMemo } from 'react'
import { Play } from 'lucide-react'
import type { CatalogItem } from '@shared/stremioTypes'

/** Anything a theme layout can show: a show, a game, an app. */
export interface ShellItem {
  id: string
  name: string
  /** Tall art (posters, box art). */
  poster: string | null
  /** Wide art for backgrounds and wide cards. */
  art?: string | null
  logo?: string | null
  meta?: string
  description?: string | null
  /** Small label over the title on Home ("CONTINUE · S2 E7"). */
  kicker?: string
  progress?: number | null
}

export function fromCatalog(m: CatalogItem): ShellItem {
  const tt = /^tt\d+/.test(m.id)
  return {
    id: m.id,
    name: m.name,
    poster: m.poster,
    art: tt ? `https://images.metahub.space/background/medium/${m.id}/img` : m.poster,
    logo: tt ? `https://images.metahub.space/logo/medium/${m.id}/img` : null,
    meta: [m.year, m.genres.slice(0, 2).join(' · ')].filter(Boolean).join('  ·  '),
    description: m.description
  }
}

/**
 * The theme layouts for Movies & TV on PC, the same ones the phone and TVs have. The screen keeps
 * doing the navigation (left/right = titles, up/down = rows, OK = open); this only draws it.
 */
export interface ThemedRow {
  key: string
  label: string
  items: ShellItem[]
}

interface Props {
  shell: string
  rows: ThemedRow[]
  rowIndex: number
  colIndex: number
  /** Whether the rows have focus (vs the tabs above). */
  active: boolean
  onPick: (row: number, col: number) => void
  onOpen: (row: number, col: number) => void
  onPlay: (row: number, col: number) => void
  /** Games: the crate shows a disc instead of a record. */
  disc?: boolean
  /** Label for the play button. */
  playLabel?: string
}

/** Wide artwork for an item, falling back to its poster. */
export function artOf(m: ShellItem | undefined): string | undefined {
  return (m?.art ?? m?.poster) || undefined
}
function meta(m: ShellItem): string {
  return m.meta ?? ''
}

/** Shells that replace the row list (rows itself is the ordinary list). */
export const THEMED_SHELLS = new Set(['cinema', 'cinema-center', 'cinema-list', 'crate', 'guide', 'coverflow', 'magazine', 'constellation'])

export function ThemedBrowse(p: Props): JSX.Element | null {
  const row = p.rows[p.rowIndex]
  if (!row || !row.items.length) return <p className="text-white/60">Loading…</p>
  const i = Math.min(p.colIndex, row.items.length - 1)
  const m = row.items[i]
  const shell = p.shell
  if (shell.startsWith('cinema')) return <Cinema {...p} i={i} m={m} centered={shell === 'cinema-center'} list={shell === 'cinema-list'} />
  if (shell === 'crate') return <Crate {...p} i={i} m={m} />
  if (shell === 'guide') return <Guide {...p} i={i} m={m} />
  if (shell === 'coverflow') return <Coverflow {...p} i={i} m={m} />
  if (shell === 'magazine') return <Magazine {...p} i={i} m={m} />
  return <Constellation {...p} i={i} m={m} />
}

type Inner = Props & { i: number; m: ShellItem }

function Buttons({ p, i, cls = 'rounded-xl', fill = 'bg-white text-black', mono = false }: { p: Props; i: number; cls?: string; fill?: string; mono?: boolean }): JSX.Element {
  return (
    <div className={`flex gap-3 ${mono ? 'font-mono' : ''}`}>
      <button onClick={() => p.onPlay(p.rowIndex, i)} className={`flex h-12 items-center gap-2 px-6 font-bold ${cls} ${fill}`}>
        <Play className="h-4 w-4" fill="currentColor" /> {mono ? (p.playLabel ?? 'Play').toUpperCase() : (p.playLabel ?? 'Play')}
      </button>
      <button onClick={() => p.onOpen(p.rowIndex, i)} className={`h-12 px-6 font-semibold ring-1 ring-white/20 ${cls} bg-white/10`}>
        {mono ? 'MORE' : 'More info'}
      </button>
    </div>
  )
}

function Ring(on: boolean, active: boolean): string {
  return on && active ? 'ring-[3px] ring-white shadow-[0_0_30px_rgb(var(--color-accent)/0.45)]' : ''
}

// ---- Cinema: the title's art fills the screen (via the section backdrop); its details sit above the only row. ----
function Cinema(p: Inner & { centered: boolean; list: boolean }): JSX.Element {
  const { m, i, row } = { ...p, row: p.rows[p.rowIndex] }
  const wide = !p.centered
  const cw = wide ? 300 : 170
  const x = p.centered ? `calc(50% - ${cw / 2}px - ${i * (cw + 20)}px)` : `${-i * (cw + 20)}px`
  return (
    <div className="relative flex h-full flex-col justify-end">
      {p.list && (
        <div className="absolute right-0 top-0 h-[192px] w-[360px] overflow-hidden text-right">
          <div className="transition-transform duration-300" style={{ transform: `translateY(${64 - p.rowIndex * 64}px)` }}>
            {p.rows.map((r, k) => (
              <div key={r.key} className={`h-16 truncate leading-[64px] ${k === p.rowIndex ? 'text-2xl font-bold text-white' : Math.abs(k - p.rowIndex) === 1 ? 'text-lg text-white/50' : 'text-lg text-transparent'}`}>
                {r.label}
              </div>
            ))}
          </div>
        </div>
      )}
      <div key={m.id} className={`nx-rise mb-6 flex max-w-[760px] flex-col gap-3 ${p.centered ? 'mx-auto items-center text-center' : ''}`}>
        <Logo m={m} />
        <span className="text-base text-white/80">{meta(m)}</span>
        {m.description && <p className="line-clamp-3 text-lg text-white/80">{m.description}</p>}
        <Buttons p={p} i={i} />
      </div>
      <div className={`mb-3 flex items-baseline gap-4 ${p.centered ? 'justify-center' : ''}`}>
        <span className="text-xl font-bold">{row.label}</span>
        {p.rows[p.rowIndex - 1] && <span className="text-sm text-white/45">▲ {p.rows[p.rowIndex - 1].label}</span>}
        {p.rows[p.rowIndex + 1] && <span className="text-sm text-white/45">▼ {p.rows[p.rowIndex + 1].label}</span>}
      </div>
      <div className="relative overflow-visible" style={{ height: (wide ? cw * 0.5625 : cw * 1.5) + 24 }}>
        <div className="absolute left-0 top-0 flex gap-5 transition-transform duration-300 ease-out" style={{ transform: `translateX(${x})` }}>
          {row.items.slice(0, 30).map((it, k) => (
            <button
              key={it.id}
              onMouseEnter={() => p.onPick(p.rowIndex, k)}
              onClick={() => (k === i ? p.onOpen(p.rowIndex, k) : p.onPick(p.rowIndex, k))}
              className={`shrink-0 overflow-hidden rounded-lg bg-surface transition-transform duration-200 ${k === i ? 'scale-105' : 'opacity-80'} ${Ring(k === i, p.active)}`}
              style={{ width: cw, height: wide ? cw * 0.5625 : cw * 1.5 }}
            >
              <img src={(wide ? artOf(it) : (it.poster ?? artOf(it))) ?? undefined} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function Logo({ m, className = '' }: { m: ShellItem; className?: string }): JSX.Element {
  const logo = m.logo
  return logo ? (
    <img
      src={logo}
      alt={m.name}
      className={`max-h-28 max-w-[520px] object-contain object-left ${className}`}
      onError={(e) => {
        const el = e.currentTarget
        el.replaceWith(Object.assign(document.createElement('h1'), { textContent: m.name, className: 'text-6xl font-black leading-none' }))
      }}
    />
  ) : (
    <h1 className="text-6xl font-black leading-none">{m.name}</h1>
  )
}

// ---- Record Crate ----
function Crate(p: Inner): JSX.Element {
  const { m, i } = p
  const row = p.rows[p.rowIndex]
  return (
    <div className="relative flex h-full flex-col">
      <div className="flex gap-2 overflow-hidden">
        {p.rows.slice(Math.max(0, p.rowIndex - 2)).map((r, kk) => {
          const k = Math.max(0, p.rowIndex - 2) + kk
          return (
            <span key={r.key} className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-bold ${k === p.rowIndex ? 'bg-accent text-black' : 'text-white/50'}`}>
              {r.label}
            </span>
          )
        })}
      </div>
      <div className="mt-8 flex items-center gap-16">
        <div className="relative h-[320px] w-[440px] shrink-0">
          {p.disc ? (
            <div className="absolute right-0 top-[10px] h-[300px] w-[300px] rounded-full bg-[conic-gradient(from_30deg,#c9d6e3,#8fa3b8,#e8eef4,#9fb0c2,#c9d6e3)] shadow-2xl">
              <div className="absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-[10px] border-[#ddd] bg-bg" />
            </div>
          ) : (
            <div className="absolute right-0 top-[10px] h-[300px] w-[300px] rounded-full bg-[repeating-radial-gradient(circle,#161616_0_3px,#0d0d0d_3px_6px)] shadow-2xl">
              <div className="absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent-2" />
            </div>
          )}
          <div key={m.id} className="nx-rise absolute left-0 top-0 h-[320px] w-[320px] overflow-hidden rounded-md ring-2 ring-accent">
            <img src={(m.poster ?? artOf(m)) ?? undefined} alt="" className="h-full w-full object-cover" />
          </div>
        </div>
        <div key={`n${m.id}`} className="nx-rise flex max-w-[620px] flex-col gap-3">
          <span className="text-sm font-extrabold tracking-[0.2em] text-accent">{m.kicker ?? `${p.disc ? 'IN THE TRAY' : 'LINER NOTES'} · ${row.label.toUpperCase()}`}</span>
          <h1 className="text-6xl font-black leading-none">{m.name}</h1>
          <span className="text-white/60">{meta(m)}</span>
          {m.description && <p className="line-clamp-3 text-lg text-white/75">{m.description}</p>}
          <Buttons p={p} i={i} fill="bg-accent text-black" />
        </div>
      </div>
      <div className="mt-auto flex gap-3 overflow-hidden pb-2" style={{ perspective: '1200px' }}>
        <div className="flex gap-3 transition-transform duration-300" style={{ transform: `translateX(${-Math.max(0, i - 4) * 142}px)` }}>
          {row.items.slice(0, 30).map((it, k) => (
            <button
              key={it.id}
              onMouseEnter={() => p.onPick(p.rowIndex, k)}
              onClick={() => (k === i ? p.onOpen(p.rowIndex, k) : p.onPick(p.rowIndex, k))}
              className={`h-[180px] w-[130px] shrink-0 overflow-hidden rounded-md bg-surface transition-transform duration-300 ${Ring(k === i, p.active)}`}
              style={{ transform: k === i ? 'translateY(-16px)' : `rotateY(${k < i ? -28 : 28}deg)` }}
            >
              <img src={(it.poster ?? artOf(it)) ?? undefined} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// ---- Late Night Guide ----
function Guide(p: Inner): JSX.Element {
  const { m, i } = p
  const first = Math.max(0, Math.min(p.rowIndex - 2, p.rows.length - 6))
  return (
    <div className="flex h-full flex-col gap-6 font-mono">
      <div className="flex gap-8">
        <div className="aspect-video w-[520px] shrink-0 overflow-hidden rounded ring-4 ring-surface-hi">
          <img key={m.id} src={artOf(m)} alt="" className="nx-rise h-full w-full object-cover" />
        </div>
        <div className="flex flex-col gap-3">
          <span className="text-sm font-bold text-accent">{m.kicker ?? 'NOW ON YOUR GUIDE'}</span>
          <h1 className="text-5xl font-bold uppercase leading-tight">{m.name}</h1>
          <span className="text-white/60">{meta(m)}</span>
          {m.description && <p className="line-clamp-3 max-w-[720px] text-white/70">{m.description}</p>}
          <Buttons p={p} i={i} cls="rounded-none" fill="bg-accent text-black" mono />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {p.rows.slice(first, first + 6).map((r, rr) => {
          const rk = first + rr
          const here = rk === p.rowIndex
          const start = here ? Math.max(0, i - 1) : 0
          return (
            <div key={r.key} className="flex h-[62px] gap-2">
              <div className="flex w-[220px] shrink-0 items-center bg-surface px-4 text-sm font-bold uppercase text-accent-2">{r.label}</div>
              <div className="flex flex-1 gap-2 overflow-hidden">
                {r.items.slice(start, start + 5).map((it, kk) => {
                  const k = start + kk
                  const on = here && k === i
                  return (
                    <button
                      key={it.id}
                      onMouseEnter={() => p.onPick(rk, k)}
                      onClick={() => (on ? p.onOpen(rk, k) : p.onPick(rk, k))}
                      className={`truncate px-4 text-left text-sm font-medium ${on ? 'bg-accent text-black' : 'bg-surface-hi text-white'}`}
                      style={{ flex: `${8 + Math.min(it.name.length, 24)} 0 0` }}
                    >
                      {it.name}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ---- Holo Deck ----
function Coverflow(p: Inner): JSX.Element {
  const { m, i } = p
  const row = p.rows[p.rowIndex]
  return (
    <div className="flex h-full flex-col items-center">
      <span className="text-sm text-white/40">▲ {p.rows[p.rowIndex - 1]?.label ?? ''}</span>
      <span className="text-sm font-bold tracking-[0.3em] text-accent">{row.label.toUpperCase()}</span>
      <h1 key={m.id} className="nx-rise mt-2 text-6xl font-black uppercase tracking-wide">{m.name}</h1>
      <span className="mt-1 text-white/60">{meta(m)}</span>
      <div className="relative mt-6 w-full flex-1" style={{ perspective: '1600px' }}>
        {row.items.slice(Math.max(0, i - 3), i + 4).map((it, kk) => {
          const k = Math.max(0, i - 3) + kk
          const off = k - i
          return (
            <button
              key={it.id}
              onMouseEnter={() => p.onPick(p.rowIndex, k)}
              onClick={() => (off === 0 ? p.onOpen(p.rowIndex, k) : p.onPick(p.rowIndex, k))}
              className={`absolute left-1/2 top-1/2 h-[380px] w-[256px] overflow-hidden rounded-2xl ring-1 ring-accent/30 transition-all duration-300 ${
                off === 0 ? 'z-10 ring-2 ring-accent shadow-[0_0_60px_rgb(var(--color-accent)/0.45)]' : 'opacity-60'
              }`}
              style={{
                transform: `translate(-50%,-50%) translateX(${off * 230}px) rotateY(${off === 0 ? 0 : off < 0 ? 45 : -45}deg) scale(${off === 0 ? 1 : 0.82})`,
                zIndex: 10 - Math.abs(off)
              }}
            >
              <img src={(it.poster ?? artOf(it)) ?? undefined} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          )
        })}
      </div>
      <div className="h-px w-full bg-gradient-to-r from-transparent via-accent to-transparent" />
      <div className="mt-5">
        <Buttons p={p} i={i} cls="rounded-full" fill="bg-accent text-black" />
      </div>
      <span className="mt-3 text-sm text-white/40">▼ {p.rows[p.rowIndex + 1]?.label ?? ''}</span>
    </div>
  )
}

// ---- The Weekly ----
function Magazine(p: Inner): JSX.Element {
  const { m, i } = p
  const row = p.rows[p.rowIndex]
  const first = Math.max(0, Math.min(i - 2, row.items.length - 5))
  const next = p.rows[p.rowIndex + 1]
  return (
    <div className="flex h-full flex-col gap-6">
      <div className="flex gap-10">
        <button onClick={() => p.onOpen(p.rowIndex, i)} className="relative aspect-[1.65] w-[58%] shrink-0 overflow-hidden ring-[3px] ring-white">
          <img key={m.id} src={artOf(m)} alt="" className="nx-rise h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent" />
          <div className="absolute bottom-6 left-7 right-7 text-left">
            <span className="text-sm font-bold tracking-[0.2em] text-accent">COVER STORY · {row.label.toUpperCase()}</span>
            <h1 className="font-serif text-6xl font-black leading-none">{m.name}</h1>
            {m.description && <p className="mt-2 line-clamp-2 text-lg text-white/85">{m.description}</p>}
          </div>
        </button>
        <div className="flex flex-1 flex-col">
          <h2 className="font-serif text-4xl font-black">The Top 5</h2>
          <div className="mt-2 h-[3px] bg-white" />
          {row.items.slice(first, first + 5).map((it, kk) => {
            const k = first + kk
            const on = k === i
            return (
              <button
                key={it.id}
                onMouseEnter={() => p.onPick(p.rowIndex, k)}
                onClick={() => (on ? p.onOpen(p.rowIndex, k) : p.onPick(p.rowIndex, k))}
                className={`flex items-center gap-5 border-b border-white/15 py-3 text-left ${on ? 'bg-white/[0.08]' : ''}`}
              >
                <span className="w-12 font-serif text-5xl font-black text-accent">{k + 1}</span>
                <span className="flex flex-col">
                  <span className="font-serif text-2xl font-bold">{it.name}</span>
                  <span className="text-sm text-white/50">{meta(it)}</span>
                </span>
              </button>
            )
          })}
          <div className="mt-4">
            <Buttons p={p} i={i} cls="rounded-sm" />
          </div>
        </div>
      </div>
      {next && (
        <div className="flex flex-col gap-3">
          <span className="text-sm font-bold tracking-[0.2em] text-white/50">NEXT ISSUE · {next.label.toUpperCase()}</span>
          <div className="flex gap-8">
            {next.items.slice(0, 4).map((it) => (
              <div key={it.id} className="flex items-center gap-4">
                <img src={artOf(it)} alt="" loading="lazy" className="h-16 w-24 object-cover" />
                <span className="font-serif text-xl font-bold">{it.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ---- Constellation ----
function Constellation(p: Inner): JSX.Element {
  const { m, i } = p
  const row = p.rows[p.rowIndex]
  const stars = useMemo(() => Array.from({ length: 140 }, () => [Math.random() * 100, Math.random() * 100, Math.random() * 1.8 + 0.6]), [])
  const n = row.items.length
  const from = Math.max(0, Math.min(i - 3, n - 7))
  const shown = row.items.slice(from, from + 7)
  const pos = (k: number): [number, number] => [8 + k * (84 / 6), 62 + Math.sin(k * 1.7) * 12 + (k % 2 ? 6 : -4)]
  const [sx, sy] = pos(i - from)
  return (
    <div className="relative h-full">
      <svg className="pointer-events-none absolute inset-0 h-full w-full">
        {stars.map(([x, y, r], k) => (
          <circle key={k} cx={`${x}%`} cy={`${y}%`} r={r} fill="white" opacity={0.25 + r / 6} />
        ))}
        {shown.slice(1).map((_, k) => {
          const [ax, ay] = pos(k)
          const [bx, by] = pos(k + 1)
          return <line key={k} x1={`${ax}%`} y1={`${ay}%`} x2={`${bx}%`} y2={`${by}%`} stroke="rgb(var(--color-accent))" strokeOpacity={0.45} strokeWidth={1.5} />
        })}
      </svg>
      <div key={m.id} className="nx-rise relative z-10 flex flex-col gap-2">
        <span className="text-sm font-bold tracking-[0.2em] text-accent-2">{row.label.toUpperCase()} · {n} STARS</span>
        <h1 className="text-6xl font-black">{m.name}</h1>
        <span className="text-white/60">{meta(m)}</span>
        <div className="mt-2">
          <Buttons p={p} i={i} cls="rounded-full" fill="bg-accent text-black" />
        </div>
      </div>
      {shown.map((it, kk) => {
        const k = from + kk
        const [x, y] = pos(kk)
        const on = k === i
        return (
          <button
            key={it.id}
            onMouseEnter={() => p.onPick(p.rowIndex, k)}
            onClick={() => (on ? p.onOpen(p.rowIndex, k) : p.onPick(p.rowIndex, k))}
            className="absolute flex w-40 -translate-x-1/2 flex-col items-center gap-1"
            style={{ left: `${x}%`, top: `${y}%` }}
          >
            <span className={`rounded-full ${on ? 'h-4 w-4 bg-accent shadow-[0_0_20px_rgb(var(--color-accent))]' : 'h-3 w-3 bg-accent/80'}`} />
            <span className={`truncate text-sm ${on ? 'text-white' : 'text-white/60'}`}>{it.name}</span>
          </button>
        )
      })}
      <div
        className="pointer-events-none absolute z-20 h-[240px] w-[240px] -translate-x-1/2 overflow-hidden rounded-2xl ring-2 ring-accent-2 shadow-[0_0_50px_rgb(var(--color-accent-2)/0.4)] transition-all duration-300"
        style={{ left: `${Math.min(88, Math.max(12, sx))}%`, top: `calc(${sy}% - 270px)` }}
      >
        <img key={m.id} src={artOf(m)} alt="" className="nx-rise h-full w-full object-cover" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 p-3 text-lg font-bold">{m.name}</div>
      </div>
    </div>
  )
}

/** Classic: every row on screen at once (Home and Games; Movies & TV has its own list). */
export function ClassicRows(p: Props & { wideRows?: Set<number> }): JSX.Element {
  return (
    <div className="flex h-full flex-col gap-7 overflow-y-auto pb-6">
      {p.rows.map((r, rk) => {
        const wide = p.wideRows?.has(rk) ?? false
        const first = rk === p.rowIndex ? Math.max(0, p.colIndex - 5) : 0
        return (
          <div key={r.key} className="flex flex-col gap-3" ref={(el) => { if (rk === p.rowIndex && el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }}>
            <span className="text-2xl font-extrabold">{r.label}</span>
            <div className="flex gap-4 overflow-hidden p-1">
              {r.items.slice(first, first + 12).map((it, kk) => {
                const k = first + kk
                const on = p.active && rk === p.rowIndex && k === p.colIndex
                return (
                  <button
                    key={it.id}
                    onMouseEnter={() => p.onPick(rk, k)}
                    onClick={() => p.onOpen(rk, k)}
                    className="flex shrink-0 flex-col gap-2 text-left"
                    style={{ width: wide ? 260 : 160 }}
                  >
                    <span className={`relative block overflow-hidden rounded-xl bg-surface transition-transform duration-200 ${on ? 'scale-105 ring-[3px] ring-white' : ''}`} style={{ height: wide ? 146 : 240 }}>
                      <img src={(wide ? artOf(it) : (it.poster ?? artOf(it))) ?? undefined} alt="" loading="lazy" className="h-full w-full object-cover" />
                      {it.progress != null && it.progress > 0 && (
                        <span className="absolute inset-x-0 bottom-0 h-1 bg-white/25"><span className="block h-1 bg-accent" style={{ width: `${it.progress}%` }} /></span>
                      )}
                    </span>
                    <span className="truncate text-sm text-white/80">{it.name}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** Shells Home and Games take over with (rows included: Classic). */
export const HOME_SHELLS = new Set(['rows', 'crate', 'guide', 'coverflow', 'magazine', 'constellation', 'cinema-center'])
