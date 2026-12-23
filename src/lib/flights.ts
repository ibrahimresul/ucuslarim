import { getAirport } from './airports'
import { distanceKm } from './geo'

export interface Flight {
  id: string
  from: string
  to: string
  /** YYYY-AA-GG */
  date?: string
}

export const YEAR = 2026
export const MAX_FLIGHTS = 50

let counter = 0
export const makeFlight = (from: string, to: string, date?: string): Flight => ({
  id: `${Date.now().toString(36)}-${counter++}`,
  from,
  to,
  ...(date ? { date } : {}),
})

/** 2026 içinde, takvimde gerçekten var olan bir gün mü? */
export function isValidDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s) || !s.startsWith(`${YEAR}-`)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s)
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
  for (const f of input) {
    if (out.length >= MAX_FLIGHTS) break
    if (!f || typeof f.from !== 'string' || typeof f.to !== 'string') continue
    if (f.from === f.to || !getAirport(f.from) || !getAirport(f.to)) continue
    out.push(makeFlight(f.from, f.to, isValidDate(f.date) ? f.date : undefined))
  }
  return out
}

const KEY = 'ucuslarim-2026'

export function loadFlights(): Flight[] {
  try {
    return sanitizeFlights(JSON.parse(localStorage.getItem(KEY) ?? '[]'))
  } catch {
    return []
  }
}

export function saveFlights(flights: Flight[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(flights.map(({ from, to, date }) => ({ from, to, date }))))
  } catch {
    // Gizli sekmede ya da kota dolduğunda kayıt yapılamaz; uygulama çalışmaya devam eder.
  }
}

export const formatKm = (km: number): string => `${Math.round(km).toLocaleString('tr-TR')} km`
