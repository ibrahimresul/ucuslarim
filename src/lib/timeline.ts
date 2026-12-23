// Uçuş listesinden zaman çizelgesi ve kamera üretir. Buradaki her şey yalnızca t'ye bağlıdır:
// aynı uçuşlar + aynı t = aynı kare.
import { geoInterpolate } from 'd3-geo'
import { getAirport, type Airport } from './airports'
import { distanceKm } from './geo'
import type { Flight } from './flights'

export const MAX_DURATION = 60
const INTRO = 1.8
const OUTRO = 5
const EARTH_KM = 6371.0088

export type LonLat = [number, number]

export interface Leg {
  from: Airport
  to: Airport
  date?: string
  /** Güneşin hesaplandığı gün: uçuş tarihi, yoksa bugün. */
  day: string
  km: number
  /** Bu uçuştan önce tamamlanan toplam km. */
  kmBefore: number
  path: (s: number) => LonLat
  cruise: number
  startZoom: number
  endZoom: number
}

type Kind = 'intro' | 'jump' | 'fly' | 'hold' | 'outro'
export interface Segment { kind: Kind; leg: number; start: number; end: number }

export interface Scene {
  /** Tarihi olmayan uçuşların günü, YYYY-AA-GG. */
  today: string
  legs: Leg[]
  segments: Segment[]
  duration: number
  totals: { flights: number; km: number; airports: number; countries: number }
  center: LonLat
}

/** lon/lat: kürenin ortasına bakan nokta · zoom: ln(yarıçap / kısa kenar) · outro: 0–1, özet düzenine geçiş */
export interface Camera { lon: number; lat: number; zoom: number; outro: number }

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (p: number) => { const x = clamp(p); return x * x * (3 - 2 * x) }
const smoother = (p: number) => { const x = clamp(p); return x * x * x * (x * (6 * x - 15) + 10) }
/**
 * Yakınlığı bir sınırın altında tutar; sınıra yaklaşırken yumuşakça yavaşlar, uzakta hiçbir şeyi değiştirmez.
 * Uydu fotoğrafı bulanıklaşacak kadar yaklaşılmasın diye kullanılır.
 */
export const softCap = (zoom: number, limit?: number) =>
  limit === undefined ? zoom : limit - 0.12 * Math.log1p(Math.exp((limit - zoom) / 0.12))
const deltaLon = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180

/** Kutuplara yaklaşırken kameranın enlemini yumuşakça sınırlar; yoksa küre kendi etrafında savrulur. */
const softLat = (lat: number) => {
  const a = Math.abs(lat)
  return a < 45 ? lat : Math.sign(lat) * (45 + 22 * (1 - Math.exp(-(a - 45) / 22)))
}

const GLOBE_ZOOM = Math.log(0.42)
/** Rotanın kısa kenarın yaklaşık üçte ikisini kapladığı yakınlık. */
const cruiseZoom = (km: number) => {
  const half = km / EARTH_KM / 2
  return Math.log(clamp(0.33 / Math.sin(Math.min(half, Math.PI / 2)), 0.42, 5.5))
}
const airportZoom = (z: number) => Math.min(Math.log(6), z + 0.35)

const flySeconds = (km: number) => clamp(1.5 + km / 3200, 1.6, 4.6)
const HOLD = 1.2
const jumpSeconds = (km: number) => clamp(0.9 + km / 8000, 0.9, 1.8)

const localToday = () => {
  const d = new Date()
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

export function createScene(flights: Flight[], today = localToday()): Scene {
  const legs: Leg[] = []
  let km = 0
  for (const f of flights) {
    const from = getAirport(f.from)
    const to = getAirport(f.to)
    if (!from || !to) continue
    const d = distanceKm(from, to)
    const cruise = cruiseZoom(d)
    legs.push({
      from, to, date: f.date, day: f.date ?? today, km: d, kmBefore: km, cruise,
      path: geoInterpolate([from.lon, from.lat], [to.lon, to.lat]),
      startZoom: airportZoom(cruise), endZoom: airportZoom(cruise),
    })
    km += d
  }
  // Bağlı uçuşlarda iki uçuşun yakınlığı aktarma noktasında buluşur.
  for (let i = 1; i < legs.length; i++) {
    const a = legs[i - 1]!, b = legs[i]!
    if (a.to === b.from) a.endZoom = b.startZoom = (a.endZoom + b.startZoom) / 2
  }

  const raw: Omit<Segment, 'start' | 'end'>[] = []
  const lengths: number[] = []
  legs.forEach((leg, i) => {
    const prev = legs[i - 1]
    if (prev && prev.to !== leg.from) {
      raw.push({ kind: 'jump', leg: i })
      lengths.push(jumpSeconds(distanceKm(prev.to, leg.from)))
    }
    raw.push({ kind: 'fly', leg: i }, { kind: 'hold', leg: i })
    lengths.push(flySeconds(leg.km), HOLD)
  })
  const body = lengths.reduce((a, b) => a + b, 0)
  const k = Math.min(1, (MAX_DURATION - INTRO - OUTRO) / (body || 1))

  const segments: Segment[] = []
  let t = 0
  const push = (kind: Kind, leg: number, len: number) => segments.push({ kind, leg, start: t, end: (t += len) })
  if (legs.length) {
    push('intro', 0, INTRO)
    raw.forEach((s, i) => push(s.kind, s.leg, lengths[i]! * k))
    push('outro', legs.length - 1, OUTRO)
  }

  const used = new Map(legs.flatMap((l) => [l.from, l.to]).map((a) => [a.iata, a]))
  return {
    today, legs, segments, duration: Math.min(t, MAX_DURATION),
    totals: { flights: legs.length, km, airports: used.size, countries: new Set([...used.values()].map((a) => a.cc)).size },
    center: centerOf(legs),
  }
}

/** Bütün rotaların ağırlık merkezi; özet ekranında küre buraya bakar. */
function centerOf(legs: Leg[]): LonLat {
  let x = 0, y = 0, z = 0
  for (const l of legs) for (const s of [0, 0.25, 0.5, 0.75, 1]) {
    const [lon, lat] = l.path(s).map((d) => (d * Math.PI) / 180) as LonLat
    x += Math.cos(lat) * Math.cos(lon); y += Math.cos(lat) * Math.sin(lon); z += Math.sin(lat)
  }
  if (Math.hypot(x, y, z) < 1e-6) return legs[0] ? [legs[0].from.lon, legs[0].from.lat] : [30, 30]
  return [(Math.atan2(y, x) * 180) / Math.PI, (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI]
}

export function segmentAt(scene: Scene, t: number): { seg: Segment; p: number } | undefined {
  const { segments } = scene
  const seg = segments.find((s) => t < s.end) ?? segments.at(-1)
  return seg && { seg, p: clamp((t - seg.start) / (seg.end - seg.start)) }
}

/** Uçağın rota üzerindeki konumu, 0–1. */
export const planeProgress = smooth

/** Kamera büyük daireyi izler; önce uçağın biraz gerisinde kalır, sonra yumuşakça yetişir. */
function follow(a: Airport, b: Airport, path: (s: number) => LonLat, z0: number, zc: number, z1: number, p: number): Camera {
  const s = smoother(p)
  return {
    lon: a.lon + deltaLon(a.lon, b.lon) * s,
    lat: softLat(path(s)[1]),
    zoom: lerp(z0, z1, s) + Math.min(0, zc - (z0 + z1) / 2) * Math.sin(Math.PI * clamp(p)) ** 2,
    outro: 0,
  }
}

export function cameraAt(scene: Scene, t: number, limit?: number): Camera {
  const cam = rawCamera(scene, t)
  return { ...cam, zoom: softCap(cam.zoom, limit) }
}

function rawCamera(scene: Scene, t: number): Camera {
  const at = segmentAt(scene, t)
  if (!at) return { lon: 32, lat: 30, zoom: GLOBE_ZOOM, outro: 0 }
  const { seg, p } = at
  const leg = scene.legs[seg.leg]!
  switch (seg.kind) {
    case 'intro': {
      const s = smoother(p)
      const lat = softLat(leg.from.lat)
      return { lon: leg.from.lon - 55 * (1 - s), lat: lerp(lat * 0.5, lat, s), zoom: lerp(GLOBE_ZOOM, leg.startZoom, s), outro: 0 }
    }
    case 'jump': {
      const prev = scene.legs[seg.leg - 1]!
      const path = geoInterpolate([prev.to.lon, prev.to.lat], [leg.from.lon, leg.from.lat])
      return follow(prev.to, leg.from, path, prev.endZoom, cruiseZoom(distanceKm(prev.to, leg.from)), leg.startZoom, p)
    }
    case 'fly':
      return follow(leg.from, leg.to, leg.path, leg.startZoom, leg.cruise, leg.endZoom, p)
    case 'hold':
      return { lon: leg.to.lon, lat: softLat(leg.to.lat), zoom: leg.endZoom, outro: 0 }
    case 'outro': {
      const s = smoother(p * 2.6)
      return {
        lon: leg.to.lon + deltaLon(leg.to.lon, scene.center[0]) * s + 10 * smooth(p),
        lat: lerp(softLat(leg.to.lat), clamp(scene.center[1], -50, 50), s),
        zoom: lerp(leg.endZoom, GLOBE_ZOOM, s),
        outro: s,
      }
    }
  }
}

export function kmAt(scene: Scene, t: number): number {
  const at = segmentAt(scene, t)
  if (!at) return 0
  const leg = scene.legs[at.seg.leg]!
  switch (at.seg.kind) {
    case 'intro': case 'jump': return leg.kmBefore
    case 'fly': return leg.kmBefore + leg.km * planeProgress(at.p)
    default: return leg.kmBefore + leg.km
  }
}
