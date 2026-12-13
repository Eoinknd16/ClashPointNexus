/** One M3U playlist the user added (Settings › Live TV, or the Live TV screen). */
export interface IptvPlaylist {
  name: string
  url: string
  /** XMLTV guide link; when empty the playlist's own url-tvg / x-tvg-url is used. */
  epg?: string
  /** Groups to bring in; null means every group. */
  groups: string[] | null
  /** Channels left out by hand ("group\u0001name"). */
  hidden: string[]
}

export interface IptvChannel {
  /** Stable per channel: playlist index + group + name. */
  key: string
  num: number
  name: string
  group: string
  logo: string | null
  url: string
  tvgId: string | null
}

export interface IptvProgramme {
  /** Start and end, epoch ms. */
  s: number
  e: number
  title: string
  desc: string
}

export interface IptvData {
  channels: IptvChannel[]
  /** By channel key, from 1h ago to ~8h ahead. */
  guide: Record<string, IptvProgramme[]>
  /** Every group in the playlists (for the channel picker), with how many channels each has. */
  groups: Array<{ name: string; count: number; on: boolean }>
  error: string | null
}
