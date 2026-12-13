import { ipcMain } from 'electron'
import type { IptvPlaylist } from '@shared/iptvTypes'
import { addPlaylist, getIptvData, getPlaylists, savePlaylists } from './service'

export function registerIptvIpc(): void {
  ipcMain.handle('iptv:getPlaylists', () => getPlaylists())
  ipcMain.handle('iptv:savePlaylists', (_e, list: IptvPlaylist[]) => savePlaylists(list))
  ipcMain.handle('iptv:addPlaylist', (_e, p: Partial<IptvPlaylist> & { url: string }) => addPlaylist(p))
  ipcMain.handle('iptv:getData', (_e, force?: boolean) => getIptvData(!!force))
}
