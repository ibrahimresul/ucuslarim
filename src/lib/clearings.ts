// Bulutlu temada kalkış, varış ve uçağın çevresinde açılan boşluklar. Yalnızca t'ye bağlıdır.
import { planeProgress, segmentAt, smooth, type LonLat, type Scene } from './timeline'

/** power: 0 bulutlara dokunmaz, 1 tamamen açar. */
export interface Clearing { at: LonLat; power: number }

/** Sırasıyla kalkış, varış, uçak. Güçler yumuşak değişir; boşluklar birden açılıp kapanmaz. */
export function clearingsAt(scene: Scene, t: number): Clearing[] {
  const found = segmentAt(scene, t)
  if (!found) return []
  const { seg, p } = found
  const leg = scene.legs[seg.leg]!
  const from: LonLat = [leg.from.lon, leg.from.lat], to: LonLat = [leg.to.lon, leg.to.lat]
  switch (seg.kind) {
    case 'intro': return [{ at: from, power: smooth((p - 0.3) / 0.6) }]
    case 'fly': return [{ at: from, power: 1 }, { at: to, power: smooth(p / 0.35) }, { at: leg.path(planeProgress(p)), power: 1 }]
    case 'hold': return [{ at: from, power: 1 - smooth(p) }, { at: to, power: 1 }]
    case 'jump': {
      const prev = scene.legs[seg.leg - 1]!.to
      return [{ at: [prev.lon, prev.lat], power: 1 - smooth(p / 0.6) }, { at: from, power: smooth((p - 0.4) / 0.6) }]
    }
    case 'outro': return [{ at: to, power: 1 - smooth(p / 0.4) }]
  }
}
