import { describe, expect, it } from 'vitest'
import { isValidDate, MAX_FLIGHTS, sanitizeFlights } from './flights'

describe('sanitizeFlights', () => {
  it('geçersiz kayıtları ayıklar, geçersiz tarihi düşürür', () => {
    const out = sanitizeFlights([
      { from: 'IST', to: 'LHR', date: '2026-03-14' },
      { from: 'IST', to: 'IST' },
      { from: 'IST', to: 'ZZZ' },
      null,
      { from: 'LHR', to: 'IST', date: '2026-02-30' },
    ])
    expect(out.map(({ from, to, date }) => [from, to, date])).toEqual([['IST', 'LHR', '2026-03-14'], ['LHR', 'IST', undefined]])
  })
  it('bozuk girdide boş döner ve üst sınırı uygular', () => {
    expect(sanitizeFlights('x')).toEqual([])
    expect(sanitizeFlights(Array(80).fill({ from: 'IST', to: 'ESB' }))).toHaveLength(MAX_FLIGHTS)
  })
  it('yalnızca 2026 tarihlerini kabul eder', () => {
    expect(isValidDate('2026-12-31')).toBe(true)
    expect(isValidDate('2025-12-31')).toBe(false)
  })
})
