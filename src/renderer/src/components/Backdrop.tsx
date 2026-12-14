import { memo, useEffect, useRef, useState } from 'react'
import { useThemeStore } from '../state/themeStore'

/**
 * Full-screen art that cross-fades and slowly drifts. A new picture is only
 * swapped in once it has loaded and focus has rested on it for a moment, so
 * flicking along a row doesn't start a download per card.
 */
export const Backdrop = memo(function Backdrop({ url: wanted }: { url: string | null }): JSX.Element {
  // Lite themes never load artwork: just the theme's background colour.
  const noArt = useThemeStore((st) => !!st.allThemes.find((t) => t.id === st.themeId)?.noArt)
  const url = noArt ? null : wanted
  const [layers, setLayers] = useState<Array<{ id: number; url: string }>>([])
  const nextId = useRef(0)

  useEffect(() => {
    if (!url) return
    let cancelled = false
    const timer = setTimeout(() => {
      const img = new Image()
      img.onload = () => {
        if (cancelled) return
        const id = ++nextId.current
        setLayers((ls) => [...ls.slice(-1), { id, url }])
        setTimeout(() => setLayers((ls) => ls.filter((l) => l.id >= id)), 1000)
      }
      img.src = url
    }, 220)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [url])

  if (noArt) return <div aria-hidden className="absolute inset-0" style={{ background: 'rgb(var(--color-bg))' }} />

  return (
    <div aria-hidden className="absolute inset-0">
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(1100px 700px at 78% 25%, rgb(var(--color-accent) / 0.35), transparent 62%), radial-gradient(800px 600px at 95% 80%, rgb(var(--color-accent-2) / 0.25), transparent 70%), #050507'
        }}
      />
      {layers.map((l) => (
        <div key={l.id} className="nx-backdrop-layer" style={{ backgroundImage: `url("${l.url}")` }} />
      ))}
      <div className="nx-sheen absolute -top-1/3 left-0 h-[170%] w-64 bg-gradient-to-r from-transparent via-white/[0.05] to-transparent" />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(5,5,7,0.96) 0%, rgba(5,5,7,0.7) 36%, rgba(5,5,7,0) 70%), linear-gradient(0deg, #050507 0%, rgba(5,5,7,0.88) 30%, rgba(5,5,7,0) 60%), linear-gradient(180deg, rgba(5,5,7,0.65) 0%, rgba(5,5,7,0) 20%)'
        }}
      />
    </div>
  )
})

