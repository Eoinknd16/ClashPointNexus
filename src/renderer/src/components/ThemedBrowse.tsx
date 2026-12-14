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
export const THEMED_SHELLS = new Set([
  'cinema', 'cinema-center', 'cinema-list', 'crate', 'guide', 'coverflow', 'magazine', 'constellation',
  // Premium: four dressings of the cinema layout, four new ways to browse.
  'cinema-premiere', 'cinema-obsidian', 'cinema-velvet', 'cinema-scope', 'marquee', 'screening', 'collection', 'gallery'
])
const SERIF = "'Cormorant Garamond', Georgia, Cambria, 'Times New Roman', serif"
const MONO = "'JetBrains Mono', 'Cascadia Mono', Consolas, monospace"
const WIDE = "Unbounded, Bahnschrift, 'Segoe UI', sans-serif"

export function ThemedBrowse(p: Props): JSX.Element | null {
  const row = p.rows[p.rowIndex]
  if (!row || !row.items.length) return <p className="text-white/60">Loading…</p>
  const i = Math.min(p.colIndex, row.items.length - 1)
  const m = row.items[i]
  const shell = p.shell
  if (shell.startsWith('cinema'))
    return <Cinema {...p} i={i} m={m} centered={shell === 'cinema-center'} list={shell === 'cinema-list'} variant={shell.replace(/^cinema-?/, '')} />
  if (shell === 'marquee') return <Marquee {...p} i={i} m={m} />
  if (shell === 'screening') return <Screening {...p} i={i} m={m} />
  if (shell === 'collection') return <Collection {...p} i={i} m={m} />
  if (shell === 'gallery') return <Gallery {...p} i={i} m={m} />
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
function Cinema(p: Inner & { centered: boolean; list: boolean; variant: string }): JSX.Element {
  const { m, i, row } = { ...p, row: p.rows[p.rowIndex] }
  const v = p.variant // '', 'center', 'list', or a premium dressing: premiere, obsidian, velvet, scope
  const tall = p.centered || v === 'velvet'
  const wide = !tall
  const cw = wide ? (v === 'scope' ? 260 : 300) : 170
  const ch = wide ? (v === 'scope' ? 110 : cw * 0.5625) : cw * 1.5
  const x = p.centered ? `calc(50% - ${cw / 2}px - ${i * (cw + 20)}px)` : `${-i * (cw + 20)}px`
  const radius = v === 'obsidian' ? 22 : v === 'velvet' ? 14 : v === 'premiere' || v === 'scope' ? 3 : 8
  const ring = (on: boolean): string =>
    !on || !p.active
      ? ''
      : v === 'premiere' || v === 'velvet'
        ? 'ring-[3px] ring-accent shadow-[0_24px_60px_-10px_rgb(var(--color-accent)/0.45)]'
        : v === 'scope'
          ? 'outline outline-[3px] outline-offset-[6px] outline-accent'
          : Ring(on, p.active)
  const eyebrow =
    v === 'premiere' ? (
      <span className="text-xs tracking-[0.42em] text-accent">{row.label.toUpperCase()}</span>
    ) : v === 'velvet' ? (
      <span className="text-2xl italic text-accent" style={{ fontFamily: SERIF }}>{row.label}</span>
    ) : v === 'scope' ? (
      <span className="text-sm text-accent" style={{ fontFamily: MONO }}>▸ {row.label.toUpperCase()}</span>
    ) : v === 'obsidian' ? (
      <span className="text-sm font-semibold text-white/70">{row.label}</span>
    ) : null
  const title =
    v === 'premiere' || v === 'velvet' ? (
      <h1 className="m-0 leading-[0.92]" style={{ fontFamily: SERIF, fontWeight: v === 'velvet' ? 700 : 600, fontSize: v === 'velvet' ? 88 : 80 }}>{m.name}</h1>
    ) : v === 'scope' ? (
      <h1 className="m-0 text-6xl font-black uppercase leading-none" style={{ fontFamily: WIDE }}>{m.name}</h1>
    ) : (
      <Logo m={m} />
    )
  const details = (
    <div
      key={m.id}
      className={`nx-rise mb-6 flex max-w-[760px] flex-col gap-3 ${p.centered ? 'mx-auto items-center text-center' : ''} ${
        v === 'obsidian' ? 'rounded-[28px] border border-white/15 bg-[rgba(18,18,22,.62)] p-9 shadow-[0_30px_80px_-20px_rgba(0,0,0,.6)] backdrop-blur-xl' : ''
      } ${v === 'scope' ? 'ml-12' : ''}`}
    >
      {eyebrow}
      {title}
      <span className="text-base text-white/80" style={v === 'scope' ? { fontFamily: MONO } : undefined}>{meta(m)}</span>
      {m.description && <p className="line-clamp-3 text-lg text-white/80">{m.description}</p>}
      <Buttons
        p={p}
        i={i}
        cls={v === 'premiere' || v === 'scope' ? 'rounded-sm tracking-[0.12em]' : 'rounded-xl'}
        fill={v === 'premiere' || v === 'scope' ? 'bg-accent text-black' : v === 'velvet' ? 'bg-accent text-[#1c050b]' : 'bg-white text-black'}
      />
    </div>
  )
  return (
    <div className="relative flex h-full flex-col justify-end">
      {v === 'premiere' && <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent opacity-60" />}
      {v === 'scope' && (
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 bottom-[190px]">
          {['left-0 top-0 border-l-[3px] border-t-[3px]', 'right-0 top-0 border-r-[3px] border-t-[3px]', 'left-0 bottom-0 border-l-[3px] border-b-[3px]', 'right-0 bottom-0 border-r-[3px] border-b-[3px]'].map((c) => (
            <span key={c} className={`absolute h-7 w-7 border-accent ${c}`} />
          ))}
        </div>
      )}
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
      {details}
      <div className={`mb-3 flex items-baseline gap-4 ${p.centered ? 'justify-center' : ''}`}>
        <span
          className={v === 'velvet' ? 'text-xs uppercase tracking-[0.32em] text-accent' : v === 'scope' ? 'text-lg font-black uppercase tracking-[0.1em]' : 'text-xl font-bold'}
          style={v === 'premiere' ? { fontFamily: SERIF, fontSize: 28, fontWeight: 600 } : v === 'scope' ? { fontFamily: WIDE } : undefined}
        >
          {row.label}
        </span>
        {p.rows[p.rowIndex - 1] && <span className="text-sm text-white/45">▲ {p.rows[p.rowIndex - 1].label}</span>}
        {p.rows[p.rowIndex + 1] && <span className="text-sm text-white/45">▼ {p.rows[p.rowIndex + 1].label}</span>}
      </div>
      <div className="relative overflow-visible" style={{ height: ch + 24 }}>
        <div className="absolute left-0 top-0 flex gap-5 transition-transform duration-300 ease-out" style={{ transform: `translateX(${x})` }}>
          {row.items.slice(0, 30).map((it, k) => (
            <button
              key={it.id}
              onMouseEnter={() => p.onPick(p.rowIndex, k)}
              onClick={() => (k === i ? p.onOpen(p.rowIndex, k) : p.onPick(p.rowIndex, k))}
              className={`shrink-0 overflow-hidden bg-surface transition-transform duration-200 ${k === i ? (v === 'scope' ? '' : 'scale-105') : 'opacity-80'} ${ring(k === i)}`}
              style={{ width: cw, height: ch, borderRadius: radius }}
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
      <div className="-mx-1.5 mt-auto flex gap-3 overflow-hidden px-1.5 pb-2 pt-1.5" style={{ perspective: '1200px' }}>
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
            {/* The row clips its overflow, so it keeps room on every side for the focused card's
                5% growth and 3px ring (p-3), and -mx-3 keeps the posters lined up with the label. */}
            <div className="-mx-3 flex gap-4 overflow-hidden p-3">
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
export const HOME_SHELLS = new Set(['rows', 'crate', 'guide', 'coverflow', 'magazine', 'constellation', 'cinema-center', 'marquee', 'screening', 'collection', 'gallery'])

// ---- Premium: Marquee (an art-deco picture house) ----
function Marquee(p: Inner): JSX.Element {
  const { m, i } = p
  const row = p.rows[p.rowIndex]
  const next = row.items.slice(i + 1, i + 3)
  return (
    <div className="relative flex h-full flex-col items-center gap-6 text-[#F3E6C4]">
      <div className="flex w-full justify-between text-sm font-extrabold tracking-[0.3em] text-accent" style={{ fontFamily: SERIF }}>
        <span>NEXUS PICTURE HOUSE</span>
        <span>{row.label.toUpperCase()}</span>
      </div>
      <div className="relative flex w-[760px] flex-col items-center gap-2 rounded-md border-[3px] border-accent bg-gradient-to-b from-[#14261d] to-[#0a140f] px-8 py-9 shadow-[0_0_90px_-20px_rgb(var(--color-accent)/0.55)]">
        {['top-2', 'bottom-2'].map((pos) => (
          <span
            key={pos}
            aria-hidden
            className={`absolute inset-x-4 h-3 ${pos}`}
            style={{ background: 'radial-gradient(circle,#fff6d0 0 2px,#e8b84a 3px 4px,rgba(232,184,74,0) 6px) 0 0/26px 12px repeat-x', filter: 'drop-shadow(0 0 5px #e8b84a)' }}
          />
        ))}
        <span className="text-xs font-extrabold tracking-[0.55em] text-accent" style={{ fontFamily: SERIF }}>NOW SHOWING</span>
        <span key={m.id} className="nx-rise max-w-[680px] truncate bg-white/5 px-4 text-3xl font-bold tracking-[0.14em]">{m.name.toUpperCase()}</span>
        {next.map((n) => (
          <span key={n.id} className="max-w-[680px] truncate text-lg font-bold tracking-[0.14em] text-[#F3E6C4]/60">{n.name.toUpperCase()}</span>
        ))}
      </div>
      <div className="relative w-full flex-1 overflow-hidden">
        <div className="absolute left-1/2 top-2 flex gap-8 transition-transform duration-500" style={{ transform: `translateX(${-110 - i * 252}px)` }}>
          {row.items.slice(0, 30).map((it, k) => (
            <button
              key={it.id}
              onMouseEnter={() => p.onPick(p.rowIndex, k)}
              onClick={() => (k === i ? p.onOpen(p.rowIndex, k) : p.onPick(p.rowIndex, k))}
              className={`flex w-[220px] shrink-0 flex-col items-center gap-2 transition-transform duration-300 ${k === i ? '-translate-y-3' : 'opacity-70'}`}
            >
              <span className={`block h-[255px] w-[176px] border-[10px] border-[#0a140f] outline ${k === i && p.active ? 'outline-[3px] outline-accent shadow-[0_0_60px_rgb(var(--color-accent)/0.45)]' : 'outline-2 outline-accent/35'}`}>
                <img src={(it.poster ?? artOf(it)) ?? undefined} alt="" loading="lazy" className="h-full w-full object-cover" />
              </span>
              <span className="w-[220px] truncate text-center font-extrabold" style={{ fontFamily: SERIF }}>{it.name}</span>
            </button>
          ))}
        </div>
      </div>
      <Buttons p={p} i={i} cls="rounded-sm tracking-[0.12em]" fill="bg-accent text-black" />
    </div>
  )
}

// ---- Premium: Screening Room (your own cinema) ----
function Screening(p: Inner): JSX.Element {
  const { m, i } = p
  const row = p.rows[p.rowIndex]
  const seats = [
    [10, 128],
    [9, 146]
  ]
  return (
    <div className="relative flex h-full gap-6">
      <div className="flex w-44 shrink-0 flex-col gap-2 text-sm text-white/50">
        <span className="mb-3 text-2xl tracking-[0.1em] text-accent" style={{ fontFamily: SERIF }}>Nexus</span>
        {p.rows.map((r, k) => (
          <span key={r.key} className={k === p.rowIndex ? 'font-bold text-white' : ''}>{r.label}</span>
        ))}
      </div>
      <div className="relative flex min-w-0 flex-1 flex-col items-center">
        <div className="relative aspect-[2.2] w-full overflow-hidden rounded-md shadow-[0_0_160px_20px_rgb(var(--color-accent)/0.22)]">
          <img key={m.id} src={artOf(m)} alt="" className="nx-rise h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 to-transparent" />
          <div className="absolute bottom-6 left-8 right-8">
            <h1 className="m-0 truncate text-6xl font-semibold" style={{ fontFamily: SERIF }}>{m.name}</h1>
            <span className="text-white/75">{meta(m)}</span>
          </div>
        </div>
        <div className="mt-3 flex gap-3"><Buttons p={p} i={i} /></div>
        <div aria-hidden className="pointer-events-none mt-auto flex w-full flex-col items-center gap-2 overflow-hidden">
          {seats.map(([n, w]) => (
            <div key={w} className="flex gap-3">
              {Array.from({ length: n }, (_, k) => (
                <span key={k} className="h-14 rounded-t-[30px] rounded-b-md bg-gradient-to-b from-[#2a0d10] to-[#120506]" style={{ width: w - 12 }} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex w-48 shrink-0 flex-col gap-4">
        <span className="text-xs tracking-[0.3em] text-accent">PROGRAMME</span>
        {row.items.slice(i, i + 6).map((it, k) => (
          <button key={it.id} onClick={() => (k === 0 ? p.onOpen(p.rowIndex, i) : p.onPick(p.rowIndex, i + k))} className={`text-left ${k === 0 ? 'text-white' : 'text-white/55 hover:text-white'}`}>
            <span className="block truncate text-xl font-semibold" style={{ fontFamily: SERIF }}>{it.name}</span>
            <span className="text-xs">{k === 0 ? 'Now showing' : it.meta?.split(' · ')[0] ?? ''}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ---- Premium: Collection (numbered spines on a shelf) ----
function specNo(id: string): string {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 9000
  return String(h + 100).padStart(4, '0')
}
function Collection(p: Inner): JSX.Element {
  const { m, i } = p
  const row = p.rows[p.rowIndex]
  return (
    <div className="relative flex h-full gap-10 text-[#EDE6D8]">
      <div key={m.id} className="nx-rise flex w-[420px] shrink-0 flex-col gap-4 pt-6">
        <span className="text-xs text-accent" style={{ fontFamily: MONO }}>THE NEXUS COLLECTION · No. {specNo(m.id)}</span>
        <h1 className="m-0 line-clamp-3 text-6xl font-bold leading-[0.95]" style={{ fontFamily: SERIF }}>{m.name}</h1>
        {m.description && <p className="line-clamp-4 text-base leading-relaxed text-[#EDE6D8]/75">{m.description}</p>}
        <span className="text-xs tracking-[0.14em] text-[#EDE6D8]/60">{meta(m).toUpperCase()}</span>
        <Buttons p={p} i={i} cls="rounded-none tracking-[0.12em]" fill="bg-[#EDE6D8] text-[#121212]" />
        <span className="mt-auto text-xs tracking-[0.14em] text-[#EDE6D8]/50">SHELF: {row.label.toUpperCase()}</span>
      </div>
      <div className="relative min-w-0 flex-1 overflow-hidden">
        <div className="absolute bottom-6 left-0 flex items-end gap-1 transition-transform duration-500" style={{ transform: `translateX(${-Math.max(0, i - 2) * 64}px)` }}>
          {row.items.slice(0, 30).map((it, k) =>
            k === i ? (
              <button key={it.id} onClick={() => p.onOpen(p.rowIndex, k)} className={`flex h-[440px] w-[290px] shrink-0 flex-col bg-[#EDE6D8] text-left text-[#121212] shadow-2xl ${p.active ? 'ring-2 ring-accent' : ''}`}>
                <img src={(it.poster ?? artOf(it)) ?? undefined} alt="" className="h-[310px] w-full object-cover" />
                <span className="px-4 pt-3 text-xs text-accent" style={{ fontFamily: MONO }}>No. {specNo(it.id)}</span>
                <span className="line-clamp-2 px-4 text-3xl font-bold leading-none" style={{ fontFamily: SERIF }}>{it.name}</span>
              </button>
            ) : (
              <button
                key={it.id}
                onMouseEnter={() => p.onPick(p.rowIndex, k)}
                onClick={() => p.onPick(p.rowIndex, k)}
                className="relative h-[440px] w-[58px] shrink-0 overflow-hidden"
                style={{ backgroundImage: `linear-gradient(90deg,rgba(0,0,0,.72),rgba(0,0,0,.45)),url("${(it.poster ?? artOf(it)) ?? ''}")`, backgroundSize: 'cover', backgroundPosition: 'center' }}
              >
                <span className="absolute inset-x-0 top-3 text-center text-[10px]" style={{ fontFamily: MONO }}>{specNo(it.id)}</span>
                <span className="absolute bottom-4 left-1/2 max-h-[360px] -translate-x-1/2 rotate-180 truncate text-xl font-bold [writing-mode:vertical-rl]" style={{ fontFamily: SERIF }}>
                  {it.name}
                </span>
              </button>
            )
          )}
        </div>
        <div className="absolute inset-x-0 bottom-3 h-3 bg-[#2a2622]" />
      </div>
    </div>
  )
}

// ---- Premium: Gallery (framed art under picture lights) ----
function Gallery(p: Inner): JSX.Element {
  const { m, i } = p
  const row = p.rows[p.rowIndex]
  return (
    <div className="relative flex h-full flex-col text-[#e9e2d4]">
      <div className="flex justify-between">
        <span className="text-2xl tracking-[0.3em]" style={{ fontFamily: SERIF }}>GALLERY</span>
        <span className="text-sm text-white/55">Room {p.rowIndex + 1} · {row.label}</span>
      </div>
      <div className="relative flex-1 overflow-hidden">
        <div className="absolute left-1/2 top-6 flex gap-6 transition-transform duration-500" style={{ transform: `translateX(${-140 - i * 304}px)` }}>
          {row.items.slice(0, 30).map((it, k) => (
            <button
              key={it.id}
              onMouseEnter={() => p.onPick(p.rowIndex, k)}
              onClick={() => (k === i ? p.onOpen(p.rowIndex, k) : p.onPick(p.rowIndex, k))}
              className="relative flex w-[280px] shrink-0 flex-col items-center pt-8"
            >
              <span aria-hidden className="absolute -inset-x-8 top-0 h-[420px]" style={{ background: `radial-gradient(ellipse at 50% 0%,rgba(255,236,200,${k === i ? 0.22 : 0.08}),rgba(0,0,0,0) 70%)` }} />
              <span aria-hidden className="absolute top-2 h-2 w-24 rounded bg-gradient-to-r from-[#6a5a40] via-[#c8b080] to-[#6a5a40]" />
              <span className={`relative block h-[320px] w-[224px] bg-gradient-to-br from-[#3a3026] to-[#1a1510] p-3 shadow-2xl transition-transform duration-300 ${k === i ? 'scale-110' : ''} ${k === i && p.active ? 'ring-4 ring-white' : ''}`}>
                <span className="block h-full w-full bg-[#efe9de] p-3">
                  <img src={(it.poster ?? artOf(it)) ?? undefined} alt="" loading="lazy" className="h-full w-full object-cover" />
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
      <div key={m.id} className="nx-rise mx-auto mb-2 flex w-[420px] flex-col gap-1 bg-[#efe9de] px-6 py-4 text-[#1a1612] shadow-xl">
        <span className="truncate text-2xl font-bold" style={{ fontFamily: SERIF }}>{m.name}</span>
        <span className="text-[11px] tracking-[0.12em] text-[#6a5a48]">{meta(m).toUpperCase()}</span>
        {m.description && <p className="m-0 line-clamp-2 text-sm">{m.description}</p>}
        <div className="mt-2"><Buttons p={p} i={i} cls="rounded-none text-sm" fill="bg-[#1a1612] text-[#efe9de]" /></div>
      </div>
    </div>
  )
}
