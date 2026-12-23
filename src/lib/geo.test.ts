import { geoDistance } from 'd3-geo'
import { describe, expect, it } from 'vitest'
import { getAirport } from './airports'
import { distanceKm } from './geo'

const km = (a: string, b: string) => distanceKm(getAirport(a)!, getAirport(b)!)
const R = 6371.0088

describe('distanceKm', () => {
  it('aynı nokta için sıfırdır', () => {
    expect(km('IST', 'IST')).toBe(0)
  })
  it('çeyrek ve yarım çevreyi doğru hesaplar', () => {
    expect(distanceKm({ lat: 0, lon: 0 }, { lat: 90, lon: 0 })).toBeCloseTo((Math.PI * R) / 2, 6)
    expect(distanceKm({ lat: 0, lon: 0 }, { lat: 0, lon: 180 })).toBeCloseTo(Math.PI * R, 6)
  })
  it('gidiş ve dönüş eşittir', () => {
    expect(km('IST', 'JFK')).toBeCloseTo(km('JFK', 'IST'), 9)
  })
  it('180. meridyeni kısa yoldan geçer', () => {
    expect(distanceKm({ lat: 0, lon: 179 }, { lat: 0, lon: -179 })).toBeCloseTo((2 * Math.PI * R) / 180, 6)
  })
  it('d3.geoDistance ile aynı sonucu verir', () => {
    for (const [a, b] of [['IST', 'LHR'], ['IST', 'JFK'], ['AKL', 'SCL'], ['NRT', 'SFO'], ['ESB', 'ADB']] as const) {
      const p = getAirport(a)!, q = getAirport(b)!
      expect(km(a, b)).toBeCloseTo(geoDistance([p.lon, p.lat], [q.lon, q.lat]) * R, 5)
    }
  })
  it('bilinen rotalarda makul değer verir', () => {
    // JFK–LHR için yayımlanan büyük daire mesafesi yaklaşık 5.540 km
    expect(Math.abs(km('JFK', 'LHR') - 5540)).toBeLessThan(20)
  })
})
