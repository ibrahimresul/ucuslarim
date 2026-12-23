import { describe, expect, it } from 'vitest'
import { makeFlight, MAX_FLIGHTS } from './flights'
import { zoomLimit } from './surface'
import { cameraAt, createScene, kmAt, MAX_DURATION } from './timeline'

const scene = (...pairs: string[]) => createScene(pairs.map((p) => makeFlight(p.slice(0, 3), p.slice(3))))

describe('createScene', () => {
  it('uçuş sayısı ne olursa olsun 60 saniyeyi geçmez', () => {
    for (const n of [1, 5, 15, MAX_FLIGHTS]) {
      const s = scene(...Array.from({ length: n }, (_, i) => (i % 2 ? 'ADBSYD' : 'JFKLAX')))
      expect(s.duration).toBeGreaterThan(5)
      expect(s.duration).toBeLessThanOrEqual(MAX_DURATION)
      expect(s.segments.at(-1)!.end).toBeLessThanOrEqual(MAX_DURATION + 1e-6)
    }
  })
  it('bölümler boşluksuz birbirini izler', () => {
    const s = scene('ISTLHR', 'LHRIST', 'ADBMUC')
    expect(s.segments.map((x) => x.kind)).toEqual(['intro', 'fly', 'hold', 'fly', 'hold', 'jump', 'fly', 'hold', 'outro'])
    s.segments.slice(1).forEach((x, i) => expect(x.start).toBe(s.segments[i]!.end))
  })
  it('özet sayıları doğrudur; bağlantısız geçiş km eklemez', () => {
    const s = scene('ISTLHR', 'LHRIST', 'ADBMUC')
    const sum = s.legs.reduce((a, l) => a + l.km, 0)
    expect(s.totals).toEqual({ flights: 3, km: sum, airports: 4, countries: 3 })
    expect(kmAt(s, s.duration)).toBeCloseTo(sum, 6)
  })
  it('boş listede çökmez', () => {
    const s = scene()
    expect(s.duration).toBe(0)
    expect(kmAt(s, 0)).toBe(0)
    expect(cameraAt(s, 0).lon).toBeTypeOf('number')
  })
})

describe('kamera ve sayaç', () => {
  // Kutup üstü, 180. meridyen, bağlantısız geçiş ve çok kısa uçuş bir arada
  const s = scene('ISTLAX', 'LAXNRT', 'NRTAKL', 'AKLSCL', 'ESBIST', 'ISTESB', 'SVOYVR')
  it('hiçbir karede sıçramaz', () => {
    const dt = 1 / 120
    let a = cameraAt(s, 0), km = 0
    for (let t = dt; t <= s.duration; t += dt) {
      const b = cameraAt(s, t)
      const dLon = Math.abs(((((b.lon - a.lon) % 360) + 540) % 360) - 180)
      expect(dLon, `t=${t}`).toBeLessThan(2.5)
      expect(Math.abs(b.lat - a.lat), `t=${t}`).toBeLessThan(1.5)
      expect(Math.abs(b.zoom - a.zoom), `t=${t}`).toBeLessThan(0.06)
      expect(kmAt(s, t)).toBeGreaterThanOrEqual(km)
      km = kmAt(s, t)
      a = b
    }
  })
  it('aynı t için aynı sonucu verir', () => {
    const before = cameraAt(s, 12.34)
    cameraAt(s, 3)
    expect(cameraAt(s, 12.34)).toEqual(before)
  })
})

describe('uydu yakınlık sınırı', () => {
  it('hiçbir anda aşılmaz; uzak görünümleri değiştirmez', () => {
    const s = scene('ISTESB', 'ESBADB', 'ISTJFK', 'JFKNRT')
    for (const limit of [zoomLimit(8192), zoomLimit(4096)]) for (let t = 0; t <= s.duration; t += 1 / 30) {
      const free = cameraAt(s, t), held = cameraAt(s, t, limit)
      expect(held.zoom).toBeLessThan(limit)
      expect([held.lon, held.lat]).toEqual([free.lon, free.lat])
      if (free.zoom < limit - 0.7) expect(held.zoom).toBeCloseTo(free.zoom, 2)
    }
  })
})
