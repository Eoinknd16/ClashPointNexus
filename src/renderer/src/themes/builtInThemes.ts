import { deriveThemeVars } from '@shared/colorMath'
import type { ThemeDefinition } from '@shared/themeTypes'
import defaultThemeApps from '../assets/defaultTheme/apps.jpg'
import defaultThemeGames from '../assets/defaultTheme/games.jpg'
import defaultThemeHero from '../assets/defaultTheme/hero.jpg'
import defaultThemeTv from '../assets/defaultTheme/tv.jpg'

interface BaseTheme {
  id: string
  name: string
  vars: Record<string, string>
  heroImage?: string
  tileImages?: Record<string, string>
  shell?: string
  noArt?: boolean
}

// Colors are space-separated RGB channels (e.g. "91 140 255"), not hex —
// that's what lets Tailwind's rgb(var(--x) / <alpha-value>) pattern support
// opacity modifiers like bg-surface/95 while still being theme-swappable.
//
// Only the 7 base colors are listed here — --gradient-app-glow,
// --gradient-accent, --shadow-focus, and --shadow-panel are all mechanically
// derived from these via deriveThemeVars (the same function an installed
// theme pack's colors run through), so every built-in theme automatically
// picks up any tweak to that formula instead of needing its derived values
// hand-updated to match every time.
// Twenty-one themes on every Nexus (the eight premium cinema ones further down): Nexus (the default, the new design), Classic, the three Crimsons, their Lite versions
// (no background artwork, just the background colour, so they're quicker) and the five below, the same
// ones the phone and TVs use (github.com/Eoinknd16/ClashPointNexus-Themes). A PC that was on one
// of the old built-ins (Midnight, Crimson, Emerald, Sunset) falls back to Nexus by itself, since
// themeStore only keeps a stored id that still exists.
const BASE_THEMES: BaseTheme[] = [
  {
    // Kept as id "default" so every PC already on the default stays on it.
    id: 'default',
    name: 'Nexus',
    vars: {
      '--color-bg': '5 5 7',
      '--color-surface': '18 18 24',
      '--color-surface-hi': '26 26 34',
      '--color-surface-hover': '34 34 44',
      '--color-accent': '229 9 20',
      '--color-accent-2': '122 92 255',
      '--color-muted': '169 169 178'
    },
    heroImage: defaultThemeHero,
    tileImages: {
      games: defaultThemeGames,
      tv: defaultThemeTv,
      apps: defaultThemeApps
    }
  },
  {
    // Every row on screen at once, like Stremio (and the original Nexus layout).
    id: 'classic',
    name: 'Classic',
    shell: 'rows',
    vars: {
      '--color-bg': '15 13 26',
      '--color-surface': '26 23 41',
      '--color-surface-hi': '36 32 56',
      '--color-surface-hover': '46 41 70',
      '--color-accent': '123 91 245',
      '--color-accent-2': '34 179 101',
      '--color-muted': '168 164 192'
    }
  },
  {
    id: 'crimson-cinema',
    name: 'Crimson Cinema',
    shell: 'cinema',
    vars: {
      '--color-bg': '0 0 0',
      '--color-surface': '20 20 20',
      '--color-surface-hi': '31 31 31',
      '--color-surface-hover': '40 40 40',
      '--color-accent': '229 9 20',
      '--color-accent-2': '178 7 16',
      '--color-muted': '179 179 179'
    }
  },
  {
    id: 'crimson-spotlight',
    name: 'Crimson Spotlight',
    shell: 'cinema-center',
    vars: {
      '--color-bg': '0 0 0',
      '--color-surface': '20 20 20',
      '--color-surface-hi': '31 31 31',
      '--color-surface-hover': '40 40 40',
      '--color-accent': '229 9 20',
      '--color-accent-2': '178 7 16',
      '--color-muted': '179 179 179'
    }
  },
  {
    id: 'crimson-channels',
    name: 'Crimson Channels',
    shell: 'cinema-list',
    vars: {
      '--color-bg': '0 0 0',
      '--color-surface': '20 20 20',
      '--color-surface-hi': '31 31 31',
      '--color-surface-hover': '40 40 40',
      '--color-accent': '229 9 20',
      '--color-accent-2': '178 7 16',
      '--color-muted': '179 179 179'
    }
  },
  {
    id: 'crimson-cinema-lite',
    name: 'Crimson Cinema Lite',
    shell: 'cinema',
    noArt: true,
    vars: {
      '--color-bg': '0 0 0',
      '--color-surface': '20 20 20',
      '--color-surface-hi': '31 31 31',
      '--color-surface-hover': '40 40 40',
      '--color-accent': '229 9 20',
      '--color-accent-2': '178 7 16',
      '--color-muted': '179 179 179'
    }
  },
  {
    id: 'crimson-spotlight-lite',
    name: 'Crimson Spotlight Lite',
    shell: 'cinema-center',
    noArt: true,
    vars: {
      '--color-bg': '0 0 0',
      '--color-surface': '20 20 20',
      '--color-surface-hi': '31 31 31',
      '--color-surface-hover': '40 40 40',
      '--color-accent': '229 9 20',
      '--color-accent-2': '178 7 16',
      '--color-muted': '179 179 179'
    }
  },
  {
    id: 'crimson-channels-lite',
    name: 'Crimson Channels Lite',
    shell: 'cinema-list',
    noArt: true,
    vars: {
      '--color-bg': '0 0 0',
      '--color-surface': '20 20 20',
      '--color-surface-hi': '31 31 31',
      '--color-surface-hover': '40 40 40',
      '--color-accent': '229 9 20',
      '--color-accent-2': '178 7 16',
      '--color-muted': '179 179 179'
    }
  },
  // Premium cinema themes (same as the phone and TVs).
  {
    id: 'premiere',
    name: 'Premiere',
    shell: 'cinema-premiere',
    vars: {
      '--color-bg': '0 0 0',
      '--color-surface': '13 12 10',
      '--color-surface-hi': '23 21 15',
      '--color-surface-hover': '23 21 15',
      '--color-accent': '201 168 106',
      '--color-accent-2': '140 114 64',
      '--color-muted': '168 160 144'
    }
  },
  {
    id: 'obsidian',
    name: 'Obsidian',
    shell: 'cinema-obsidian',
    vars: {
      '--color-bg': '5 5 7',
      '--color-surface': '17 17 22',
      '--color-surface-hi': '26 26 32',
      '--color-surface-hover': '26 26 32',
      '--color-accent': '237 237 242',
      '--color-accent-2': '138 138 255',
      '--color-muted': '166 166 176'
    }
  },
  {
    id: 'velvet',
    name: 'Velvet',
    shell: 'cinema-velvet',
    vars: {
      '--color-bg': '7 1 3',
      '--color-surface': '22 5 9',
      '--color-surface-hi': '34 10 16',
      '--color-surface-hover': '34 10 16',
      '--color-accent': '232 180 160',
      '--color-accent-2': '154 42 60',
      '--color-muted': '184 160 160'
    }
  },
  {
    id: 'scope',
    name: 'Scope',
    shell: 'cinema-scope',
    vars: {
      '--color-bg': '2 4 8',
      '--color-surface': '10 16 24',
      '--color-surface-hi': '16 24 38',
      '--color-surface-hover': '16 24 38',
      '--color-accent': '142 197 255',
      '--color-accent-2': '58 110 168',
      '--color-muted': '143 160 184'
    }
  },
  {
    id: 'marquee',
    name: 'Marquee',
    shell: 'marquee',
    noArt: true,
    vars: {
      '--color-bg': '11 26 20',
      '--color-surface': '16 35 27',
      '--color-surface-hi': '22 48 36',
      '--color-surface-hover': '22 48 36',
      '--color-accent': '216 178 90',
      '--color-accent-2': '47 107 78',
      '--color-muted': '168 160 136'
    }
  },
  {
    id: 'screening-room',
    name: 'Screening Room',
    shell: 'screening',
    noArt: true,
    vars: {
      '--color-bg': '5 2 3',
      '--color-surface': '18 7 8',
      '--color-surface-hi': '28 11 13',
      '--color-surface-hover': '28 11 13',
      '--color-accent': '224 168 106',
      '--color-accent-2': '122 30 38',
      '--color-muted': '168 154 144'
    }
  },
  {
    id: 'collection',
    name: 'Collection',
    shell: 'collection',
    noArt: true,
    vars: {
      '--color-bg': '22 19 15',
      '--color-surface': '32 28 23',
      '--color-surface-hi': '42 37 32',
      '--color-surface-hover': '42 37 32',
      '--color-accent': '179 38 30',
      '--color-accent-2': '237 230 216',
      '--color-muted': '168 159 144'
    }
  },
  {
    id: 'gallery',
    name: 'Gallery',
    shell: 'gallery',
    noArt: true,
    vars: {
      '--color-bg': '11 10 10',
      '--color-surface': '22 20 18',
      '--color-surface-hi': '32 29 26',
      '--color-surface-hover': '32 29 26',
      '--color-accent': '200 176 128',
      '--color-accent-2': '106 90 64',
      '--color-muted': '160 152 136'
    }
  },
  {
    id: 'record-crate',
    shell: 'crate',
    name: 'Record Crate',
    vars: {
      '--color-bg': '26 16 11',
      '--color-surface': '42 26 18',
      '--color-surface-hi': '58 37 26',
      '--color-surface-hover': '73 54 44',
      '--color-accent': '232 194 74',
      '--color-accent-2': '217 83 46',
      '--color-muted': '200 180 150'
    }
  },
  {
    id: 'late-night-guide',
    shell: 'guide',
    name: 'Late Night Guide',
    vars: {
      '--color-bg': '8 27 92',
      '--color-surface': '14 42 122',
      '--color-surface-hi': '20 52 143',
      '--color-surface-hover': '38 68 151',
      '--color-accent': '255 212 59',
      '--color-accent-2': '127 209 255',
      '--color-muted': '169 185 232'
    }
  },
  {
    id: 'holo-deck',
    shell: 'coverflow',
    name: 'Holo Deck',
    vars: {
      '--color-bg': '0 6 12',
      '--color-surface': '3 20 28',
      '--color-surface-hi': '6 32 43',
      '--color-surface-hover': '25 49 59',
      '--color-accent': '0 229 255',
      '--color-accent-2': '124 77 255',
      '--color-muted': '127 169 181'
    }
  },
  {
    id: 'the-weekly',
    shell: 'magazine',
    // The PC draws text in white everywhere, so The Weekly runs as its 'evening edition' here:
    // dark paper with the same red ink, rather than the light page it is on the phone and TVs.
    name: 'The Weekly',
    vars: {
      '--color-bg': '20 18 16',
      '--color-surface': '32 29 26',
      '--color-surface-hi': '44 40 36',
      '--color-surface-hover': '56 51 46',
      '--color-accent': '200 16 46',
      '--color-accent-2': '244 238 226',
      '--color-muted': '176 166 150'
    }
  },
  {
    id: 'constellation',
    shell: 'constellation',
    name: 'Constellation',
    vars: {
      '--color-bg': '4 5 12',
      '--color-surface': '13 21 48',
      '--color-surface-hi': '22 29 58',
      '--color-surface-hover': '40 47 73',
      '--color-accent': '185 180 255',
      '--color-accent-2': '255 212 121',
      '--color-muted': '152 148 191'
    }
  },
]

export const BUILT_IN_THEMES: ThemeDefinition[] = BASE_THEMES.map((theme) => ({
  id: theme.id,
  name: theme.name,
  vars: deriveThemeVars(theme.vars),
  ...(theme.heroImage ? { heroImage: theme.heroImage } : {}),
  ...(theme.tileImages ? { tileImages: theme.tileImages } : {}),
  ...(theme.shell ? { shell: theme.shell } : {}),
  ...(theme.noArt ? { noArt: true } : {})
}))

export const DEFAULT_THEME_ID = 'default'
