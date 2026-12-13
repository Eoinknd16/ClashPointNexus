import { useEffect, useRef } from 'react'
import { GuidePanel } from '../components/GuidePanel'
import type { NavAction } from '../input/navBus'
import { useGamepadNav } from '../input/useGamepadNav'
import { useKeyboardNav } from '../input/useKeyboardNav'
import { useNavListener } from '../input/useNavListener'
import { setMouseModeActive } from '../input/mouseModeState'
import { useThemeStore } from '../state/themeStore'


/**
 * The root component for the Control Center window (a genuinely separate
 * always-on-top BrowserWindow, see main/controlCenter/window.ts) — reached
 * by holding PS/Home, distinct from the Quick Menu (which lives inside the
 * main Nexus window and requires switching to it first). Mounted instead of
 * <App/> when the page loads with ?view=controlcenter (see main.tsx), so it
 * has its own gamepad/keyboard nav wiring rather than going through the
 * normal screen system at all.
 */
export function ControlCenterOverlay(): JSX.Element {
  const navRef = useRef<((action: NavAction) => void) | null>(null)
  const initTheme = useThemeStore((s) => s.init)

  useGamepadNav()
  useKeyboardNav()

  useEffect(() => {
    void initTheme()
  }, [initTheme])

  // Same reasoning as App.tsx: useGamepadNav suppresses in-app nav emission
  // while Mouse Mode is active, so this window's own copy of that flag has
  // to be kept live too, not just the label below.
  useEffect(() => {
    window.api.globalInput
      .getMouseModeStatus()
      .then(setMouseModeActive)
      .catch(() => {})
    return window.api.globalInput.onMouseModeChanged(setMouseModeActive)
  }, [])

  useNavListener((action) => navRef.current?.(action))

  return (
    <div className="flex h-screen w-screen justify-end">
      <GuidePanel
        mode="overlay"
        navRef={navRef}
        actions={{
          close: () => void window.api.controlCenter.close(),
          goHome: () => void window.api.controlCenter.returnToNexus(),
          returnToNexus: () => void window.api.controlCenter.returnToNexus()
        }}
      />
    </div>
  )
}
