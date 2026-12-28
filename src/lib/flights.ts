import { getAirport } from './airports'
import { distanceKm } from './geo'

export interface Flight {
  id: string
  from: string
  to: string
  /** Uçuşun listelendiği yıl; tarih varsa onun yılıyla aynıdır. */
  year: number
  /** YYYY-AA-GG */
  date?: string
}

/** Yıl bilgisi taşımayan eski kayıtlar ve bağlantılar bu yıla aittir. */
export const LEGACY_YEAR = 2026
/** Bir yıla eklenebilecek en fazla uçuş */
export const MAX_FLIGHTS = 50

const MIN_YEAR = 1950
export const isValidYear = (y: unknown): y is number => Number.isInteger(y) && (y as number) >= MIN_YEAR && (y as number) <= 2100

let counter = 0
export const makeFlight = (from: string, to: string, year = LEGACY_YEAR, date?: string): Flight => ({
  id: `${Date.now().toString(36)}-${counter++}`,
  from,
  to,
  year,
  ...(date ? { date } : {}),
})

/** Verilen yılın içinde, takvimde gerçekten var olan bir gün mü? */
export function isValidDate(s: unknown, year: number): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s) || !s.startsWith(`${year}-`)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s)
}

/** Tarihin yılı; tarih eksik, geçersiz ya da kabul edilen yılların dışındaysa undefined. */
export function yearOfDate(s: string | undefined): number | undefined {
  const year = Number(s?.slice(0, 4))
  return isValidYear(year) && isValidDate(s, year) ? year : undefined
}

/** Tarih kutularının kabul ettiği aralık */
export const dateRange = () => ({ min: `${MIN_YEAR}-01-01`, max: `${new Date().getFullYear() + 1}-12-31` })

/** Uçuşları yıllara ayırır: en yeni yıl başta, yıl içinde eklenme sırası korunur. */
export function groupByYear(flights: Flight[]): { year: number; flights: Flight[] }[] {
  return [...new Set(flights.map((f) => f.year))]
    .sort((a, b) => b - a)
    .map((year) => ({ year, flights: flights.filter((f) => f.year === year) }))
}

/**
 * Her yılın tarihli uçuşlarını eskiden yeniye dizer. Tarihsizler listedeki yerinde kalır,
 * aynı günün uçuşları da kendi aralarındaki sırayı korur.
 */
export function sortByDate(flights: Flight[]): Flight[] {
  const dated = new Map<number, Flight[]>()
  for (const f of flights) if (f.date) dated.set(f.year, [...(dated.get(f.year) ?? []), f])
  for (const fs of dated.values()) fs.sort((a, b) => (a.date! < b.date! ? -1 : a.date! > b.date! ? 1 : 0))
  return flights.map((f) => (f.date ? dated.get(f.year)!.shift()! : f))
}

/** Düzenlenen uçuşu yerine koyar; yılı değiştiyse yeni yılının sonuna taşır. */
export function replaceFlight(flights: Flight[], next: Flight): Flight[] {
  const old = flights.find((f) => f.id === next.id)
  if (!old) return flights
  if (old.year === next.year) return flights.map((f) => (f === old ? next : f))
  return [...flights.filter((f) => f !== old), next]
}

export function flightKm(f: Flight): number {
  const a = getAirport(f.from)
  const b = getAirport(f.to)
  return a && b ? distanceKm(a, b) : 0
}

/** Dışarıdan gelen (localStorage, URL) veriyi güvenli hâle getirir. */
export function sanitizeFlights(input: unknown): Flight[] {
  if (!Array.isArray(input)) return []
  const out: Flight[] = []
  const counts = new Map<number, number>()
  for (const f of input) {
    if (!f || typeof f.from !== 'string' || typeof f.to !== 'string') continue
    if (f.from === f.to || !getAirport(f.from) || !getAirport(f.to)) continue
    const year = isValidYear(f.year) ? f.year : LEGACY_YEAR
    const count = counts.get(year) ?? 0
    if (count >= MAX_FLIGHTS) continue
    counts.set(year, count + 1)
    out.push(makeFlight(f.from, f.to, year, isValidDate(f.date, year) ? f.date : undefined))
  }
  return out
}

// Adı tek yıllık dönemden kalma; değişirse kayıtlı uçuşlar kaybolur. Artık bütün yılları tutar.
const KEY = 'ucuslarim-2026'

export function loadFlights(): Flight[] {
  try {
    return sanitizeFlights(JSON.parse(localStorage.getItem(KEY) ?? '[]'))
  } catch {
    return []
  }
}

export type PlainFlight = Omit<Flight, 'id'>
/** Saklanacak hâli: yalnızca bu cihazda geçerli olan kimlik ve boş tarih yazılmaz. */
export const plainFlights = (flights: Flight[]): PlainFlight[] =>
  flights.map(({ from, to, year, date }) => ({ from, to, year, ...(date && { date }) }))

export function saveFlights(flights: Flight[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(plainFlights(flights)))
  } catch {
    // Gizli sekmede ya da kota dolduğunda kayıt yapılamaz; uygulama çalışmaya devam eder.
  }
}

export const formatKm = (km: number): string => `${Math.round(km).toLocaleString('tr-TR')} km`
