import type { ReactNode } from 'react'
import { SystemBar, type Section } from './SystemBar'
import { Backdrop } from './Backdrop'
import { emitNav } from '../input/navBus'
import { useNavigationStore, type ScreenId } from '../state/navigationStore'
import { useThemeStore } from '../state/themeStore'

/**
 * The frame every section sits in: the same dark backdrop with the theme's
 * glow, the system bar on top (tabs, search, settings, clock -- all
 * clickable), and the section's own content below it, sliding in on open.
 * Controller users switch sections from Home (LB/RB) or the Guide; inside a
 * section, LB/RB stay with the section (TV tabs, Games filters, ...).
 */
export function SectionShell({
  active,
  children,
  padded = true,
  backdrop
}: {
  active: ScreenId
  children: ReactNode
  /** False for edge-to-edge content (the browser). */
  padded?: boolean
  /** Full-screen art behind the section (a title page), cross-fading like Home. */
  backdrop?: string | null
}): JSX.Element {
  const goTo = useNavigationStore((s) => s.goTo)
  const goHome = useNavigationStore((s) => s.goHome)
  // Lite themes: plain background colour, no glow, no artwork.
  const noArt = useThemeStore((st) => !!st.allThemes.find((t) => t.id === st.themeId)?.noArt)

  function pick(s: Section): void {
    if (s.id === 'home') goHome()
    else if (s.id !== active) goTo(s.id)
  }

  return (
    <div
      className={`relative flex h-screen w-screen flex-col overflow-hidden text-white ${noArt ? '' : 'bg-[#050507]'}`}
      style={noArt ? { background: 'rgb(var(--color-bg))' } : undefined}
    >
      {backdrop !== undefined && !noArt && <Backdrop url={backdrop} />}
      {!noArt && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(1100px 650px at 85% -10%, rgb(var(--color-accent) / 0.22), transparent 62%), radial-gradient(900px 600px at -10% 110%, rgb(var(--color-accent-2) / 0.16), transparent 65%)'
          }}
        />
      )}
      <SystemBar
        active={active}
        focusedTab={null}
        focusedExtra={null}
        onPick={pick}
        onSearch={() => {
          if (active !== 'tv') goTo('tv')
          setTimeout(() => emitNav('search'), active === 'tv' ? 0 : 350)
        }}
        onSettings={() => goTo('settings')}
      />
      <div key={active} className={`nx-rise relative z-10 min-h-0 flex-1 ${padded ? 'px-14 pb-8 pt-6' : 'pt-4'}`}>
        {children}
      </div>
    </div>
  )
}
