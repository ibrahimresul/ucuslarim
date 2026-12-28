import { describe, expect, it } from 'vitest'
import { MAX_FLIGHTS } from './flights'
import { DEFAULT_LOOK } from './look'
import { THEME_KEYS } from './themes'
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
  it('temayı ve sınır seçimini taşır; varsayılanı yazmaz', () => {
    expect(encodeRoute(route.slice(1, 2), '9:16', DEFAULT_LOOK)).toBe('#v1=LHR-IST')
    expect(encodeRoute(route.slice(1, 2), '1:1', { theme: 'uydu', borders: true, flags: true })).toBe('#v1=LHR-IST&b=1x1&t=uydu&s=1')
    for (const theme of THEME_KEYS) for (const borders of [false, true]) for (const flags of [false, true]) {
      const back = decodeRoute(encodeRoute(route, '16:9', { theme, borders, flags }))!
      expect(back.look).toEqual({ theme, borders, flags })
      expect(back.format).toBe('16:9')
    }
  })
  it('bayrak seçimini yalnızca kapalıyken yazar', () => {
    expect(encodeRoute(route.slice(1, 2), '9:16', { ...DEFAULT_LOOK, flags: false })).toBe('#v1=LHR-IST&f=0')
    expect(decodeRoute('#v1=LHR-IST&f=0')!.look.flags).toBe(false)
    for (const f of ['', '&f=', '&f=1', '&f=x']) expect(decodeRoute(`#v1=LHR-IST${f}`)!.look.flags).toBe(true)
  })
  it('önceden kopyalanmış bağlantılar eskisi gibi açılır', () => {
    const old = decodeRoute('#v1=IST-LHR.0314~LHR-IST~ADB-MUC.1201&b=1x1')!
    expect(old.look).toEqual({ theme: 'gece', borders: false, flags: true })
    expect(old.format).toBe('1:1')
    expect(plain('#v1=IST-LHR.0314~LHR-IST~ADB-MUC.1201&b=1x1')).toEqual(route)
  })
  it('kaldırılan temalarla kopyalanmış bağlantılar Uydu ile açılır', () => {
    for (const t of ['atlas', 'vintage', 'minimal']) {
      expect(decodeRoute(`#v1=IST-LHR&b=16x9&t=${t}`)).toMatchObject({ format: '16:9', look: { theme: 'uydu', borders: false } })
    }
  })
  it('düz harita ayarıyla kopyalanmış bağlantılar küreyle açılır', () => {
    expect(decodeRoute('#v1=IST-LHR.0314&b=1x1&g=duz&t=uydu&s=1')).toMatchObject({ format: '1:1', look: { theme: 'uydu', borders: true } })
    expect(decodeRoute('#v1=IST-LHR&g=duz')!.look).toEqual(DEFAULT_LOOK)
    expect(plain('#v1=IST-LHR.0314&g=duz&t=atlas')).toEqual([route[0]])
  })
  it('kaldırılan Gündüz-Gece temasıyla kopyalanmış bağlantılar Uydu ile açılır', () => {
    expect(decodeRoute('#v1=IST-LHR.0314&t=gunduz&d=20261223')).toMatchObject({ flights: [{ from: 'IST', to: 'LHR', date: '2026-03-14' }], look: { theme: 'uydu', borders: false } })
  })
  it('2026 dışındaki yılı taşır', () => {
    const hash = encodeRoute([{ from: 'IST', to: 'LHR', year: 2024, date: '2024-02-29' }], '9:16')
    expect(hash).toBe('#v1=IST-LHR.0229&y=2024')
    expect(decodeRoute(hash)!.flights).toMatchObject([{ year: 2024, date: '2024-02-29' }])
    for (const y of ['', '&y=', '&y=x', '&y=9999']) expect(decodeRoute(`#v1=IST-LHR${y}`)!.flights[0]!.year).toBe(2026)
  })
  it('tanımadığı temada varsayılana döner', () => {
    expect(decodeRoute('#v1=IST-LHR&t=__proto__')!.look).toEqual(DEFAULT_LOOK)
    expect(decodeRoute('#v1=IST-LHR&t=uydu.')!.look).toEqual({ theme: 'uydu', borders: false, flags: true })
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
