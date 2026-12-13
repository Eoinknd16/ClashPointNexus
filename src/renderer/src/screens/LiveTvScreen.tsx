import { createPortal } from 'react-dom'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ListChecks, Play, Plus, RefreshCw } from 'lucide-react'
import { SectionShell } from '../components/SectionShell'
import { useNavListener } from '../input/useNavListener'
import { useNavigationStore } from '../state/navigationStore'
import { startMsePlayback } from '../player/msePlayer'
import { buildMseCodecString } from '../player/codecStrings'
import { transcodedStreamUrl } from '@shared/playerConstants'
import type { IptvChannel, IptvData, IptvPlaylist, IptvProgramme } from '@shared/iptvTypes'

const ROWS_SHOWN = 6

function hhmm(t: number): string {
  return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function nowNext(list: IptvProgramme[] | undefined, at = Date.now()): [IptvProgramme | null, IptvProgramme | null] {
  if (!list?.length) return [null, null]
  const i = list.findIndex((p) => at >= p.s && at < p.e)
  if (i >= 0) return [list[i], list[i + 1] ?? null]
  return [null, list.find((p) => p.s > at) ?? null]
}

/**
 * Plays a live channel into a <video> through the same local ffmpeg pipeline
 * the rest of the PC player uses (it reads HLS and MPEG-TS, which Chromium
 * can't on its own). Returns a stop function.
 */
async function playLive(video: HTMLVideoElement, url: string): Promise<() => void> {
  const info = await window.api.player.probeMediaInfo(url)
  const stream = transcodedStreamUrl(url, 0, undefined, info.videoCodec?.name)
  const mime = buildMseCodecString(info.videoCodec)
  if (mime && typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported(mime)) {
    const stop = await startMsePlayback(video, stream, mime, 0)
    void video.play().catch(() => {})
    return stop
  }
  video.src = stream
  void video.play().catch(() => {})
  return () => {
    video.removeAttribute('src')
    video.load()
  }
}

type Mode = 'guide' | 'full' | 'picker' | 'setup'

/**
 * Live TV on the PC, the same as on the TVs and phone: your own M3U playlists
 * as a proper TV box -- a preview, a now/next guide, channel up/down full
 * screen, and picking which groups come in.
 */
export function LiveTvScreen(): JSX.Element {
  const goHome = useNavigationStore((s) => s.goHome)
  const [data, setData] = useState<IptvData | null>(null)
  const [playlists, setPlaylists] = useState<IptvPlaylist[] | null>(null)
  const [mode, setMode] = useState<Mode>('guide')
  const [group, setGroup] = useState<string>('All')
  const [index, setIndex] = useState(0)
  const [pickIndex, setPickIndex] = useState(0)
  const [banner, setBanner] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const stopRef = useRef<(() => void) | null>(null)
  const playingKey = useRef<string | null>(null)
  const bannerTimer = useRef<ReturnType<typeof setTimeout>>()
  const [form, setForm] = useState({ name: 'My playlist', url: '', epg: '' })

  const load = useCallback((force = false) => {
    window.api.iptv.getPlaylists().then((p) => {
      setPlaylists(p)
      if (!p.length) {
        setMode('setup')
        return
      }
      window.api.iptv
        .getData(force)
        .then(setData)
        .catch(() => setData({ channels: [], guide: {}, groups: [], error: 'Live TV didn’t load.' }))
    })
  }, [])

  useEffect(() => load(), [load])

  const groups = useMemo(() => ['All', ...Array.from(new Set((data?.channels ?? []).map((c) => c.group)))], [data])
  const shown: IptvChannel[] = useMemo(
    () => (data?.channels ?? []).filter((c) => group === 'All' || c.group === group),
    [data, group]
  )
  const i = Math.min(index, Math.max(0, shown.length - 1))
  const cur = shown[i] ?? null
  const [now, next] = nowNext(cur ? data?.guide[cur.key] : undefined)

  // The <video> moves between the guide preview and full screen (a new element), so tune in again.
  const isFull = mode === 'full'
  useEffect(() => {
    stopRef.current?.()
    stopRef.current = null
    playingKey.current = null
  }, [isFull])

  // Tune in after focus rests for a moment, so flicking down the list doesn't start a stream per row.
  useEffect(() => {
    if (!cur || mode === 'setup' || mode === 'picker') return
    if (playingKey.current === cur.key) return
    const t = setTimeout(() => {
      const video = videoRef.current
      if (!video) return
      stopRef.current?.()
      stopRef.current = null
      playingKey.current = cur.key
      setProblem(null)
      playLive(video, cur.url)
        .then((stop) => {
          if (playingKey.current !== cur.key) stop()
          else stopRef.current = stop
        })
        .catch(() => setProblem('This channel isn’t working right now.'))
    }, mode === 'full' ? 150 : 650)
    return () => clearTimeout(t)
  }, [cur, mode])

  useEffect(() => () => stopRef.current?.(), [])

  function flashBanner(): void {
    setBanner(true)
    clearTimeout(bannerTimer.current)
    bannerTimer.current = setTimeout(() => setBanner(false), 5000)
  }

  function step(d: number): void {
    if (!shown.length) return
    setIndex((x) => (Math.min(x, shown.length - 1) + d + shown.length) % shown.length)
    if (mode === 'full') flashBanner()
  }

  async function saveGroups(on: Set<string>): Promise<void> {
    if (!playlists) return
    const next = playlists.map((p) => ({ ...p, groups: data?.groups.length === on.size ? null : Array.from(on) }))
    setPlaylists(await window.api.iptv.savePlaylists(next))
    load(true)
  }

  const pickerGroups = data?.groups ?? []
  const [pickOn, setPickOn] = useState<Set<string>>(new Set())
  useEffect(() => setPickOn(new Set(pickerGroups.filter((g) => g.on).map((g) => g.name))), [data]) // eslint-disable-line react-hooks/exhaustive-deps

  useNavListener((action) => {
    if (mode === 'setup') {
      if (action === 'back') goHome()
      return
    }
    if (mode === 'picker') {
      if (action === 'up') setPickIndex((p) => Math.max(0, p - 1))
      else if (action === 'down') setPickIndex((p) => Math.min(pickerGroups.length - 1, p + 1))
      else if (action === 'confirm') {
        const g = pickerGroups[pickIndex]
        if (!g) return
        setPickOn((s) => {
          const n = new Set(s)
          if (n.has(g.name)) n.delete(g.name)
          else n.add(g.name)
          return n
        })
      } else if (action === 'back' || action === 'toggleSubtitles') {
        void saveGroups(pickOn)
        setMode('guide')
      }
      return
    }
    if (mode === 'full') {
      if (action === 'up' || action === 'nextStream') step(-1)
      else if (action === 'down' || action === 'prevStream') step(1)
      else if (action === 'confirm' || action === 'right' || action === 'left') flashBanner()
      else if (action === 'back') setMode('guide')
      return
    }
    switch (action) {
      case 'up':
        return step(-1)
      case 'down':
        return step(1)
      case 'left':
      case 'prevStream': {
        const gi = groups.indexOf(group)
        setGroup(groups[Math.max(0, gi - 1)])
        setIndex(0)
        return
      }
      case 'right':
      case 'nextStream': {
        const gi = groups.indexOf(group)
        setGroup(groups[Math.min(groups.length - 1, gi + 1)])
        setIndex(0)
        return
      }
      case 'confirm':
        setMode('full')
        flashBanner()
        return
      case 'toggleSubtitles':
        setPickIndex(0)
        setMode('picker')
        return
      case 'back':
        goHome()
        return
      default:
        return
    }
  }, 'live')

  const top = Math.max(0, Math.min(i - 2, shown.length - ROWS_SHOWN))
  const visible = shown.slice(top, top + ROWS_SHOWN)
  const pct = now ? Math.min(100, Math.round(((Date.now() - now.s) / (now.e - now.s)) * 100)) : 0

  const video = (
    <video
      ref={videoRef}
      className={mode === 'full' ? 'absolute inset-0 h-full w-full bg-black object-contain' : 'h-full w-full object-cover'}
      onError={() => setProblem('This channel isn’t working right now.')}
    />
  )

  if (mode === 'setup' || (playlists && !playlists.length)) {
    return (
      <SectionShell active="live">
        <div className="nx-rise mx-auto flex max-w-2xl flex-col gap-5 pt-10">
          <h1 className="text-5xl font-black">Live TV</h1>
          <p className="text-lg text-white/70">
            Add your own M3U playlist link and Nexus turns it into a proper TV box: channel up and down, and a guide of
            what’s on. It’s the same on your TVs and phone.
          </p>
          {(['name', 'url', 'epg'] as const).map((k) => (
            <label key={k} className="flex flex-col gap-2">
              <span className="text-sm font-bold tracking-wider text-white/60">
                {k === 'name' ? 'NAME' : k === 'url' ? 'M3U LINK' : 'TV GUIDE (XMLTV) LINK, OPTIONAL'}
              </span>
              <input
                value={form[k]}
                onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                placeholder={k === 'url' ? 'https://…/playlist.m3u' : k === 'epg' ? 'https://…/guide.xml.gz' : ''}
                className="h-14 rounded-2xl bg-white/[0.07] px-5 text-lg text-white outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-white"
              />
            </label>
          ))}
          <button
            onClick={async () => {
              if (!/^https?:\/\//i.test(form.url.trim())) return
              await window.api.iptv.addPlaylist({ name: form.name, url: form.url.trim(), epg: form.epg.trim() })
              setMode('guide')
              load(true)
            }}
            className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-white text-lg font-bold text-black"
          >
            <Plus className="h-5 w-5" /> Add playlist
          </button>
        </div>
      </SectionShell>
    )
  }

  return (
    <SectionShell active="live">
      <div className="flex h-full flex-col gap-5">
        <div className="flex h-[300px] shrink-0 gap-8">
          <div className="relative w-[533px] shrink-0 overflow-hidden rounded-3xl bg-black ring-1 ring-white/10">
            {mode !== 'full' && video}
            {mode !== 'full' && (
              <span className="absolute left-4 top-4 rounded-md bg-accent px-2.5 py-1 text-xs font-extrabold tracking-wider">LIVE</span>
            )}
            {problem && mode !== 'full' && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/70 p-6 text-center text-white/80">{problem}</div>
            )}
          </div>
          <div key={cur?.key} className="nx-rise flex min-w-0 flex-1 flex-col gap-3 pt-2">
            <span className="text-sm text-white/60">{cur ? `${cur.num} · ${cur.name} · ${cur.group}` : ''}</span>
            <h1 className="line-clamp-2 text-5xl font-black leading-none">{now?.title || cur?.name || 'Loading channels…'}</h1>
            {now && (
              <span className="text-sm text-white/60">
                {hhmm(now.s)} – {hhmm(now.e)}
                {next ? `  ·  Next: ${next.title} at ${hhmm(next.s)}` : ''}
              </span>
            )}
            {now?.desc && <p className="line-clamp-2 text-base text-white/75">{now.desc}</p>}
            {now && (
              <div className="h-1.5 rounded-full bg-white/15">
                <div className="h-1.5 rounded-full bg-accent" style={{ width: `${pct}%` }} />
              </div>
            )}
            <div className="mt-auto flex gap-3">
              <button onClick={() => { setMode('full'); flashBanner() }} className="flex h-12 items-center gap-2 rounded-xl bg-white px-6 font-bold text-black">
                <Play className="h-4 w-4" fill="currentColor" /> Watch full screen
              </button>
              <button onClick={() => { setPickIndex(0); setMode('picker') }} className="flex h-12 items-center gap-2 rounded-xl bg-white/[0.12] px-5 font-semibold ring-1 ring-white/10">
                <ListChecks className="h-4 w-4" /> Pick channels
              </button>
              <button onClick={() => load(true)} aria-label="Reload playlists" className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/[0.12] ring-1 ring-white/10">
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex gap-2 overflow-hidden">
          {groups.map((g) => (
            <button
              key={g}
              onClick={() => { setGroup(g); setIndex(0) }}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition-colors ${
                g === group ? 'bg-white text-black' : 'bg-white/[0.07] text-white/70 hover:text-white'
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex gap-2 px-1 text-xs font-bold tracking-wider text-white/50">
            <span className="w-[260px]">{shown.length} CHANNELS</span>
            <span className="flex-[1.3]">NOW</span>
            <span className="flex-1">NEXT</span>
          </div>
          {visible.map((c) => {
            const [n, nx] = nowNext(data?.guide[c.key])
            const f = c.key === cur?.key
            return (
              <button
                key={c.key}
                onMouseEnter={() => setIndex(shown.indexOf(c))}
                onClick={() => { setIndex(shown.indexOf(c)); setMode('full'); flashBanner() }}
                className="flex h-[58px] gap-2 text-left"
              >
                <span className={`flex w-[260px] items-center gap-3 rounded-xl px-4 ${f ? 'bg-white/[0.14] ring-2 ring-white' : 'bg-white/[0.05]'}`}>
                  <span className="w-10 font-mono text-sm text-white/50">{c.num}</span>
                  {c.logo && <img src={c.logo} alt="" className="h-7 w-7 object-contain" onError={(e) => (e.currentTarget.style.display = 'none')} />}
                  <span className="truncate font-bold">{c.name}</span>
                </span>
                <span className={`flex flex-[1.3] flex-col justify-center rounded-xl px-4 ${f ? 'bg-white text-black' : 'bg-white/[0.08]'}`}>
                  <span className="truncate font-bold">{n?.title ?? 'No guide for this channel'}</span>
                  {n && <span className={`text-xs ${f ? 'text-black/60' : 'text-white/50'}`}>{hhmm(n.s)} – {hhmm(n.e)}</span>}
                </span>
                <span className="flex flex-1 flex-col justify-center rounded-xl bg-white/[0.05] px-4">
                  <span className="truncate text-white/75">{nx?.title ?? ''}</span>
                  {nx && <span className="text-xs text-white/40">{hhmm(nx.s)}</span>}
                </span>
              </button>
            )
          })}
          {data?.error && <p className="text-sm text-amber-300">{data.error}</p>}
          {data && !data.channels.length && <p className="text-white/60">No channels yet. Check the playlist link, or pick some groups.</p>}
        </div>
      </div>

      {mode === 'full' && createPortal(
        <div className="fixed inset-0 z-[95] bg-black" onClick={() => flashBanner()}>
          {video}
          {banner && cur && (
            <div className="nx-rise absolute inset-x-14 bottom-11 flex items-center gap-7 rounded-3xl bg-[rgba(10,10,14,0.92)] px-7 py-6 ring-1 ring-white/10">
              <span className="text-6xl font-black">{cur.num}</span>
              <div className="flex flex-1 flex-col gap-1.5">
                <span className="flex items-center gap-2 text-sm text-white/70">
                  <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-extrabold text-white">LIVE</span>
                  {cur.name}
                </span>
                <span className="text-3xl font-extrabold">{now?.title ?? cur.name}</span>
                {now && (
                  <>
                    <div className="h-1.5 rounded-full bg-white/15">
                      <div className="h-1.5 rounded-full bg-accent" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs text-white/50">
                      {hhmm(now.s)} – {hhmm(now.e)}
                      {next ? `  ·  Next: ${next.title}` : ''}
                    </span>
                  </>
                )}
              </div>
              <div className="flex flex-col gap-1 text-right text-sm text-white/50">
                <span>▲ {shown[(i - 1 + shown.length) % shown.length]?.name}</span>
                <span>▼ {shown[(i + 1) % shown.length]?.name}</span>
              </div>
            </div>
          )}
          {problem && (
            <div className="absolute inset-0 flex items-center justify-center text-xl text-white/80">
              {problem} ▲ ▼ to change channel · B for the guide
            </div>
          )}
        </div>,
        document.body
      )}

      {mode === 'picker' && createPortal(
        <div className="fixed inset-0 z-[95] flex justify-end bg-black/60">
          <div className="nx-slide-in flex h-full w-[560px] flex-col gap-3 overflow-y-auto bg-[rgba(10,10,14,0.97)] p-10">
            <h2 className="text-3xl font-extrabold">Pick channels</h2>
            <p className="text-sm text-white/60">Tick the groups to bring in. B saves.</p>
            {pickerGroups.map((g, gi) => (
              <button
                key={g.name}
                onMouseEnter={() => setPickIndex(gi)}
                onClick={() =>
                  setPickOn((s) => {
                    const n = new Set(s)
                    if (n.has(g.name)) n.delete(g.name)
                    else n.add(g.name)
                    return n
                  })
                }
                className={`flex h-14 shrink-0 items-center gap-4 rounded-xl px-4 text-left ${gi === pickIndex ? 'bg-white/[0.14] ring-2 ring-white' : 'bg-white/[0.05]'}`}
              >
                <span className={`flex h-6 w-6 items-center justify-center rounded-md ${pickOn.has(g.name) ? 'bg-accent' : 'ring-2 ring-white/30'}`}>
                  {pickOn.has(g.name) && <Check className="h-4 w-4" />}
                </span>
                <span className="flex-1 font-bold">{g.name}</span>
                <span className="text-sm text-white/50">{g.count}</span>
              </button>
            ))}
            <button
              onClick={() => { void saveGroups(pickOn); setMode('guide') }}
              className="mt-4 h-12 shrink-0 rounded-xl bg-white font-bold text-black"
            >
              Save
            </button>
          </div>
        </div>,
        document.body
      )}
    </SectionShell>
  )
}
