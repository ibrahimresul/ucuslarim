import { airports, type Airport } from './airports'

const SPECIAL: Record<string, string> = { ı: 'i', ø: 'o', ł: 'l', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe', ə: 'e' }

/** "İSTANBUL", "Istanbul", "ıstanbul" → "istanbul" */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ıøłđßæœə]/g, (c) => SPECIAL[c]!)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

interface Entry { airport: Airport; code: string; city: string; words: string[]; country: string }

const index: Entry[] = airports.map((a) => {
  const city = normalize(a.city)
  return {
    airport: a,
    code: a.iata.toLowerCase(),
    city,
    words: `${city} ${normalize(a.altCity)} ${normalize(a.name)}`.split(' '),
    country: normalize(a.country),
  }
})

function score(e: Entry, q: string, tokens: string[]): number {
  let s = 0
  if (e.code === q) s = 1000
  else if (e.city === q) s = 500
  else if (e.city.startsWith(q)) s = 400
  else {
    let onlyCountry = true
    for (const t of tokens) {
      if (e.code === t || e.words.some((w) => w.startsWith(t))) onlyCountry = false
      else if (!e.country.split(' ').some((w) => w.startsWith(t))) return 0
    }
    s = onlyCountry ? 100 : 300
  }
  return s + e.airport.rank * 20
}

export function searchAirports(query: string, limit = 8): Airport[] {
  const q = normalize(query)
  if (!q) return []
  const tokens = q.split(' ')
  return index
    .map((e) => ({ e, s: score(e, q, tokens) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.e.city.localeCompare(b.e.city, 'tr'))
    .slice(0, limit)
    .map((r) => r.e.airport)
}
