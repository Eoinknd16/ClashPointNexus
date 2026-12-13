import { useRef, useState } from 'react'
import { useNavListener, useExclusiveNavListener } from '../input/useNavListener'
import type { NavAction } from '../input/navBus'
import { useNavigationStore } from '../state/navigationStore'
import { GuidePanel } from './GuidePanel'

/**
 * The Guide inside the Nexus window, reachable from any screen (R3 /
 * right-stick click, Q on a keyboard, or the L1+R1+Options combo from
 * outside). While it's open it takes all controller input, so the screen
 * underneath doesn't also react. The overlay over a running game (hold
 * PS/Home) shows the same panel -- see ControlCenterOverlay.tsx.
 */
export function QuickMenu(): JSX.Element | null {
  const [open, setOpen] = useState(false)
  const goTo = useNavigationStore((s) => s.goTo)
  const goHome = useNavigationStore((s) => s.goHome)
  const navRef = useRef<((action: NavAction) => void) | null>(null)

  useNavListener((action) => {
    if (action === 'quickMenu' && !open) setOpen(true)
  })

  useExclusiveNavListener((action) => navRef.current?.(action), open)

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/55"
        style={{ animation: 'nx-fade-in 0.3s ease both' }}
        onClick={() => setOpen(false)}
      />
      <div className="relative h-full">
        <GuidePanel
          mode="app"
          navRef={navRef}
          actions={{
            close: () => setOpen(false),
            goHome,
            openSettings: () => goTo('settings'),
            openGames: () => goTo('games')
          }}
        />
      </div>
    </div>
  )
}
