import { useState, type MouseEvent } from 'react'
import { motion } from 'framer-motion'
import { ChevronRight, Star, type LucideIcon } from 'lucide-react'
import { useCardMotion } from '../themes/useCardMotion'

export interface CardItem {
  id: string
  title: string
  subtitle?: string
  appId?: number
  imageUrl?: string
  /** Tried in order, after imageUrl, before giving up to the icon fallback —
   * e.g. Steam has several differently-named CDN assets per app, and not
   * every one of them exists for every appId. */
  imageFallbacks?: string[]
  /** Shown as a large watermark when there's no working image — home tiles
   * use this instead of real artwork (which doesn't exist for "Games"/
   * "Settings"/etc.), and it's also the last resort for any card whose
   * poster/box-art never loads, so nothing ever renders as a blank tile. */
  icon?: LucideIcon
  /** Tailwind gradient-direction class (e.g. "bg-gradient-to-br"), varied per
   * tile so a row of icon cards doesn't look identical — always blended with
   * the theme's own accent color, never a hardcoded one, so it still matches
   * whatever custom theme the user has picked. */
  gradientDirection?: string
  favorite?: boolean
  /** When set, the favorite star becomes a real clickable toggle instead of
   * just a static badge — Library's "Favorite Games" row is the one place
   * this was previously impossible to do with a mouse at all (no detail
   * panel there to fall back to, unlike Apps/Games/TV, which already expose
   * a favorite toggle inside their own detail panels). Left unset everywhere
   * else, which keeps the star exactly as it always was: a plain indicator. */
  onToggleFavorite?: (event: MouseEvent) => void
  /** Two explicit CSS colors for the icon-fallback background, overriding the
   * theme accent entirely — Home's app tiles use this so each one gets its
   * own distinct identity color instead of every tile looking like the same
   * theme-tinted gradient. Everything else (Games/TV/Apps grids) leaves this
   * unset and keeps deriving from the active theme as before. */
  iconColors?: [string, string]
}

interface FocusableCardProps {
  item: CardItem
  focused: boolean
  size?: 'default' | 'large'
  /** Ignored when size="large", which always uses a chunkier landscape ratio for home tiles. */
  aspect?: 'landscape' | 'portrait'
  /** Mouse support — selecting a card by click acts the same as focus+confirm. */
  onClick?: () => void
  /** Small "open this" affordance in the corner — Home's app tiles only. */
  showChevron?: boolean
}

// Always fills its CSS Grid track (w-full) rather than a fixed pixel size —
// a fixed size overflows its cell (and overlaps neighbors) whenever the
// container is narrower than columns * size, e.g. a smaller window or an
// extra tile added to a fixed-count row.
export const ASPECT_CLASSES = {
  landscape: 'aspect-[2/1]',
  portrait: 'aspect-[2/3]',
  large: 'aspect-[3/2]'
}

const TITLE_SIZE_CLASSES = {
  default: 'text-lg',
  large: 'text-2xl'
}

/** Same image-cascade + icon-fallback as FocusableCard, without the focus/
 * motion behavior — for static preview boxes (detail panels) that show one
 * item's art but aren't themselves a focusable grid card. */
export function CardArt({ item, className }: { item: CardItem; className?: string }): JSX.Element {
  const [candidateIndex, setCandidateIndex] = useState(0)
  const candidates = item.imageUrl ? [item.imageUrl, ...(item.imageFallbacks ?? [])] : []
  const currentUrl = candidates[candidateIndex]
  const showImage = Boolean(currentUrl)
  const showIcon = !showImage && Boolean(item.icon)
  const Icon = item.icon

  return (
    <div className={`relative overflow-hidden ${className ?? ''}`}>
      {showImage && (
        <img
          src={currentUrl}
          onError={() => setCandidateIndex((i) => i + 1)}
          alt=""
          className="h-full w-full object-cover"
        />
      )}
      {showIcon && Icon && (
        <div
          className={`flex h-full w-full items-center justify-center ${
            item.iconColors ? '' : `${item.gradientDirection ?? 'bg-gradient-to-br'} from-accent/25 via-surface to-surface`
          }`}
          style={
            item.iconColors
              ? { background: `linear-gradient(135deg, ${item.iconColors[0]}, ${item.iconColors[1]})` }
              : undefined
          }
        >
          <Icon className="h-16 w-16 opacity-40" strokeWidth={1.5} />
        </div>
      )}
    </div>
  )
}

export function FocusableCard({
  item,
  focused,
  size = 'default',
  aspect = 'landscape',
  onClick,
  showChevron = false
}: FocusableCardProps): JSX.Element {
  const [candidateIndex, setCandidateIndex] = useState(0)
  const candidates = item.imageUrl ? [item.imageUrl, ...(item.imageFallbacks ?? [])] : []
  const currentUrl = candidates[candidateIndex]
  const showImage = Boolean(currentUrl)
  const showIcon = !showImage && Boolean(item.icon)
  const Icon = item.icon
  const aspectClass = size === 'large' ? ASPECT_CLASSES.large : ASPECT_CLASSES[aspect]
  const cardMotion = useCardMotion()

  return (
    <motion.div
      onClick={onClick}
      animate={{ scale: focused ? cardMotion.scaleFocus : 1, y: focused ? -cardMotion.lift : 0 }}
      whileTap={{ scale: focused ? cardMotion.scaleFocus * 0.97 : cardMotion.tapScale }}
      transition={{ type: 'spring', stiffness: cardMotion.stiffness, damping: cardMotion.damping }}
      style={{
        boxShadow: focused
          ? '0 0 0 3px #fff, 0 24px 60px -12px rgb(var(--color-accent) / 0.55), 0 10px 24px rgba(0,0,0,0.5)'
          : '0 10px 24px -12px rgba(0,0,0,0.6)'
      }}
      className={`relative flex w-full ${aspectClass} shrink-0 flex-col justify-end overflow-hidden rounded-card ring-1 transition-shadow duration-200 ${
        onClick ? 'cursor-pointer' : ''
      } ${
        focused ? 'z-20 ring-0' : 'z-0 ring-white/10'
      } ${showImage || showIcon ? 'bg-surface' : focused ? 'bg-surface-hi' : 'bg-surface'}`}
    >
      {showImage && (
        <>
          <img
            src={currentUrl}
            onError={() => setCandidateIndex((i) => i + 1)}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
        </>
      )}
      {showIcon && Icon && (
        <div
          className={`absolute inset-0 transition-opacity ${
            item.iconColors ? '' : `${item.gradientDirection ?? 'bg-gradient-to-br'} from-accent/25 via-surface to-surface`
          } ${focused ? 'opacity-100' : 'opacity-80'}`}
          style={
            item.iconColors
              ? { background: `linear-gradient(135deg, ${item.iconColors[0]}, ${item.iconColors[1]})` }
              : undefined
          }
        >
          <Icon
            className="absolute -bottom-4 -right-4 h-24 w-24 opacity-25"
            strokeWidth={1.25}
          />
        </div>
      )}
      {item.favorite &&
        (item.onToggleFavorite ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              item.onToggleFavorite?.(event)
            }}
            aria-label="Remove favorite"
            className="absolute right-3 top-3 z-10 rounded-full p-0.5 transition-transform hover:scale-110"
          >
            <Star className="h-5 w-5 text-yellow-400 drop-shadow" fill="currentColor" />
          </button>
        ) : (
          <Star
            className="absolute right-3 top-3 z-10 h-5 w-5 text-yellow-400 drop-shadow"
            fill="currentColor"
          />
        ))}
      {showChevron && (
        // No backdrop-blur — Home renders one of these per tile (7 at once),
        // and backdrop-filter is one of the most expensive things a browser
        // can composite; stacked that many times, it was the real cause of
        // the D-pad tile navigation feeling laggy. A plain, slightly more
        // opaque fill reads almost identically at this size without forcing
        // a real-time blur sample behind every single tile on every repaint.
        <span className="absolute right-3 top-3 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white/80">
          <ChevronRight className="h-4 w-4" />
        </span>
      )}
      <div className="relative p-4">
        <span className={`block font-semibold leading-tight ${TITLE_SIZE_CLASSES[size]}`}>
          {item.title}
        </span>
        {item.subtitle && <span className="block text-sm text-muted">{item.subtitle}</span>}
      </div>
    </motion.div>
  )
}
