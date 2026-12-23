import { describe, expect, it } from 'vitest'
import { airports } from './airports'
import { flagUrl } from './flags'
import { makeFlight } from './flights'
import { createScene } from './timeline'

describe('bayraklar', () => {
  it('listedeki bütün ülkelerin bayrağı vardır; tanınmayan kodda yoktur', () => {
    expect([...new Set(airports.map((a) => a.cc))].filter((cc) => !flagUrl(cc))).toEqual([])
    for (const cc of ['', 'QQ', 'tr', '__proto__']) expect(flagUrl(cc)).toBeUndefined()
  })
  it('yüklenecek ülkeler tekrarsız ve ziyaret sırasındadır', () => {
    const s = createScene(['ISTLHR', 'LHRIST', 'ADBMUC', 'CDGJFK', 'JFKLHR'].map((r) => makeFlight(r.slice(0, 3), r.slice(3))))
    expect(s.countries).toEqual(['TR', 'GB', 'DE', 'FR', 'US'])
    expect(s.totals.countries).toBe(5)
    expect(createScene([]).countries).toEqual([])
  })
})
