import { app, BrowserWindow, powerSaveBlocker, screen } from 'electron'
import { join } from 'path'
import { registerAppsIpc } from './apps/ipc'
import { registerControlCenterIpc, returnToNexus } from './controlCenter/ipc'
import { toggleControlCenter } from './controlCenter/window'
import { registerFilesystemIpc } from './filesystem/ipc'
import { startFocusGuardian } from './globalInput/focusGuardian'
import { goToDesktop, registerGlobalInputIpc } from './globalInput/ipc'
import {
  setControlCenterComboHandler,
  setPsClickHandler,
  setQuickMenuComboHandler,
  setShowDesktopComboHandler,
  startGlobalInputWatcher,
  stopGlobalInputWatcher
} from './globalInput/service'
import { registerHomeIpc } from './home/ipc'
import { registerIptvIpc } from './iptv/ipc'
import { registerLibraryIpc } from './library/ipc'
import { registerLoggingIpc } from './logging/ipc'
import { appendLog, logSessionStart } from './logging/service'
import { registerPlayerIpc } from './player/ipc'
import { startTranscodeProxy, stopTranscodeProxy } from './player/transcodeProxy'
import { registerArcadeTrustedIpc } from './plugins/arcadeIpc'
import { registerPluginsIpc } from './plugins/ipc'
import { registerPowerIpc } from './power/ipc'
import { registerProgressIpc } from './progress/ipc'
import { registerRemoteIpc } from './remote/ipc'
import { stopRemoteServer } from './remote/server'
import { registerSettingsIpc } from './settings/ipc'
import { scanThemesDropFolder } from './settings/themeInstall'
import { getUiScale } from './settings/uiScale'
import { registerSteamIpc } from './steam/ipc'
import { registerStreamingIpc } from './streaming/ipc'
import { registerStremioIpc } from './stremio/ipc'
import { stopStremioServer } from './stremio/server'
import { registerSubtitlesIpc } from './subtitles/ipc'
import { registerSystemIpc } from './system/ipc'
import { registerTvHomeIpc } from './tvHome/ipc'
import { initAutoUpdater, registerUpdaterIpc } from './updater'
import { markBoot, startBootMonitor } from './perf/bootMonitor'
import { registerWeatherIpc } from './weather/ipc'

const isDev = !app.isPackaged

// See startDeferredBackgroundWork below.
const DEFERRED_STARTUP_DELAY_MS = 4000
const DEFERRED_STARTUP_FALLBACK_MS = 15000

// Registered at module load, before app.whenReady() — the earliest point
// anything here could possibly throw. A true uncaught exception is already
// an unrecoverable/undefined state (Node's own default is to crash), so
// this logs it and exits the same way it always would have, just with a
// record left behind; an unhandled rejection is logged only, not fatal —
// Electron's own default for one of these in the main process doesn't
// crash the app either, and this codebase already wraps most async work in
// its own .catch(), so something reaching this far is worth knowing about
// without turning a single unanticipated rejection into a full app crash.
process.on('uncaughtException', (error) => {
  appendLog('error', `[main] Uncaught exception: ${error.stack ?? error.message}`)
  process.exit(1)
})
process.on('unhandledRejection', (reason) => {
  const detail = reason instanceof Error ? (reason.stack ?? reason.message) : String(reason)
  appendLog('error', `[main] Unhandled rejection: ${detail}`)
})

function createWindow(): BrowserWindow {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize

  const mainWindow = new BrowserWindow({
    width: isDev ? 1280 : width,
    height: isDev ? 800 : height,
    fullscreen: !isDev,
    autoHideMenuBar: true,
    frame: isDev,
    backgroundColor: '#0b0b0f',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      // Only for the Browse screen's <webview> — the guest page it loads runs
      // in its own separate, isolated renderer process with no Node/Electron
      // access, same as any ordinary browser tab.
      webviewTag: true
    }
  })

  mainWindow.once('ready-to-show', () => {
    markBoot('window shown')
    mainWindow.show()
    if (isDev) mainWindow.webContents.openDevTools({ mode: 'detach' })
  })

  // A UI Scale setting (Settings > App), for a TV/couch-viewing-distance
  // display where the default size renders too small/large — a browser
  // zoom on the whole renderer rather than resizing the actual window,
  // which stays fullscreen at the display's real resolution either way.
  // Zoom can reset on navigation in Chromium (it's tracked per origin), so
  // this re-applies on did-finish-load too, not just once up front.
  const uiScale = getUiScale()
  mainWindow.webContents.setZoomFactor(uiScale)
  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.webContents.setZoomFactor(uiScale)
  })

  // Dev-only escape hatch: kiosk builds have no frame/menu, so Escape
  // is the only way out while iterating locally.
  mainWindow.webContents.on('before-input-event', (_event, input) => {
    if (isDev && input.key === 'Escape' && input.type === 'keyDown') {
      mainWindow.close()
    }
    // F12 opens DevTools in packaged builds too — otherwise a crash report
    // that isn't caught by anything the renderer itself surfaces (the
    // CrashToast, an error boundary) has no way to actually get looked at,
    // since a packaged build has no console visible by default.
    if (input.key === 'F12' && input.type === 'keyDown') {
      mainWindow.webContents.toggleDevTools()
    }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

app.whenReady().then(async () => {
  logSessionStart()
  startBootMonitor()
  markBoot('app ready')
  registerLoggingIpc()
  registerStremioIpc()
  registerStreamingIpc()
  registerPlayerIpc()
  registerSubtitlesIpc()
  registerProgressIpc()
  registerLibraryIpc()
  registerUpdaterIpc()
  registerFilesystemIpc()
  registerPowerIpc()
  registerWeatherIpc()
  registerHomeIpc()
  registerIptvIpc()
  registerSystemIpc()
  registerPluginsIpc()
  registerTvHomeIpc()
  startTranscodeProxy()

  // Windows' own idle/power-throttling detection runs off real mouse/
  // keyboard HID activity — a controller's input via the Gamepad API
  // doesn't reset that timer the same way, so a controller-only session
  // can look idle to Windows (and get throttled: reduced GPU/compositor
  // priority) while the user is actively navigating with a gamepad the
  // whole time. Nexus is meant to behave like a console's own shell, not
  // a background desktop app, so it holds this for its entire run rather
  // than toggling it — there's no legitimate "let the system throttle us"
  // moment while Nexus itself is what's on screen.
  powerSaveBlocker.start('prevent-display-sleep')

  // Picks up any theme pack folders dropped into the Themes folder since
  // last launch, before the window (and the renderer's first
  // getCustomThemes call) even exists — see scanThemesDropFolder's own docs
  // for why re-scanning an already-installed pack is always a no-op.
  await scanThemesDropFolder().catch(() => {})

  const mainWindow = createWindow()
  registerSettingsIpc(mainWindow)
  registerGlobalInputIpc(mainWindow)
  registerControlCenterIpc(mainWindow)
  // Both need mainWindow — a launched game/app hides it for the session and
  // restores it on exit (see gameSession/service.ts).
  registerSteamIpc(mainWindow)
  registerAppsIpc(mainWindow)
  registerArcadeTrustedIpc(mainWindow)
  registerRemoteIpc(mainWindow)

  // Heavy background start-up work, held until the first screen has had a
  // few seconds to paint and settle. Both used to start in the same tick as
  // the window itself: the global-input helper is a PowerShell process whose
  // Add-Type compiles a C# block (csc.exe) and loads WinRT types on every
  // launch -- seconds of full-core CPU, all landing exactly while Home is
  // doing its first render and first round of fetches -- and the updater
  // does a network check + manifest parse on the main process. Nothing on
  // the first screen needs either. The one visible cost: the PS button and
  // the L1+R1 combos start working a few seconds after launch, not instantly.
  const startDeferredBackgroundWork = (): void => {
    if (!isDev) initAutoUpdater()

    // Gated to packaged builds only — the whole point is reaching Nexus from
    // outside the app (another game, the desktop), which isn't a meaningful
    // scenario to exercise from a dev-mode window, and losing mouse control to
    // a hair-trigger bug while iterating on this exact code would be a bad time.
    if (!isDev) {
      setQuickMenuComboHandler(() => {
        if (mainWindow.isDestroyed()) return
        // restore() first — plain show() doesn't reliably un-minimize on
        // Windows, which matters now that a game session (gameSession/
        // service.ts) can leave Nexus minimized while it's running.
        mainWindow.restore()
        mainWindow.show()
        mainWindow.focus()
        mainWindow.webContents.send('globalInput:openQuickMenu')
      })
      setShowDesktopComboHandler(() => goToDesktop(mainWindow))
      // PS/Home button: a quick click just brings Nexus back to the foreground
      // (same as before, minus the Quick Menu popup — that combo still opens
      // it via L1+R1+Options above); holding it opens the separate always-on-
      // top Control Center window instead, which doesn't require switching
      // away from whatever's running underneath.
      setPsClickHandler(() => returnToNexus(mainWindow))
      setControlCenterComboHandler(() => toggleControlCenter())
      startGlobalInputWatcher()
    }
    markBoot('deferred background work started')
  }
  let deferredStarted = false
  const startDeferredOnce = (): void => {
    if (deferredStarted) return
    deferredStarted = true
    startDeferredBackgroundWork()
  }
  mainWindow.webContents.once('did-finish-load', () => {
    markBoot('renderer loaded')
    setTimeout(startDeferredOnce, DEFERRED_STARTUP_DELAY_MS)
  })
  // Safety net: never leave global input off just because did-finish-load
  // didn't fire (a renderer crash on first load, say).
  setTimeout(startDeferredOnce, DEFERRED_STARTUP_FALLBACK_MS)

  // Also packaged-only (see focusGuardian.ts's own guard) — reclaims
  // foreground focus if something else takes it (a startup app's own
  // update/login popup, most commonly) and none of the legitimate "the user
  // meant this" states apply.
  const stopFocusGuardian = startFocusGuardian(mainWindow)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })

  app.on('will-quit', () => {
    stopStremioServer()
    stopRemoteServer()
    stopTranscodeProxy()
    stopGlobalInputWatcher()
    stopFocusGuardian()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
