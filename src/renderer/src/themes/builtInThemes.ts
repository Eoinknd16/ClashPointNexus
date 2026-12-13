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
// Six themes on every Nexus: Nexus (the default, the new design) plus the five below, the same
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
    id: 'record-crate',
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
  ...(theme.tileImages ? { tileImages: theme.tileImages } : {})
}))

export const DEFAULT_THEME_ID = 'default'
