import { contextBridge, ipcRenderer } from 'electron'
import type { LauncherApi } from '@shared/api'

const api: LauncherApi = {
  steam: {
    getLibrary: () => ipcRenderer.invoke('steam:getLibrary'),
    launch: (target) => ipcRenderer.invoke('steam:launch', target),
    install: (appId) => ipcRenderer.invoke('steam:install', appId),
    toggleFavorite: (id) => ipcRenderer.invoke('steam:toggleFavorite', id),
    getAchievements: (appId) => ipcRenderer.invoke('steam:getAchievements', appId),
    getAchievementDetails: (appId) => ipcRenderer.invoke('steam:getAchievementDetails', appId),
    getStoreInfo: (appId) => ipcRenderer.invoke('steam:getStoreInfo', appId)
  },
  stremio: {
    getCatalog: (type, catalogId, skip, genre) =>
      ipcRenderer.invoke('stremio:getCatalog', type, catalogId, skip, genre),
    getStreams: (type, id) => ipcRenderer.invoke('stremio:getStreams', type, id),
    getReleaseDate: (type, id) => ipcRenderer.invoke('stremio:getReleaseDate', type, id),
    getExtendedMeta: (type, id) => ipcRenderer.invoke('stremio:getExtendedMeta', type, id),
    getSeriesMeta: (id) => ipcRenderer.invoke('stremio:getSeriesMeta', id),
    getContinueWatching: (type) => ipcRenderer.invoke('stremio:getContinueWatching', type),
    getAddonCatalogs: (type) => ipcRenderer.invoke('stremio:getAddonCatalogs', type),
    search: (type, query) => ipcRenderer.invoke('stremio:search', type, query)
  },
  streaming: {
    getApiKey: () => ipcRenderer.invoke('streaming:getApiKey'),
    setApiKey: (key) => ipcRenderer.invoke('streaming:setApiKey', key),
    getAvailability: (imdbId, type) => ipcRenderer.invoke('streaming:getAvailability', imdbId, type),
    openService: (serviceId, title) => ipcRenderer.invoke('streaming:openService', serviceId, title)
  },
  progress: {
    get: (type, id) => ipcRenderer.invoke('progress:get', type, id),
    save: (entry) => ipcRenderer.invoke('progress:save', entry),
    clear: (type, id) => ipcRenderer.invoke('progress:clear', type, id)
  },
  stremioAccount: {
    get: () => ipcRenderer.invoke('stremioAccount:get'),
    login: (email, password) => ipcRenderer.invoke('stremioAccount:login', email, password),
    logout: () => ipcRenderer.invoke('stremioAccount:logout')
  },
  library: {
    list: () => ipcRenderer.invoke('library:list'),
    has: (type, id) => ipcRenderer.invoke('library:has', type, id),
    add: (entry) => ipcRenderer.invoke('library:add', entry),
    remove: (type, id) => ipcRenderer.invoke('library:remove', type, id)
  },
  settings: {
    getSteam: () => ipcRenderer.invoke('settings:getSteam'),
    setSteam: (settings) => ipcRenderer.invoke('settings:setSteam', settings),
    steamSignIn: () => ipcRenderer.invoke('settings:steamSignIn'),
    getStremio: () => ipcRenderer.invoke('settings:getStremio'),
    setStremioAddons: (streamAddons) => ipcRenderer.invoke('settings:setStremioAddons', streamAddons),
    addStremioAddon: (url) => ipcRenderer.invoke('settings:addStremioAddon', url),
    listCommunityAddons: () => ipcRenderer.invoke('settings:listCommunityAddons'),
    getCustomThemes: () => ipcRenderer.invoke('settings:getCustomThemes'),
    createCustomTheme: (name, seedVars) => ipcRenderer.invoke('settings:createCustomTheme', name, seedVars),
    installTheme: (folderPath) => ipcRenderer.invoke('settings:installTheme', folderPath),
    updateThemeVars: (id, vars) => ipcRenderer.invoke('settings:updateThemeVars', id, vars),
    scanThemesFolder: () => ipcRenderer.invoke('settings:scanThemesFolder'),
    getThemesFolderPath: () => ipcRenderer.invoke('settings:getThemesFolderPath'),
    openThemesFolder: () => ipcRenderer.invoke('settings:openThemesFolder'),
    removeTheme: (id) => ipcRenderer.invoke('settings:removeTheme', id),
    getOmdbApiKey: () => ipcRenderer.invoke('settings:getOmdbApiKey'),
    setOmdbApiKey: (key) => ipcRenderer.invoke('settings:setOmdbApiKey', key),
    listCommunityThemes: () => ipcRenderer.invoke('settings:listCommunityThemes'),
    installCommunityTheme: (folder) => ipcRenderer.invoke('settings:installCommunityTheme', folder),
    prepareThemeSubmission: (id) => ipcRenderer.invoke('settings:prepareThemeSubmission', id),
    getStartup: () => ipcRenderer.invoke('settings:getStartup'),
    setStartupEnabled: (enabled) => ipcRenderer.invoke('settings:setStartupEnabled', enabled),
    getUiScale: () => ipcRenderer.invoke('settings:getUiScale'),
    setUiScale: (scale) => ipcRenderer.invoke('settings:setUiScale', scale)
  },
  player: {
    probeMediaInfo: (url) => ipcRenderer.invoke('player:probeMediaInfo', url)
  },
  subtitles: {
    getTracks: (type, id) => ipcRenderer.invoke('subtitles:getTracks', type, id)
  },
  updater: {
    getStatus: () => ipcRenderer.invoke('updater:getStatus'),
    getVersion: () => ipcRenderer.invoke('updater:getVersion'),
    getChannel: () => ipcRenderer.invoke('updater:getChannel'),
    setChannel: (channel: 'stable' | 'beta') => ipcRenderer.invoke('updater:setChannel', channel),
    check: () => ipcRenderer.invoke('updater:check'),
    quitAndInstall: () => ipcRenderer.invoke('updater:quitAndInstall'),
    onStatus: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, status: Parameters<typeof callback>[0]): void =>
        callback(status)
      ipcRenderer.on('updater:status', listener)
      return () => ipcRenderer.removeListener('updater:status', listener)
    }
  },
  filesystem: {
    listDrives: () => ipcRenderer.invoke('filesystem:listDrives'),
    listDirectory: (dirPath) => ipcRenderer.invoke('filesystem:listDirectory', dirPath),
    getParentPath: (dirPath) => ipcRenderer.invoke('filesystem:getParentPath', dirPath),
    getHomeDirectory: () => ipcRenderer.invoke('filesystem:getHomeDirectory'),
    openPath: (targetPath) => ipcRenderer.invoke('filesystem:openPath', targetPath),
    rename: (targetPath, newName) => ipcRenderer.invoke('filesystem:rename', targetPath, newName),
    delete: (targetPath) => ipcRenderer.invoke('filesystem:delete', targetPath),
    createFolder: (parentDir, name) => ipcRenderer.invoke('filesystem:createFolder', parentDir, name),
    copy: (sourcePath, destDir) => ipcRenderer.invoke('filesystem:copy', sourcePath, destDir),
    move: (sourcePath, destDir) => ipcRenderer.invoke('filesystem:move', sourcePath, destDir)
  },
  power: {
    sleep: () => ipcRenderer.invoke('power:sleep'),
    restart: () => ipcRenderer.invoke('power:restart'),
    shutdown: () => ipcRenderer.invoke('power:shutdown'),
    quitApp: () => ipcRenderer.invoke('power:quitApp')
  },
  weather: {
    get: () => ipcRenderer.invoke('weather:get')
  },
  iptv: {
    getPlaylists: () => ipcRenderer.invoke('iptv:getPlaylists'),
    savePlaylists: (list) => ipcRenderer.invoke('iptv:savePlaylists', list),
    addPlaylist: (p) => ipcRenderer.invoke('iptv:addPlaylist', p),
    getData: (force) => ipcRenderer.invoke('iptv:getData', force)
  },
  home: {
    getContinueSuggestion: () => ipcRenderer.invoke('home:getContinueSuggestion'),
    getLibraryStats: () => ipcRenderer.invoke('home:getLibraryStats'),
    getFeed: () => ipcRenderer.invoke('home:getFeed'),
    getCachedFeed: () => ipcRenderer.invoke('home:getCachedFeed')
  },
  tvHome: {
    getConfig: () => ipcRenderer.invoke('tvHome:getConfig'),
    resolvePage: (pageId) => ipcRenderer.invoke('tvHome:resolvePage', pageId),
    addPage: (name) => ipcRenderer.invoke('tvHome:addPage', name),
    removePage: (pageId) => ipcRenderer.invoke('tvHome:removePage', pageId),
    renamePage: (pageId, name) => ipcRenderer.invoke('tvHome:renamePage', pageId, name),
    setActivePage: (pageId) => ipcRenderer.invoke('tvHome:setActivePage', pageId),
    addBlock: (pageId, block) => ipcRenderer.invoke('tvHome:addBlock', pageId, block),
    removeBlock: (pageId, blockId) => ipcRenderer.invoke('tvHome:removeBlock', pageId, blockId),
    moveBlock: (pageId, blockId, direction) => ipcRenderer.invoke('tvHome:moveBlock', pageId, blockId, direction)
  },
  system: {
    getStats: () => ipcRenderer.invoke('system:getStats'),
    volumeUp: () => ipcRenderer.invoke('system:volumeUp'),
    volumeDown: () => ipcRenderer.invoke('system:volumeDown'),
    toggleMute: () => ipcRenderer.invoke('system:toggleMute')
  },
  logging: {
    reportError: (message) => ipcRenderer.invoke('logging:reportError', message),
    openLogsFolder: () => ipcRenderer.invoke('logging:openLogsFolder')
  },
  globalInput: {
    getMouseModeStatus: () => ipcRenderer.invoke('globalInput:getMouseModeStatus'),
    toggleMouseMode: () => ipcRenderer.invoke('globalInput:toggleMouseMode'),
    getStatus: () => ipcRenderer.invoke('globalInput:getStatus'),
    goToDesktop: () => ipcRenderer.invoke('globalInput:goToDesktop'),
    onStatusChanged: (callback) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        status: Parameters<typeof callback>[0]
      ): void => callback(status)
      ipcRenderer.on('globalInput:statusChanged', listener)
      return () => ipcRenderer.removeListener('globalInput:statusChanged', listener)
    },
    onMouseModeChanged: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, active: boolean): void => callback(active)
      ipcRenderer.on('globalInput:mouseModeChanged', listener)
      return () => ipcRenderer.removeListener('globalInput:mouseModeChanged', listener)
    },
    onOpenQuickMenu: (callback) => {
      const listener = (): void => callback()
      ipcRenderer.on('globalInput:openQuickMenu', listener)
      return () => ipcRenderer.removeListener('globalInput:openQuickMenu', listener)
    },
    onGoHome: (callback) => {
      const listener = (): void => callback()
      ipcRenderer.on('globalInput:goHome', listener)
      return () => ipcRenderer.removeListener('globalInput:goHome', listener)
    }
  },
  controlCenter: {
    returnToNexus: () => ipcRenderer.invoke('controlCenter:returnToNexus'),
    close: () => ipcRenderer.invoke('controlCenter:close')
  },
  apps: {
    list: () => ipcRenderer.invoke('apps:list'),
    add: (name, executablePath, args) => ipcRenderer.invoke('apps:add', name, executablePath, args),
    remove: (id) => ipcRenderer.invoke('apps:remove', id),
    toggleFavorite: (id) => ipcRenderer.invoke('apps:toggleFavorite', id),
    launch: (executablePath, args) => ipcRenderer.invoke('apps:launch', executablePath, args)
  },
  remote: {
    getPairingInfo: () => ipcRenderer.invoke('remote:getPairingInfo'),
    newPairingCode: () => ipcRenderer.invoke('remote:newPairingCode'),
    revokeDevice: (id) => ipcRenderer.invoke('remote:revokeDevice', id),
    reportScreen: (screen) => ipcRenderer.send('remote:reportScreen', screen),
    respondPair: (id, approve) => ipcRenderer.invoke('remote:respondPair', id, approve),
    getWolStatus: () => ipcRenderer.invoke('wol:getStatus'),
    runWolSetup: () => ipcRenderer.invoke('wol:runSetup'),
    onPairRequest: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, request: Parameters<typeof callback>[0]): void => callback(request)
      ipcRenderer.on('remote:pairRequest', listener)
      return () => ipcRenderer.removeListener('remote:pairRequest', listener)
    },
    onNav: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, action: Parameters<typeof callback>[0]): void => callback(action)
      ipcRenderer.on('remote:nav', listener)
      return () => ipcRenderer.removeListener('remote:nav', listener)
    },
    onScreen: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, screen: Parameters<typeof callback>[0]): void => callback(screen)
      ipcRenderer.on('remote:screen', listener)
      return () => ipcRenderer.removeListener('remote:screen', listener)
    },
    onOpenUrl: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, url: string): void => callback(url)
      ipcRenderer.on('remote:openUrl', listener)
      return () => ipcRenderer.removeListener('remote:openUrl', listener)
    },
    onCast: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, payload: Parameters<typeof callback>[0]): void => callback(payload)
      ipcRenderer.on('remote:cast', listener)
      return () => ipcRenderer.removeListener('remote:cast', listener)
    },
    onDevicesChanged: (callback) => {
      const listener = (): void => callback()
      ipcRenderer.on('remote:devicesChanged', listener)
      return () => ipcRenderer.removeListener('remote:devicesChanged', listener)
    }
  },
  plugins: {
    listCommunity: () => ipcRenderer.invoke('plugins:listCommunity'),
    listInstalled: () => ipcRenderer.invoke('plugins:listInstalled'),
    install: (folder) => ipcRenderer.invoke('plugins:install', folder),
    uninstall: (id) => ipcRenderer.invoke('plugins:uninstall', id),
    prepareLaunch: (id) => ipcRenderer.invoke('plugins:prepareLaunch', id)
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-expect-error non-isolated fallback
  window.api = api
}
