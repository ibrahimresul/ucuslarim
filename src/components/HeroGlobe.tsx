import { useEffect, useRef } from 'react'
import { renderEmblem } from '../lib/render'
import type { Scene } from '../lib/timeline'
import type { World } from '../lib/world'

const SIZE = 340

/** Mobilde sahne kapalıyken başlığın arkasından doğan küre; eklenen rotalar burada da görünür. */
export function HeroGlobe({ scene, world }: { scene: Scene; world: World | null }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = canvas.current
    if (!c || !world) return
    const narrow = matchMedia('(max-width: 860px)')
    const draw = () => {
      if (!narrow.matches) return
      c.width = c.height = Math.round(SIZE * Math.min(3, devicePixelRatio))
      renderEmblem(c.getContext('2d')!, scene, world, c.width)
    }
    draw()
    narrow.addEventListener('change', draw)
    return () => narrow.removeEventListener('change', draw)
  }, [scene, world])
  return <canvas ref={canvas} className="hero-globe" aria-hidden="true" />
}
