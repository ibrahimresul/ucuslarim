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
    expect(encodeRoute(route.slice(1, 2), '1:1', { theme: 'uydu', borders: true })).toBe('#v1=LHR-IST&b=1x1&t=uydu&s=1')
    for (const theme of THEME_KEYS) for (const borders of [false, true]) {
      const back = decodeRoute(encodeRoute(route, '16:9', { theme, borders }))!
      expect(back.look).toEqual({ theme, borders })
      expect(back.format).toBe('16:9')
    }
  })
  it('önceden kopyalanmış bağlantılar eskisi gibi açılır', () => {
    const old = decodeRoute('#v1=IST-LHR.0314~LHR-IST~ADB-MUC.1201&b=1x1')!
    expect(old.look).toEqual({ theme: 'gece', borders: false })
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
  it('Gündüz-Gece, tarihsiz uçuş varsa günü de taşır', () => {
    const look = { theme: 'gunduz', borders: false } as const
    const undated = [{ from: 'IST', to: 'LHR' }], dated = [{ from: 'IST', to: 'LHR', date: '2026-03-14' }]
    expect(encodeRoute(undated, '9:16', look, '2026-12-23')).toBe('#v1=IST-LHR&t=gunduz&d=20261223')
    expect(decodeRoute('#v1=IST-LHR&t=gunduz&d=20261223')!.today).toBe('2026-12-23')
    expect(encodeRoute(dated, '9:16', look, '2026-12-23')).not.toContain('&d=')
    expect(encodeRoute(undated, '9:16', { theme: 'uydu', borders: false }, '2026-12-23')).not.toContain('&d=')
    for (const bad of ['', '2026', '20261399', 'abcdefgh']) expect(decodeRoute(`#v1=IST-LHR&t=gunduz&d=${bad}`)!.today).toBeUndefined()
  })
  it('tanımadığı temada varsayılana döner', () => {
    expect(decodeRoute('#v1=IST-LHR&t=__proto__')!.look).toEqual(DEFAULT_LOOK)
    expect(decodeRoute('#v1=IST-LHR&t=uydu.')!.look).toEqual({ theme: 'uydu', borders: false })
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
