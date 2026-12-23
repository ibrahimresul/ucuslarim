import { useCallback, useEffect, useState } from 'react'
import { FONT } from './lib/render'
import { loadWorld, type World } from './lib/world'

export interface Assets { world: World | null; fontReady: boolean; mapError: boolean; retry: () => void }

/** Çizimin ihtiyaç duyduğu harita ve yazı tipi. */
export function useAssets(): Assets {
  const [world, setWorld] = useState<World | null>(null)
  const [fontReady, setFontReady] = useState(false)
  const [mapError, setMapError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    setMapError(false)
    loadWorld().then((w) => alive && setWorld(w), () => alive && setMapError(true))
    return () => { alive = false }
  }, [attempt])

  useEffect(() => {
    // Canvas fontu kendiliğinden indirmez; Türkçe harfler ayrı dosyada olduğu için örnek metin şart.
    Promise.all([400, 500, 700, 800].map((w) => document.fonts.load(`${w} 40px ${FONT}`, 'AZaz09İıŞşĞğ')))
      .catch(() => undefined)
      .then(() => setFontReady(true))
  }, [])

  return { world, fontReady, mapError, retry: useCallback(() => setAttempt((n) => n + 1), []) }
}
