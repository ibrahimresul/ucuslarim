import { describe, expect, it } from 'vitest'
import { MAX_FLIGHTS } from './flights'
import { decodeRoute, encodeRoute } from './share'

const plain = (hash: string) => decodeRoute(hash)?.flights.map(({ from, to, date }) => ({ from, to, ...(date && { date }) }))
const route = [
  { from: 'IST', to: 'LHR', date: '2026-03-14' },
  { from: 'LHR', to: 'IST' },
  { from: 'ADB', to: 'MUC', date: '2026-12-01' }, // öncekiyle bağlantısız
]

describe('URL kodlama', () => {
  it('kısa ve okunur bir adres üretir', () => {
    expect(encodeRoute(route, '9:16')).toBe('#v1=IST-LHR.0314~LHR-IST~ADB-MUC.1201')
    expect(encodeRoute(route.slice(1, 2), '1:1')).toBe('#v1=LHR-IST&b=1x1')
  })
  it('kodlanan rota aynen geri okunur', () => {
    for (const f of ['9:16', '1:1', '16:9'] as const) {
      const hash = encodeRoute(route, f)
      expect(plain(hash)).toEqual(route)
      expect(decodeRoute(hash)!.format).toBe(f)
    }
  })
  it('en uzun liste bile her yerde açılacak kadar kısadır', () => {
    const many = Array.from({ length: MAX_FLIGHTS }, () => route[0]!)
    const hash = encodeRoute(many, '16:9')
    expect(plain(hash)).toEqual(many)
    expect(hash.length).toBeLessThan(1000)
  })
  it('mesajlaşma uygulamalarının değiştirdiği bağlantıyı da okur', () => {
    expect(plain(encodeURIComponent(encodeRoute(route, '9:16').slice(1)))).toEqual(route)
    expect(plain('#v1=ist-lhr.0314')).toEqual([route[0]])
    expect(plain('#v1=IST-LHR.0314.')).toEqual([route[0]]) // cümle sonu noktası
  })
  it('geçersiz parçaları ayıklar, çökmez', () => {
    expect(plain('#v1=IST-ZZZ~IST-IST~saçma~ESB-ADB.0230')).toEqual([{ from: 'ESB', to: 'ADB' }])
    expect(plain('#v1=')).toEqual([])
    expect(plain('#v1=%E0%A4%A')).toEqual([])
    expect(decodeRoute('')).toBeNull()
    expect(decodeRoute('#baska')).toBeNull()
  })
  it('zararlı içerik taşımaz', () => {
    expect(plain('#v1=<img src=x onerror=alert(1)>~IST-ESB')).toEqual([{ from: 'IST', to: 'ESB' }])
  })
})
