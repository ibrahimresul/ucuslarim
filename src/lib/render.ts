import { geoGraticule10, geoOrthographic, geoPath, type GeoProjection } from 'd3-geo'
import { airports } from './airports'
import { YEAR } from './flights'
import {
  cameraAt, clamp, kmAt, lerp, planeProgress, segmentAt, smooth,
  type Camera, type Leg, type LonLat, type Scene,
} from './timeline'
import { flagImage } from './flags'
import { addLines, addRings, toShape, type Shape, type View } from './fastglobe'
import { DEFAULT_LOOK, type Look } from './look'
import { clearingsAt } from './clearings'
import { drawSurface, surfaceLimit } from './surface'
import { THEMES, type Drawn, type Stroke, type Theme } from './themes'
import type { Piece, World } from './world'

export const FONT = '"Overpass Variable", system-ui, sans-serif'
/** Bulutların dönüşü, derece / saniye. */
const CLOUD_DRIFT = 0.35
const HAIRLINE = 0.00092
const DEG = Math.PI / 180

type Ctx = CanvasRenderingContext2D
interface Rect { x: number; y: number; w: number; h: number }
interface Layout {
  m: number
  pad: number
  globe: [number, number]
  outroGlobe: [number, number]
  /** Özet ekranında küre yarıçapı, kısa kenara oranla. */
  outroRadius: number
  km: number
  caption: number
  summary: Rect
}

/** Bütün ölçüler kısa kenara göredir; önizleme ve 1080p video bu sayede birebir aynı görünür. */
function layout(w: number, h: number): Layout {
  const m = Math.min(w, h)
  if (h > w * 1.2) {
    // Dikey: üst ve alttaki paylar Reels/TikTok/Shorts düğmelerinin altında kalmamak için.
    return {
      m, pad: w * 0.08, globe: [w / 2, h * 0.47], outroGlobe: [w / 2, h * 0.335], outroRadius: 0.4,
      km: h * 0.135, caption: h * 0.755, summary: { x: w * 0.08, y: h * 0.63, w: w * 0.84, h: h * 0.19 },
    }
  }
  if (w > h * 1.2) {
    return {
      m, pad: h * 0.08, globe: [w / 2, h / 2], outroGlobe: [w * 0.31, h / 2], outroRadius: 0.41,
      km: h * 0.15, caption: h * 0.85, summary: { x: w * 0.6, y: h * 0.3, w: w * 0.33, h: h * 0.52 },
    }
  }
  return {
    m, pad: w * 0.07, globe: [w / 2, h / 2], outroGlobe: [w / 2, h * 0.33], outroRadius: 0.27,
    km: h * 0.13, caption: h * 0.86, summary: { x: w * 0.07, y: h * 0.705, w: w * 0.86, h: h * 0.255 },
  }
}

// ---- Bir kez hesaplanan sabit veriler ----

const graticule = geoGraticule10().coordinates.map(toShape)

/** Tarifeli havalimanları, gece yarısı şehir ışıkları gibi çizilir. */
const lights = airports.map((a) => {
  const la = a.lat * DEG, lo = a.lon * DEG
  return { x: Math.cos(la) * Math.cos(lo), y: Math.cos(la) * Math.sin(lo), z: Math.sin(la), rank: a.rank }
})

/** Tohumlu rastgele sayı; her cihazda aynı diziyi verir. */
function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let r = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

const stars = (() => {
  const rnd = random(20260101)
  return Array.from({ length: 420 }, () => ({ x: rnd(), y: rnd(), size: 0.0007 + 0.0016 * rnd() ** 4, a: 0.2 + 0.7 * rnd() ** 2 }))
})()

/**
 * Işıklar ve yıldızlar binlerce küçük nokta. Her birini yol olarak doldurmak ekran kartını tıkıyor;
 * hazır bir parıltı görselini basmak kat kat hızlı.
 */
const sprites = new Map<string, HTMLCanvasElement>()
function sprite(rgb: string, halo: number): HTMLCanvasElement {
  const key = rgb + halo
  let c = sprites.get(key)
  if (!c) {
    c = document.createElement('canvas')
    c.width = c.height = 32
    const g = c.getContext('2d')!
    const fade = g.createRadialGradient(16, 16, 0, 16, 16, 16)
    fade.addColorStop(0, `rgba(${rgb},1)`)
    fade.addColorStop(0.24, `rgba(${rgb},1)`)
    fade.addColorStop(0.36, `rgba(${rgb},${halo})`)
    fade.addColorStop(1, `rgba(${rgb},0)`)
    g.fillStyle = fade
    g.fillRect(0, 0, 32, 32)
    sprites.set(key, c)
  }
  return c
}

// ---- Kare çizimi ----

/**
 * Verilen anın karesini çizer. Durum tutmaz; önizleme ve dışa aktarma bunu kullanır.
 * world henüz yüklenmediyse küre haritasız çizilir.
 */
export function render(ctx: Ctx, scene: Scene, world: World | null, t: number, w: number, h: number, look: Look = DEFAULT_LOOK): void {
  const T: Theme = THEMES[look.theme]
  const L = layout(w, h)
  const cam = cameraAt(scene, t, T.drawn ? undefined : surfaceLimit())
  const radius = L.m * Math.exp(lerp(cam.zoom, Math.log(L.outroRadius), cam.outro))
  const cx = lerp(L.globe[0], L.outroGlobe[0], cam.outro)
  const cy = lerp(L.globe[1], L.outroGlobe[1], cam.outro)

  ctx.save()
  ctx.globalAlpha = 1
  ctx.lineCap = ctx.lineJoin = 'round'
  drawSky(ctx, T, cam.lon, w, h, L.m)

  // Ekranın en uzak köşesine kadar olan kısım; ötesi hiç hesaplanmaz.
  const reach = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy))
  const visible = reach >= radius ? 90 : Math.min(90, Math.asin(reach / radius) / DEG + 1)
  const projection = geoOrthographic().scale(radius).translate([cx, cy]).rotate([-cam.lon, -cam.lat]).clipAngle(visible)

  if (T.drawn) drawGlobe(ctx, T.drawn, world, cam, visible, radius, cx, cy, L.m, w, h)
  else {
    const sky = look.theme === 'bulutlu' ? { drift: CLOUD_DRIFT * t, clearings: clearingsAt(scene, t) } : undefined
    if (!drawSurface(ctx, { lon: cam.lon, lat: cam.lat, radius, cx, cy }, w, h, L.m, sky)) {
      // Fotoğraf inene kadar boş, koyu bir küre
      ctx.fillStyle = T.swatch[0]
      ctx.beginPath(); ctx.arc(cx, cy, radius, 0, 7); ctx.fill()
    }
    if (look.borders && world) {
      const view: View = { lon: cam.lon, lat: cam.lat, radius, cx, cy, width: w, height: h }
      drawLines(ctx, detailFor(world, radius / L.m).borders.filter(facing(cam, visible)), view, T.borders, HAIRLINE * L.m)
    }
  }
  drawRoutes(ctx, T, projection, scene, t, L.m, L, look.flags)
  drawText(ctx, T, scene, t, L, w, h)
  ctx.restore()
}

/** Yalnızca küre ve rotalar, saydam zeminde; mobil başlıkta kullanılır. Sayfanın parçası olduğu için hep gece renklerindedir. */
export function renderEmblem(ctx: Ctx, scene: Scene, world: World, size: number): void {
  const cam = cameraAt(scene, scene.duration)
  const T = THEMES.gece
  const radius = size * 0.4, c = size / 2
  ctx.clearRect(0, 0, size, size)
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  drawGlobe(ctx, T.drawn, world, cam, 90, radius, c, c, size, size, size)
  const projection = geoOrthographic().scale(radius).translate([c, c]).rotate([-cam.lon, -cam.lat]).clipAngle(90)
  drawRoutes(ctx, T, projection, scene, scene.duration, size * 1.6, null)
  ctx.restore()
}

function drawSky(ctx: Ctx, T: Theme, lon: number, w: number, h: number, m: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, T.sky[0])
  g.addColorStop(1, T.sky[1])
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  // Küre döndükçe gökyüzü de kayar; 360°'de tam bir tur attığı için dikiş görünmez.
  const shift = lon / 360
  const dot = sprite(T.stars, 0.1)
  for (const s of stars) {
    const x = (((s.x - shift) % 1) + 1) % 1
    const r = Math.max(s.size * m, 0.4) * 3.6
    ctx.globalAlpha = s.a
    ctx.drawImage(dot, x * w - r, s.y * h - r, 2 * r, 2 * r)
  }
  ctx.globalAlpha = 1
}

/** Uzaklığa göre harita ayrıntısı. */
const detailFor = (world: World, zoom: number) => world[zoom < 0.75 ? 0 : zoom < 2 ? 1 : 2]

/** Parça kürenin görünen yüzünde mi? */
function facing(cam: Camera, visible: number) {
  const sinLat = Math.sin(cam.lat * DEG), cosLat = Math.cos(cam.lat * DEG)
  return (p: Piece) => {
    const la = p.center[1] * DEG
    const cos = sinLat * Math.sin(la) + cosLat * Math.cos(la) * Math.cos((p.center[0] - cam.lon) * DEG)
    return Math.acos(clamp(cos, -1, 1)) < visible * DEG + p.radius
  }
}

// Binlerce noktalı bu çizgiler 1080p'de 1 pikseli geçmemeli: tarayıcı daha kalınını kat kat yavaş çizer.
function drawLines(ctx: Ctx, shapes: Shape[], view: View, stroke: string, width: number) {
  const p = new Path2D()
  addLines(p, shapes, view)
  ctx.save()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'bevel'
  ctx.strokeStyle = stroke
  ctx.lineWidth = width
  ctx.stroke(p)
  ctx.restore()
}

function drawGlobe(
  ctx: Ctx, T: Drawn, world: World | null, cam: Camera, visible: number,
  R: number, cx: number, cy: number, m: number, w: number, h: number,
) {
  // Atmosfer
  if (visible >= 90) {
    const halo = ctx.createRadialGradient(cx, cy, R * 0.97, cx, cy, R + m * 0.1)
    halo.addColorStop(0, T.halo[0])
    halo.addColorStop(0.18, T.halo[1])
    halo.addColorStop(1, T.halo[2])
    ctx.fillStyle = halo
    ctx.fillRect(0, 0, w, h)
  }
  const disk = new Path2D()
  disk.arc(cx, cy, R, 0, 7)
  const sea = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.35, 0, cx, cy, R)
  sea.addColorStop(0, T.sea[0])
  sea.addColorStop(0.75, T.sea[1])
  sea.addColorStop(1, T.sea[2])
  ctx.fillStyle = sea
  ctx.fill(disk)

  ctx.save()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'bevel'
  const view: View = { lon: cam.lon, lat: cam.lat, radius: R, cx, cy, width: w, height: h }
  drawLines(ctx, graticule, view, T.graticule, HAIRLINE * m)

  if (world) {
    const detail = detailFor(world, R / m)
    const near = facing(cam, visible)
    const land = new Path2D()
    addRings(land, detail.land.filter(near), view)
    ctx.save()
    if (visible >= 90) ctx.clip(disk)
    ctx.fillStyle = T.land
    ctx.fill(land, 'evenodd')
    ctx.strokeStyle = T.coast
    ctx.lineWidth = HAIRLINE * m
    ctx.stroke(land)
    ctx.restore()
    drawLines(ctx, detail.borders.filter(near), view, T.border, HAIRLINE * m)
  }

  ctx.restore()

  drawLights(ctx, T.lights, cam, R, cx, cy, m, w, h)

  // Kenara doğru kararan gölge küreye hacim verir.
  if (visible >= 90) {
    const shade = ctx.createRadialGradient(cx - R * 0.2, cy - R * 0.25, R * 0.45, cx, cy, R)
    shade.addColorStop(0, T.shade[0])
    shade.addColorStop(1, T.shade[1])
    ctx.fillStyle = shade
    ctx.fill(disk)
    ctx.strokeStyle = T.rim
    ctx.lineWidth = 0.0016 * m
    ctx.stroke(disk)
  }
}

function drawLights(ctx: Ctx, rgb: string, cam: Camera, R: number, cx: number, cy: number, m: number, w: number, h: number) {
  const lo = cam.lon * DEG, la = cam.lat * DEG
  const cl = Math.cos(lo), sl = Math.sin(lo), cp = Math.cos(la), sp = Math.sin(la)
  const grow = clamp(R / m, 0.6, 1.7)
  const small = sprite(rgb, 0.06), big = sprite(rgb, 0.2)
  // Küre uzaktayken en küçük meydanlar zaten seçilmez.
  const minor = clamp((R / m - 0.6) / 0.6)
  for (const p of lights) {
    if (p.rank === 0 && minor === 0) continue
    const f = p.x * cl + p.y * sl
    const depth = f * cp + p.z * sp
    if (depth <= 0.02) continue
    const x = cx + R * (p.y * cl - p.x * sl)
    const y = cy - R * (p.z * cp - f * sp)
    if (x < 0 || y < 0 || x > w || y > h) continue
    const r = (0.0007 + 0.00055 * p.rank) * m * grow * 3.6
    const glow = (0.3 + 0.2 * p.rank) * Math.min(1, depth * 2.2) * (p.rank ? 1 : minor)
    ctx.globalAlpha = Math.min(1, glow)
    ctx.drawImage(p.rank >= 2 ? big : small, x - r, y - r, 2 * r, 2 * r)
  }
  ctx.globalAlpha = 1
}

/** İki kutu arasındaki boşluk; üst üste biniyorlarsa eksi. */
const clearance = (a: Rect, b: Rect) =>
  Math.max(b.x - a.x - a.w, a.x - b.x - b.w, b.y - a.y - a.h, a.y - b.y - b.h)

/** Sayaç ve şehir adının bulunduğu yerler; buraya harita yazısı konmaz. */
const reserved = (L: Layout): Rect[] => [
  { x: 0, y: L.km - 0.09 * L.m, w: L.pad + 0.44 * L.m, h: 0.12 * L.m },
  { x: 0, y: L.caption - 0.12 * L.m, w: L.pad + 0.5 * L.m, h: 0.21 * L.m },
]

const STEPS = 72
function arc(leg: Leg, s0: number, s1: number): GeoJSON.LineString {
  const n = Math.max(2, Math.ceil(STEPS * (s1 - s0)))
  return { type: 'LineString', coordinates: Array.from({ length: n + 1 }, (_, i) => leg.path(lerp(s0, s1, i / n))) }
}

function drawRoutes(ctx: Ctx, T: Theme, projection: GeoProjection, scene: Scene, t: number, m: number, L: Layout | null, flags = false) {
  const at = segmentAt(scene, t)
  if (!at) return
  const { seg, p } = at
  const leg = scene.legs[seg.leg]!
  const path = geoPath(projection)
  const flying = seg.kind === 'fly'
  const s = planeProgress(p)
  const done = seg.kind === 'hold' || seg.kind === 'outro' ? seg.leg + 1 : seg.leg

  const stroke = (geometry: GeoJSON.LineString[], layers: Stroke[]) => {
    if (!geometry.length) return
    const p2 = new Path2D()
    path.context(p2 as unknown as CanvasRenderingContext2D)
    for (const g of geometry) path(g)
    for (const [color, width, alpha] of layers) {
      ctx.strokeStyle = color
      ctx.lineWidth = width * m
      ctx.globalAlpha = alpha
      ctx.stroke(p2)
    }
    ctx.globalAlpha = 1
  }

  // Aynı rota birkaç kez uçulduysa üst üste binip patlamasın diye bir kez çizilir.
  const unique = new Map<string, Leg>()
  for (const l of scene.legs.slice(0, done)) unique.set([l.from.iata, l.to.iata].sort().join(), l)
  stroke([...unique.values()].map((l) => arc(l, 0, 1)), T.route)

  // İz: uçağa yaklaştıkça parlayan parçalar. Varışta sönerek kalıcı çizgiye karışır.
  const trail = flying ? 1 : seg.kind === 'hold' ? 1 - smooth(p * 2.5) : 0
  if (flying && s > 0) stroke([arc(leg, 0, s)], T.route)
  if (trail > 0) {
    const head = flying ? s : 1
    const tail = Math.max(0, head - 0.35)
    const N = 14
    if (head > 0) for (let i = 0; i < N; i++) {
      const k = ((i + 1) / N) ** 2 * trail
      stroke([arc(leg, lerp(tail, head, i / N), lerp(tail, head, (i + 1) / N))], T.trail.map(([c, width, a]) => [c, width, a * k]))
    }
  }

  drawStops(ctx, T, projection, scene, seg.leg, flying ? s : done > seg.leg ? 1 : 0, seg.kind, p, m, L, flags)
  drawPlane(ctx, T, projection, scene, t, m)
}

/** Dünya'nın ön yüzündeki bir noktanın ekrandaki yeri. */
function project(projection: GeoProjection, c: LonLat): [number, number] | null {
  let out: [number, number] | null = null
  // geoPath/stream arka yüzü kırpar; projection() tek başına kırpmaz.
  projection.stream({ point: (x, y) => { out = [x, y] }, lineStart() {}, lineEnd() {}, polygonStart() {}, polygonEnd() {} }).point(c[0], c[1])
  return out
}

function drawStops(ctx: Ctx, T: Theme, projection: GeoProjection, scene: Scene, current: number, s: number, kind: string, p: number, m: number, L: Layout | null, flags: boolean) {
  const leg = scene.legs[current]!
  // Öncelik sırası: şimdiki uçuşun uçları önce, sonra en yeniden en eskiye.
  const seen = new Map<string, { iata: string; cc: string; at: LonLat }>()
  const add = (a: Leg['from']) => { if (!seen.has(a.iata)) seen.set(a.iata, { iata: a.iata, cc: a.cc, at: [a.lon, a.lat] }) }
  add(leg.to)
  add(leg.from)
  for (let i = current - 1; i >= 0; i--) { add(scene.legs[i]!.to); add(scene.legs[i]!.from) }

  const size = 0.026 * m
  ctx.font = `700 ${size}px ${FONT}`
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  // Sayaç ve şehir adının bulunduğu yerlere etiket yazılmaz.
  const boxes: Rect[] = !L || kind === 'outro' ? [] : reserved(L)
  const labels: { iata: string; cc: string; x: number; y: number; w: number; alpha: number }[] = []
  const dots: Rect[] = []
  for (const stop of seen.values()) {
    const xy = project(projection, stop.at)
    if (!xy) continue
    const [x, y] = xy
    const visited = stop.iata !== leg.to.iata || s >= 1 || scene.legs.slice(0, current).some((l) => l.from === leg.to || l.to === leg.to)
    if (stop.iata === leg.to.iata && kind === 'hold') {
      // Varış halkası
      ctx.globalAlpha = (1 - smooth(p * 1.4)) * 0.9
      ctx.strokeStyle = T.stop.ring
      ctx.lineWidth = 0.003 * m
      ctx.beginPath()
      ctx.arc(x, y, m * (0.012 + 0.06 * smooth(p * 1.4)), 0, 7)
      ctx.stroke()
    }
    ctx.globalAlpha = visited ? 0.3 : 0.12
    ctx.fillStyle = T.stop.halo
    ctx.beginPath(); ctx.arc(x, y, 0.014 * m, 0, 7); ctx.fill()
    ctx.globalAlpha = visited ? 1 : 0.7
    ctx.fillStyle = T.stop.dot
    ctx.beginPath(); ctx.arc(x, y, 0.0058 * m, 0, 7); ctx.fill()

    dots.push({ x: x - 0.007 * m, y: y - 0.007 * m, w: 0.014 * m, h: 0.014 * m })
    if (!L) continue // küçük amblemde yazı okunmaz
    const tw = ctx.measureText(stop.iata).width
    const box = { x: x + (kind !== 'outro' && (stop.iata === leg.to.iata || stop.iata === leg.from.iata) ? 0.036 : 0.018) * m, y: y - size * 1.1, w: tw, h: size }
    if (boxes.some((b) => box.x < b.x + b.w && b.x < box.x + box.w && box.y < b.y + b.h && b.y < box.y + box.h)) continue
    boxes.push(box)
    labels.push({ iata: stop.iata, cc: stop.cc, x: box.x, y: y - size * 0.3, w: tw, alpha: visited ? 1 : 0.7 })
  }
  ctx.lineWidth = 0.007 * m
  ctx.strokeStyle = T.stop.edge
  ctx.fillStyle = T.ink
  for (const l of labels) {
    ctx.globalAlpha = l.alpha
    ctx.strokeText(l.iata, l.x, l.y)
    ctx.fillText(l.iata, l.x, l.y)
  }
  // Bayraklar etiketlerin yerini değiştirmez: kodun yanında boş yer varsa çizilir, bir şeye yaklaşırken sönerek kaybolur.
  if (flags) for (const l of labels) {
    const fw = 0.031 * m, fh = fw * 0.75
    const spot = { x: l.x + l.w + 0.008 * m, y: l.y - size * 0.35 - fh / 2, w: fw, h: fh }
    const free = Math.min(Infinity, ...boxes.filter((b) => b.x !== l.x || b.w !== l.w).map((b) => clearance(spot, b)), ...dots.map((d) => clearance(spot, d)))
    const alpha = l.alpha * smooth(free / (0.012 * m))
    const flag = flagImage(l.cc, fw)
    if (!flag || alpha <= 0) continue
    ctx.globalAlpha = alpha
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(flag, spot.x, spot.y, fw, fh)
    boxes.push(spot)
  }
  ctx.globalAlpha = 1
}

/** Uçağın ekrandaki yönü, radyan (0 = yukarı). */
function heading(projection: GeoProjection, leg: Leg, s: number): number {
  const a = projection(leg.path(Math.max(0, s - 0.002)))!
  const b = projection(leg.path(Math.min(1, s + 0.002)))!
  return Math.atan2(b[0] - a[0], a[1] - b[1])
}

function drawPlane(ctx: Ctx, T: Theme, projection: GeoProjection, scene: Scene, t: number, m: number) {
  const { seg, p } = segmentAt(scene, t)!
  const leg = scene.legs[seg.leg]!
  const next = scene.legs[seg.leg + 1]
  let at: LonLat, angle: number, alpha = 1, lift = 0
  if (seg.kind === 'fly') {
    const s = planeProgress(p)
    at = leg.path(s)
    angle = heading(projection, leg, s)
    lift = Math.sin(Math.PI * s) ** 0.6 || 0
  } else if (seg.kind === 'intro') {
    at = leg.path(0)
    angle = heading(projection, leg, 0)
    alpha = smooth((p - 0.55) / 0.3)
  } else if (seg.kind === 'hold') {
    at = leg.path(1)
    angle = heading(projection, leg, 1)
    if (next?.from === leg.to) {
      // Yerde, bir sonraki uçuşun yönüne döner.
      const d = heading(projection, next, 0) - angle
      angle += Math.atan2(Math.sin(d), Math.cos(d)) * smooth((p - 0.35) / 0.6)
    }
  } else if (seg.kind === 'jump') {
    const prev = scene.legs[seg.leg - 1]!
    const leaving = p < 0.5
    at = leaving ? prev.path(1) : leg.path(0)
    angle = leaving ? heading(projection, prev, 1) : heading(projection, leg, 0)
    alpha = leaving ? 1 - smooth(p / 0.3) : smooth((p - 0.7) / 0.3)
  } else {
    at = leg.path(1)
    angle = heading(projection, leg, 1)
    alpha = 1 - smooth(p / 0.15)
  }
  const xy = alpha > 0 && project(projection, at)
  if (!xy) return

  const size = m * (0.026 + 0.012 * lift)
  ctx.save()
  ctx.translate(xy[0], xy[1])
  ctx.globalAlpha = alpha
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 2)
  glow.addColorStop(0, T.plane.glow[0])
  glow.addColorStop(1, T.plane.glow[1])
  ctx.fillStyle = glow
  ctx.fillRect(-size * 2, -size * 2, size * 4, size * 4)
  ctx.rotate(angle)
  ctx.scale(size, size)
  ctx.fillStyle = T.plane.fill
  ctx.strokeStyle = T.plane.edge
  ctx.lineWidth = 0.14
  ctx.beginPath()
  // Yukarı bakan yolcu uçağı; sağ yarı, sonra ayna görüntüsü.
  const half: [number, number][] = [[0.1, -0.86], [0.13, -0.34], [0.98, 0.26], [0.98, 0.42], [0.13, 0.16], [0.09, 0.62], [0.36, 0.84], [0.36, 0.97], [0, 0.86]]
  ctx.moveTo(0, -1.04)
  for (const [x, y] of half) ctx.lineTo(x, y)
  for (const [x, y] of half.slice(0, -1).reverse()) ctx.lineTo(-x, y)
  ctx.closePath()
  ctx.stroke()
  ctx.fill()
  ctx.restore()
}

// ---- Yazılar ----

const dayMonth = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const num = (n: number) => Math.round(n).toLocaleString('tr-TR')

function text(ctx: Ctx, s: string, x: number, y: number, size: number, weight: number, color: string, maxWidth = Infinity) {
  ctx.font = `${weight} ${size}px ${FONT}`
  const width = ctx.measureText(s).width
  if (width > maxWidth) ctx.font = `${weight} ${(size *= maxWidth / width)}px ${FONT}`
  ctx.fillStyle = color
  ctx.fillText(s, x, y)
  return Math.min(width, maxWidth)
}

/** Sayaç artarken titremesin diye rakamlar eşit genişlikte dizilir. */
function digits(ctx: Ctx, s: string, x: number, y: number, size: number, weight: number, color: string) {
  ctx.font = `${weight} ${size}px ${FONT}`
  ctx.fillStyle = color
  const cell = ctx.measureText('0').width
  for (const c of s) {
    const own = ctx.measureText(c).width
    const isDigit = c >= '0' && c <= '9'
    ctx.fillText(c, x + (isDigit ? (cell - own) / 2 : 0), y)
    x += isDigit ? cell : own
  }
  return x
}

function drawText(ctx: Ctx, T: Theme, scene: Scene, t: number, L: Layout, w: number, h: number) {
  const at = segmentAt(scene, t)
  if (!at) return
  const { seg, p } = at
  const { m, pad } = L
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  const outro = seg.kind === 'outro' ? smooth(p * 4) : 0
  const live = (seg.kind === 'intro' ? smooth((p - 0.75) / 0.25) : 1) * (1 - outro)

  // Yazının altı her zaman okunur kalsın.
  const scrim = (y0: number, y1: number, a: number) => {
    const g = ctx.createLinearGradient(0, y0, 0, y1)
    g.addColorStop(0, `rgba(${T.scrim},0)`)
    g.addColorStop(1, `rgba(${T.scrim},${a})`)
    ctx.fillStyle = g
    ctx.fillRect(0, Math.min(y0, y1), w, Math.abs(y1 - y0))
  }
  ctx.globalAlpha = 1 - outro
  scrim(L.km + m * 0.12, 0, 0.8)
  scrim(L.caption - m * 0.26, h, 0.9)

  if (seg.kind === 'intro') {
    ctx.globalAlpha = smooth(p / 0.12) * (1 - smooth((p - 0.6) / 0.2))
    text(ctx, `${YEAR}`, pad, L.caption - m * 0.02, m * 0.2, 800, T.ink)
    text(ctx, 'uçuşlarım', pad, L.caption + m * 0.07, m * 0.085, 400, T.soft)
  }

  // Km sayacı
  ctx.globalAlpha = live
  const end = digits(ctx, num(kmAt(scene, t)), pad, L.km, m * 0.088, 800, T.ink)
  text(ctx, 'km', end + m * 0.016, L.km, m * 0.044, 500, T.soft)

  // Varış yazısı: inişten hemen önce belirir, bir sonraki kalkışta kaybolur.
  const nextSeg = scene.segments[scene.segments.indexOf(seg) + 1]
  const leg = scene.legs[seg.leg]!
  const room = w - 2 * pad
  const arrival = (l: Leg, alpha: number, slide: number) => {
    if (alpha <= 0) return
    ctx.globalAlpha = alpha
    const y = L.caption + slide * m * 0.03
    text(ctx, l.to.city, pad, y, m * 0.125, 800, T.ink, room)
    const x = pad + text(ctx, l.to.iata, pad, y + m * 0.068, m * 0.052, 800, T.accent)
    if (l.date) text(ctx, dayMonth.format(new Date(`${l.date}T00:00:00Z`)), x + m * 0.028, y + m * 0.068, m * 0.052, 400, T.ink)
  }
  const enroute = (l: Leg, alpha: number) => {
    if (alpha <= 0) return
    ctx.globalAlpha = alpha
    const y = L.caption + m * 0.068, size = m * 0.052
    const x = pad + text(ctx, l.from.iata, pad, y, size, 800, T.ink) + m * 0.02
    ctx.strokeStyle = T.soft
    ctx.lineWidth = m * 0.003
    ctx.beginPath(); ctx.moveTo(x, y - size * 0.33); ctx.lineTo(x + m * 0.07, y - size * 0.33); ctx.stroke()
    text(ctx, l.to.iata, x + m * 0.09, y, size, 800, T.ink)
  }
  if (seg.kind === 'fly') {
    const into = smooth((p - 0.8) / 0.14)
    const prev = scene.segments[scene.segments.indexOf(seg) - 1]
    if (prev?.kind === 'hold') arrival(scene.legs[prev.leg]!, 1 - smooth(p / 0.12), 0)
    enroute(leg, smooth((p - 0.12) / 0.1) * (1 - smooth((p - 0.72) / 0.08)))
    arrival(leg, into, 1 - into)
  } else if (seg.kind === 'hold') {
    arrival(leg, 1, 0)
  } else if (seg.kind === 'jump') {
    arrival(scene.legs[seg.leg - 1]!, 1 - smooth(p / 0.35), 0)
  } else if (!nextSeg) {
    arrival(leg, 1 - smooth(p * 6), 0)
  }

  if (seg.kind === 'outro') drawSummary(ctx, T, scene, p, L)
  ctx.globalAlpha = 1
}

function drawSummary(ctx: Ctx, T: Theme, scene: Scene, p: number, L: Layout) {
  const { m, summary: r } = L
  const { flights, km, airports: ports, countries } = scene.totals
  const rows: [string, number][] = [['Uçuş', flights], ['Kilometre', km], ['Havalimanı', ports], ['Ülke', countries]]
  const reveal = (from: number) => smooth((p - from) / 0.12)

  ctx.globalAlpha = reveal(0.24)
  text(ctx, `${YEAR} uçuşlarım`, r.x, r.y - m * 0.035, m * 0.06, 800, T.ink, r.w)

  const step = r.h / rows.length
  rows.forEach(([label, value], i) => {
    const a = reveal(0.28 + i * 0.05)
    ctx.globalAlpha = a
    const y = r.y + step * i
    ctx.strokeStyle = T.rule
    ctx.lineWidth = m * 0.0018
    ctx.beginPath(); ctx.moveTo(r.x, y); ctx.lineTo(r.x + r.w, y); ctx.stroke()
    const base = y + step * 0.72
    const size = Math.min(step * 0.66, m * 0.085)
    text(ctx, label, r.x, base, size * 0.62, 400, T.soft)
    const shown = num(value * smooth((p - 0.28 - i * 0.05) / 0.25))
    ctx.font = `800 ${size}px ${FONT}`
    ctx.textAlign = 'right'
    text(ctx, shown, r.x + r.w, base, size, 800, i === 1 ? T.accent : T.ink)
    ctx.textAlign = 'left'
  })
}
