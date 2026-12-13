import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Search, Settings as SettingsIcon } from 'lucide-react'
import type { ScreenId } from '../state/navigationStore'
import type { WeatherData } from '@shared/weatherTypes'

export interface Section {
  id: ScreenId
  label: string
}

/** The top-level sections, left to right. LB/RB step through these from
 * Home, and the bar's tabs follow the same order. */
export const SECTIONS: Section[] = [
  { id: 'home', label: 'Home' },
  { id: 'tv', label: 'Movies & TV' },
  { id: 'live', label: 'Live TV' },
  { id: 'games', label: 'Games' },
  { id: 'apps', label: 'Apps' },
  { id: 'library', label: 'Library' },
  { id: 'store', label: 'Market' },
  { id: 'devices', label: 'Devices' }
]

interface Props {
  active: ScreenId
  /** Index of the tab with controller focus, or null when focus is elsewhere. */
  focusedTab: number | null
  /** The search pill and the gear are focus stops after the tabs. */
  focusedExtra: 'search' | 'settings' | null
  onPick: (section: Section) => void
  onSearch: () => void
  onSettings: () => void
}

function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    // Ticks on the minute, not every second: the clock shows no seconds.
    let interval: ReturnType<typeof setInterval> | undefined
    const first = setTimeout(() => {
      setNow(new Date())
      interval = setInterval(() => setNow(new Date()), 60_000)
    }, 60_000 - (Date.now() % 60_000))
    return () => {
      clearTimeout(first)
      if (interval) clearInterval(interval)
    }
  }, [])
  return now
}

/**
 * The system bar along the top: the Nexus mark, section tabs with a pill
 * that slides to the active one, then search, weather, settings and the
 * clock. Works with a controller (focus comes from the screen that owns the
 * bar) and with a mouse (every part is clickable).
 */
export function SystemBar({ active, focusedTab, focusedExtra, onPick, onSearch, onSettings }: Props): JSX.Element {
  const now = useNow()
  const [weather, setWeather] = useState<WeatherData | null>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null)
  // -1 for screens that aren't tabs (Settings, Files, Browse): no pill then.
  const activeIndex = SECTIONS.findIndex((s) => s.id === active)

  useEffect(() => {
    window.api.weather
      .get()
      .then(setWeather)
      .catch(() => setWeather(null))
  }, [])

  // The pill sits under the active tab; its size comes from the real tab,
  // so it fits whatever font the theme uses.
  useLayoutEffect(() => {
    const el = activeIndex >= 0 ? tabRefs.current[activeIndex] : null
    setPill(el ? { left: el.offsetLeft, width: el.offsetWidth } : null)
  }, [activeIndex])

  const ring = 'ring-2 ring-white ring-offset-2 ring-offset-transparent'

  return (
    <header className="nx-rise relative z-20 flex items-center gap-8 px-14 pt-8">
      <div className="flex items-center gap-3">
        <div
          className="nx-spin flex h-8 w-8 items-center justify-center rounded-full"
          style={{
            background:
              'conic-gradient(from 0deg, rgb(var(--color-accent)), rgb(var(--color-accent-2)), #ffffff55, rgb(var(--color-accent)))'
          }}
        >
          <div className="h-[22px] w-[22px] rounded-full bg-black" />
        </div>
        <span className="text-xl font-extrabold tracking-[0.18em]">NEXUS</span>
      </div>

      <nav className="relative flex gap-1 rounded-full bg-black/55 p-1.5 ring-1 ring-white/10">
        {pill && (
          <div
            aria-hidden
            className="nx-ease absolute top-1.5 h-10 rounded-full bg-white transition-all duration-500"
            style={{ left: pill.left, width: pill.width }}
          />
        )}
        {SECTIONS.map((s, i) => (
          <button
            key={s.id}
            ref={(el) => (tabRefs.current[i] = el)}
            onClick={() => onPick(s)}
            className={`relative h-10 rounded-full px-5 text-[15px] font-bold transition-colors duration-300 ${
              i === activeIndex ? 'text-black' : 'text-white/75 hover:text-white'
            } ${focusedTab === i ? ring : ''}`}
          >
            {s.label}
          </button>
        ))}
      </nav>

      <div className="flex-1" />

      <button
        onClick={onSearch}
        className={`flex h-11 items-center gap-2.5 rounded-full bg-black/55 pl-4 pr-3 text-sm text-white/75 ring-1 ring-white/10 transition-colors hover:text-white ${
          focusedExtra === 'search' ? ring : ''
        }`}
      >
        <Search className="h-4 w-4" />
        Search
        <kbd className="rounded-md bg-white/10 px-1.5 py-0.5 text-xs font-bold text-white">Y</kbd>
        <kbd className="rounded-md bg-white/10 px-1.5 py-0.5 text-xs font-bold text-white">Ctrl K</kbd>
      </button>

      <div className="flex h-11 items-center gap-4 rounded-full bg-black/55 px-4 ring-1 ring-white/10">
        {weather && (
          <span className="text-sm font-semibold text-white/85">
            {Math.round(weather.tempCelsius)}°{weather.city ? ` ${weather.city}` : ''}
          </span>
        )}
        <button
          onClick={onSettings}
          aria-label="Settings"
          className={`-m-1 rounded-full p-1 transition-colors hover:text-white ${
            active === 'settings' ? 'bg-white text-black' : 'text-white/80'
          } ${
            focusedExtra === 'settings' ? ring : ''
          }`}
        >
          <SettingsIcon className="h-[18px] w-[18px]" />
        </button>
        <span className="text-lg font-bold tabular-nums">
          {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>
    </header>
  )
}
