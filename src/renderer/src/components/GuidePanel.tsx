import { useEffect, useState, type MutableRefObject } from 'react'
import {
  Gamepad2,
  Home,
  Monitor,
  Moon,
  Mouse,
  Play,
  Power,
  RotateCcw,
  Settings,
  Volume1,
  Volume2,
  VolumeX,
  X,
  type LucideIcon
} from 'lucide-react'
import type { NavAction } from '../input/navBus'
import type { GameEntry } from '@shared/steamTypes'

/** 'app': inside the Nexus window (R3 / Q). 'overlay': the always-on-top
 * window over a running game (hold PS/Home). */
export type GuideMode = 'app' | 'overlay'

export interface GuideActions {
  close: () => void
  goHome: () => void
  openSettings?: () => void
  openGames?: () => void
  returnToNexus?: () => void
}

interface Item {
  id: string
  label: string
  icon: LucideIcon
  run: () => void
  on?: boolean
}

interface Props {
  mode: GuideMode
  actions: GuideActions
  /** The owner forwards controller/keyboard input here. */
  navRef: MutableRefObject<((action: NavAction) => void) | null>
}

/**
 * The Guide: one side panel for quick control from anywhere -- the game you
 * were in, Nexus home, mouse mode, the desktop, volume and power. The same
 * panel is used inside Nexus and in the overlay window over games, so it
 * looks and works the same in both places.
 */
export function GuidePanel({ mode, actions, navRef }: Props): JSX.Element {
  const [now, setNow] = useState(() => new Date())
  const [game, setGame] = useState<GameEntry | null>(null)
  const [mouseMode, setMouseMode] = useState(false)
  const [rowIndex, setRowIndex] = useState(0)
  const [colIndex, setColIndex] = useState(0)
  const [confirm, setConfirm] = useState<'restart' | 'shutdown' | null>(null)

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    window.api.steam
      .getLibrary()
      .then((lib) => setGame([...lib.games].filter((g) => g.lastPlayed > 0).sort((a, b) => b.lastPlayed - a.lastPlayed)[0] ?? null))
      .catch(() => setGame(null))
    window.api.globalInput.getMouseModeStatus().then(setMouseMode).catch(() => {})
    return window.api.globalInput.onMouseModeChanged(setMouseMode)
  }, [])

  const resume: Item | null = game
    ? {
        id: 'resume',
        label: mode === 'overlay' ? 'Back to game' : 'Resume',
        icon: Play,
        run: () => {
          if (mode === 'overlay') actions.close()
          else {
            window.api.steam.launch(game.launch).catch(() => {})
            actions.close()
          }
        }
      }
    : null

  const tiles: Item[] = [
    mode === 'overlay'
      ? { id: 'nexus', label: 'Nexus home', icon: Home, run: () => actions.returnToNexus?.() }
      : { id: 'home', label: 'Nexus home', icon: Home, run: () => { actions.goHome(); actions.close() } },
    {
      id: 'mouse',
      label: mouseMode ? 'Mouse mode on' : 'Mouse mode',
      icon: Mouse,
      on: mouseMode,
      run: () => void window.api.globalInput.toggleMouseMode()
    },
    {
      id: 'desktop',
      label: 'Show desktop',
      icon: Monitor,
      run: () => {
        void window.api.globalInput.goToDesktop()
        actions.close()
      }
    }
  ]
  const tiles2: Item[] =
    mode === 'app'
      ? [
          { id: 'settings', label: 'Settings', icon: Settings, run: () => { actions.openSettings?.(); actions.close() } },
          { id: 'games', label: 'Games', icon: Gamepad2, run: () => { actions.openGames?.(); actions.close() } },
          { id: 'close', label: 'Close', icon: X, run: actions.close }
        ]
      : [{ id: 'close', label: 'Close', icon: X, run: actions.close }]
  const volume: Item[] = [
    { id: 'voldown', label: 'Quieter', icon: Volume1, run: () => void window.api.system.volumeDown() },
    { id: 'mute', label: 'Mute', icon: VolumeX, run: () => void window.api.system.toggleMute() },
    { id: 'volup', label: 'Louder', icon: Volume2, run: () => void window.api.system.volumeUp() }
  ]

  const power: Item[] = confirm
    ? [
        {
          id: 'yes',
          label: confirm === 'restart' ? 'Yes, restart' : 'Yes, shut down',
          icon: confirm === 'restart' ? RotateCcw : Power,
          run: () => {
            if (confirm === 'restart') void window.api.power.restart()
            else void window.api.power.shutdown()
            setConfirm(null)
          }
        },
        { id: 'no', label: 'Cancel', icon: X, run: () => setConfirm(null) }
      ]
    : [
        { id: 'sleep', label: 'Sleep', icon: Moon, run: () => void window.api.power.sleep() },
        { id: 'restart', label: 'Restart', icon: RotateCcw, run: () => { setConfirm('restart'); setColIndex(0) } },
        { id: 'shutdown', label: 'Shut down', icon: Power, run: () => { setConfirm('shutdown'); setColIndex(0) } },
        ...(mode === 'app' ? [{ id: 'quit', label: 'Quit Nexus', icon: X, run: () => void window.api.power.quitApp() }] : [])
      ]

  // Power shows as two rows of two when there are four, so labels never wrap.
  const powerRows: Item[][] = power.length > 3 ? [power.slice(0, 2), power.slice(2)] : [power]
  const rows: Item[][] = [...(resume ? [[resume]] : []), tiles, tiles2, volume, ...powerRows]
  const r = Math.min(rowIndex, rows.length - 1)
  const c = Math.min(colIndex, rows[r].length - 1)
  const firstPowerRow = rows.length - powerRows.length

  navRef.current = (action: NavAction): void => {
    switch (action) {
      case 'up':
        setRowIndex(Math.max(0, r - 1))
        return
      case 'down':
        setRowIndex(Math.min(rows.length - 1, r + 1))
        return
      case 'left':
        setColIndex(Math.max(0, c - 1))
        return
      case 'right':
        setColIndex(Math.min(rows[r].length - 1, c + 1))
        return
      case 'confirm':
        rows[r][c]?.run()
        return
      case 'volumeUp':
        void window.api.system.volumeUp()
        return
      case 'volumeDown':
        void window.api.system.volumeDown()
        return
      case 'back':
      case 'menu':
      case 'quickMenu':
        if (confirm) setConfirm(null)
        else actions.close()
        return
      default:
        return
    }
  }

  const isFocus = (ri: number, ci: number): boolean => ri === r && ci === c
  const ring = 'ring-2 ring-white'
  let ri = -1

  return (
    <aside className="nx-slide-in flex h-full w-[420px] flex-col gap-5 overflow-y-auto bg-[rgba(10,10,14,0.96)] px-8 py-8 text-white shadow-[-30px_0_80px_rgba(0,0,0,0.6)] ring-1 ring-white/10">
      <div className="flex items-center justify-between">
        <span className="text-lg font-extrabold tracking-[0.18em]">NEXUS</span>
        <span className="text-lg font-bold tabular-nums">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
      </div>

      {resume && game && (
        <button
          onClick={resume.run}
          className={`nx-rise flex items-center gap-4 rounded-2xl bg-white/[0.06] p-3.5 text-left transition-colors hover:bg-white/10 ${isFocus(++ri, 0) ? ring : ''}`}
        >
          <div className="h-[72px] w-[54px] shrink-0 overflow-hidden rounded-lg bg-white/10">
            {game.imageAppId && (
              <img
                src={`https://cdn.akamai.steamstatic.com/steam/apps/${game.imageAppId}/library_600x900.jpg`}
                alt=""
                className="h-full w-full object-cover"
              />
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[11px] font-bold tracking-[0.12em] text-white/50">
              {mode === 'overlay' ? 'NOW PLAYING' : 'LAST PLAYED'}
            </span>
            <span className="truncate text-lg font-extrabold">{game.name}</span>
            <span className="text-[13px] text-white/60">{resume.label}</span>
          </div>
        </button>
      )}

      {[tiles, tiles2].map((row) => {
        const rowNo = ++ri
        return (
          <div key={row[0].id} className="nx-rise grid grid-cols-3 gap-2.5" style={{ animationDelay: `${rowNo * 40}ms` }}>
            {row.map((t, ci) => (
              <button
                key={t.id}
                onClick={t.run}
                className={`flex h-[88px] flex-col items-center justify-center gap-2 rounded-xl text-[13px] font-semibold transition-colors ${
                  t.on ? 'bg-accent text-white' : 'bg-white/[0.07] hover:bg-white/[0.12]'
                } ${isFocus(rowNo, ci) ? ring : ''}`}
              >
                <t.icon className="h-6 w-6" />
                {t.label}
              </button>
            ))}
          </div>
        )
      })}

      {(() => {
        const rowNo = ++ri
        return (
          <div className="nx-rise flex flex-col gap-2.5" style={{ animationDelay: `${rowNo * 40}ms` }}>
            <span className="text-[11px] font-bold tracking-[0.12em] text-white/50">VOLUME · LT RT</span>
            <div className="grid grid-cols-3 gap-2.5">
              {volume.map((v, ci) => (
                <button
                  key={v.id}
                  onClick={v.run}
                  className={`flex h-12 items-center justify-center gap-2 rounded-xl bg-white/[0.07] text-sm font-semibold transition-colors hover:bg-white/[0.12] ${
                    isFocus(rowNo, ci) ? ring : ''
                  }`}
                >
                  <v.icon className="h-5 w-5" />
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        )
      })()}

      <div className="flex-1" />

      <div className="flex flex-col gap-2.5">
        {confirm && (
          <span className="text-sm font-semibold">
            {confirm === 'restart' ? 'Restart the PC now?' : 'Shut down the PC now?'}
          </span>
        )}
        {powerRows.map((pr, pi) => (
          <div key={pi} className="flex gap-2">
            {pr.map((p, ci) => (
              <button
                key={p.id}
                onClick={p.run}
                className={`flex h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-colors ${
                  p.id === 'yes' ? 'bg-accent text-white' : 'bg-white/[0.07] hover:bg-white/[0.12]'
                } ${isFocus(firstPowerRow + pi, ci) ? ring : ''}`}
              >
                <p.icon className="h-4 w-4" />
                {p.label}
              </button>
            ))}
          </div>
        ))}
      </div>

      <p className="text-xs text-white/40">
        {mode === 'overlay' ? 'B to go back to the game · Hold PS/Home to close' : 'B or R3 to close'}
      </p>
    </aside>
  )
}
