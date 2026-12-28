import { describe, expect, it } from 'vitest'
import { groupByYear, isValidDate, makeFlight, MAX_FLIGHTS, moveDate, replaceFlight, sanitizeFlights, yearOfDate } from './flights'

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
  it('yalnızca verilen yılın tarihlerini kabul eder', () => {
    expect(isValidDate('2026-12-31', 2026)).toBe(true)
    expect(isValidDate('2025-12-31', 2026)).toBe(false)
  })
  it('yılı korur; yılı olmayan eski kaydı 2026 sayar', () => {
    const out = sanitizeFlights([{ from: 'IST', to: 'LHR', year: 2024, date: '2024-02-29' }, { from: 'IST', to: 'LHR' }, { from: 'IST', to: 'LHR', year: 'x' }])
    expect(out.map((f) => [f.year, f.date])).toEqual([[2024, '2024-02-29'], [2026, undefined], [2026, undefined]])
  })
  it('üst sınırı her yıla ayrı uygular', () => {
    const many = [2024, 2025].flatMap((year) => Array(60).fill({ from: 'IST', to: 'ESB', year }))
    expect(sanitizeFlights(many)).toHaveLength(2 * MAX_FLIGHTS)
  })
})

describe('yıllara ayırma', () => {
  it('en yeni yılı başa alır, yıl içindeki sırayı korur', () => {
    const fs = [makeFlight('IST', 'LHR', 2024), makeFlight('IST', 'ESB', 2026), makeFlight('LHR', 'IST', 2024)]
    expect(groupByYear(fs).map((g) => [g.year, g.flights.map((f) => f.to)])).toEqual([[2026, ['ESB']], [2024, ['LHR', 'IST']]])
    expect(groupByYear([])).toEqual([])
  })
  it('yılı tarihten okur', () => {
    expect(yearOfDate('2024-02-29')).toBe(2024)
    for (const s of [undefined, '', '2025-02-29', '0202-01-01']) expect(yearOfDate(s)).toBeUndefined()
  })
})

describe('yıl değiştirme', () => {
  it('tarihi yeni yıla taşır, olmayan günü düşürür', () => {
    expect(moveDate('2024-05-20', 2025)).toBe('2025-05-20')
    expect(moveDate('2024-02-29', 2025)).toBeUndefined()
  })
  it('aynı yılda yerini korur, başka yılda sona geçer', () => {
    const [a, b, c] = [makeFlight('IST', 'LHR', 2026), makeFlight('LHR', 'IST', 2026), makeFlight('IST', 'ESB', 2025)] as const
    expect(replaceFlight([a, b, c], { ...a, to: 'CDG' }).map((f) => f.to)).toEqual(['CDG', 'IST', 'ESB'])
    expect(replaceFlight([a, b, c], { ...a, year: 2025 }).map((f) => f.id)).toEqual([b.id, c.id, a.id])
  })
})
