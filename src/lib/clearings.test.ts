import { geoDistance } from 'd3-geo'
import { describe, expect, it } from 'vitest'
import { clearingsAt } from './clearings'
import { makeFlight } from './flights'
import { createScene, planeProgress, segmentAt, type LonLat } from './timeline'

const s = createScene(['ISTLHR', 'LHRIST', 'ADBMUC', 'MUCJFK', 'NRTLAX'].map((p) => makeFlight(p.slice(0, 3), p.slice(3))))
/** Bir noktanın üzerindeki açıklık; shader'daki gibi en güçlüsü geçerlidir. */
const openness = (at: LonLat, t: number) =>
  Math.max(0, ...clearingsAt(s, t).map((c) => c.power * Math.max(0, 1 - geoDistance(at, c.at) / 0.1)))

describe('bulut açıklıkları', () => {
  it('uçuş boyunca uçağın çevresi hep açıktır, kalkış ve varış da açılır', () => {
    for (let t = 0; t < s.duration; t += 0.05) {
      const { seg, p } = segmentAt(s, t)!
      if (seg.kind !== 'fly') continue
      const leg = s.legs[seg.leg]!
      expect(openness(leg.path(planeProgress(p)), t)).toBeCloseTo(1, 6)
      expect(openness([leg.from.lon, leg.from.lat], t)).toBeCloseTo(1, 6)
      if (p > 0.35) expect(openness([leg.to.lon, leg.to.lat], t)).toBeCloseTo(1, 6)
    }
  })
  it('hiçbir meydanda bulutlar birden açılıp kapanmaz', () => {
    const ports = s.legs.flatMap((l) => [l.from, l.to]).map((a): LonLat => [a.lon, a.lat])
    const dt = 1 / 120
    let before = ports.map((a) => openness(a, 0))
    for (let t = dt; t <= s.duration; t += dt) {
      const now = ports.map((a) => openness(a, t))
      now.forEach((v, i) => expect(Math.abs(v - before[i]!), `t=${t}`).toBeLessThan(0.06))
      before = now
    }
  })
})
