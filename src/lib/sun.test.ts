import { describe, expect, it } from 'vitest'
import { makeFlight } from './flights'
import { declination, sunAt, sunlight, sunOver } from './sun'
import { createScene, planeProgress, segmentAt, type LonLat } from './timeline'

const NORTH: LonLat = [0, 90], SOUTH: LonLat = [0, -90]
const noon = (d: string) => Date.parse(`${d}T12:00:00Z`)
const flight = (route: string, date?: string) => makeFlight(route.slice(0, 3), route.slice(3), date)

describe('güneşin yeri', () => {
  it('21 Haziran: kuzey kutbu günün her saatinde aydınlık, güney kutbu karanlık', () => {
    for (let h = 0; h < 24; h++) {
      const sun = sunAt('2026-06-21', 29, h)
      expect(sunlight(NORTH, sun)).toBeGreaterThan(0.39)
      expect(sunlight(SOUTH, sun)).toBeLessThan(-0.39)
    }
  })
  it('21 Aralık: kuzey kutbu karanlık, güney kutbu aydınlık', () => {
    for (let h = 0; h < 24; h++) {
      const sun = sunAt('2026-12-21', 29, h)
      expect(sunlight(NORTH, sun)).toBeLessThan(-0.39)
      expect(sunlight(SOUTH, sun)).toBeGreaterThan(0.39)
    }
  })
  it('gündönümü ve ekinokslarda bilinen değerleri verir', () => {
    expect(declination(noon('2026-06-21'))).toBeCloseTo(23.44, 1)
    expect(declination(noon('2026-12-21'))).toBeCloseTo(-23.44, 1)
    expect(Math.abs(declination(Date.parse('2026-03-20T14:46:00Z')))).toBeLessThan(0.05)
    expect(Math.abs(declination(Date.parse('2026-09-23T00:05:00Z')))).toBeLessThan(0.05)
  })
  it('öğlen güneş o boylamdadır, 18:00\'de 90° batısındadır', () => {
    expect(sunAt('2026-05-01', 29, 12)[0]).toBeCloseTo(29, 9)
    expect(sunAt('2026-05-01', 29, 18)[0]).toBeCloseTo(-61, 9)
    expect(sunAt('2026-05-01', -150, 18)[0]).toBeCloseTo(120, 9)
  })
  it('18:00\'de ekvator gün batımındadır; İstanbul yazın aydınlık, kışın karanlıktır', () => {
    const ist: LonLat = [28.75, 41.26]
    expect(sunlight([28.75, 0], sunAt('2026-08-10', 28.75, 18))).toBeCloseTo(0, 6)
    expect(sunlight(ist, sunAt('2026-06-21', ist[0], 18))).toBeGreaterThan(0.2)
    expect(sunlight(ist, sunAt('2026-12-21', ist[0], 18))).toBeLessThan(-0.2)
  })
})

describe('animasyonda güneş', () => {
  const s = createScene([
    flight('ISTLHR', '2026-06-21'), flight('LHRIST', '2026-12-21'), flight('ADBMUC'), flight('MUCJFK', '2026-03-20'), flight('NRTLAX'), flight('LAXSYD'),
  ], '2026-12-23')
  it('her uçuş kalkış yerinde 18:00\'de başlar; tarihi olmayan bugünü kullanır', () => {
    for (const seg of s.segments.filter((x) => x.kind === 'fly')) {
      const leg = s.legs[seg.leg]!
      const [lon, lat] = sunOver(s, seg.start)
      const [wantLon, wantLat] = sunAt(leg.date ?? '2026-12-23', leg.from.lon, 18)
      expect(lon).toBeCloseTo(wantLon, 4)
      expect(lat).toBeCloseTo(wantLat, 4)
    }
  })
  it('uçuştan uçuşa geçerken gölge sıçramaz', () => {
    const dt = 1 / 120
    let a = sunOver(s, 0)
    for (let t = dt; t <= s.duration; t += dt) {
      const b = sunOver(s, t)
      const turn = Math.acos(Math.min(1, sunlight(a, b))) / (Math.PI / 180)
      expect(turn, `t=${t} ${segmentAt(s, t)!.seg.kind}`).toBeLessThan(2.5)
      a = b
    }
  })
  it('uçuş sürerken gölge batıya ilerler', () => {
    const seg = s.segments.find((x) => x.kind === 'fly' && s.legs[x.leg]!.from.iata === 'MUC')!
    const at = (p: number) => sunOver(s, seg.start + (seg.end - seg.start) * p)[0]
    const west = (p: number) => (at(0) - at(p) + 360) % 360
    // Münih–New York yaklaşık 6.500 km: 8 saati biraz aşar, güneş saatte 15° batıya kayar.
    expect(west(0.5)).toBeCloseTo(west(0.9999) * planeProgress(0.5), 0)
    expect(west(0.9999)).toBeGreaterThan(115)
    expect(west(0.9999)).toBeLessThan(135)
  })
})
