// Güneşin Dünya üzerinde tam tepede olduğu nokta. Gündüz-Gece temasında aydınlık yarıyı belirler.
import { planeProgress, segmentAt, smooth, type Leg, type LonLat, type Scene } from './timeline'

const DEG = Math.PI / 180
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180

/** Güneşin dik geldiği enlem (derece). Astronomical Almanac'ın kısa formülü; hatası 0,01° kadardır. */
export function declination(ms: number): number {
  const n = ms / 86_400_000 - 10_957.5 // 1 Ocak 2000 12:00'den beri geçen gün
  const g = (357.528 + 0.9856003 * n) * DEG
  const lambda = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG
  return Math.asin(Math.sin((23.439 - 4e-7 * n) * DEG) * Math.sin(lambda)) / DEG
}

/** O gün, lon boylamında yerel güneş saati 'hour' iken güneşin tepede olduğu yer. 12'yi geçen saatler ertesi güne taşabilir. */
export function sunAt(date: string, lon: number, hour: number): LonLat {
  const utc = Date.parse(`${date}T00:00:00Z`) + (hour - lon / 15) * 3_600_000
  return [wrap(lon - 15 * (hour - 12)), declination(utc)]
}

/** Güneşin bir noktadaki yüksekliğinin sinüsü: artı gündüz, eksi gece. */
export const sunlight = (at: LonLat, sun: LonLat) =>
  Math.sin(at[1] * DEG) * Math.sin(sun[1] * DEG)
  + Math.cos(at[1] * DEG) * Math.cos(sun[1] * DEG) * Math.cos((at[0] - sun[0]) * DEG)

const DEPARTURE = 18
/** Yolcu uçağının ortalama hızıyla uçuş süresi, saat. */
const flightHours = (km: number) => 0.5 + km / 850

const during = (leg: Leg, s: number): LonLat => sunAt(leg.day, leg.from.lon, DEPARTURE + flightHours(leg.km) * s)
const blend = (a: LonLat, b: LonLat, p: number): LonLat => [wrap(a[0] + wrap(b[0] - a[0]) * p), a[1] + (b[1] - a[1]) * p]

/**
 * Her uçuş kalkış yerinin güneş saatiyle 18:00'de başlar, gölge uçuş boyunca gerçek hızıyla ilerler.
 * İki uçuş arasında güneş, bir sonraki kalkıştaki yerine kısa yoldan yumuşakça kayar.
 */
export function sunOver(scene: Scene, t: number): LonLat {
  const found = segmentAt(scene, t)
  if (!found) return [0, 0]
  const { seg } = found
  const leg = scene.legs[seg.leg]!
  if (seg.kind === 'intro') return during(leg, 0)
  if (seg.kind === 'fly') return during(leg, planeProgress(found.p))
  if (seg.kind === 'outro') return during(leg, 1)
  // Bekleme ve varsa bağlantısız geçiş tek bir kayma sayılır.
  const before = seg.kind === 'jump' ? scene.legs[seg.leg - 1]! : leg
  const after = scene.legs[scene.legs.indexOf(before) + 1]
  if (!after) return during(before, 1)
  const gap = scene.segments.filter((x) => (x.kind === 'hold' && scene.legs[x.leg] === before) || (x.kind === 'jump' && scene.legs[x.leg] === after))
  const start = gap[0]!.start, end = gap.at(-1)!.end
  return blend(during(before, 1), during(after, 0), smooth((t - start) / (end - start)))
}
