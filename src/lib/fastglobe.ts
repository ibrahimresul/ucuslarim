// d3.geoOrthographic ile aynı izdüşüm, yalnızca kara ve sınır çizgileri için.
// d3 her karede her noktayı trigonometriyle döndürüp genel bir kırpma uygular; burada noktalar
// birim vektör olarak hazır durur, kare başına yalnızca birkaç çarpma yapılır.

const DEG = Math.PI / 180

export interface Shape {
  /** Birim vektörler: x, y, z, x, y, z… */
  xyz: Float32Array
  /** Derece: boylam, enlem, boylam, enlem… (yalnızca içeride mi testi için) */
  lonLat: Float32Array
  /** Şekli saran dairenin merkezi (derece) ve açısal yarıçapı (radyan); biliniyorsa gereksiz testleri eler. */
  center?: [number, number]
  radius?: number
}

export interface View {
  lon: number
  lat: number
  radius: number
  cx: number
  cy: number
  width: number
  height: number
}

export function toShape(coordinates: GeoJSON.Position[]): Shape {
  const n = coordinates.length
  const xyz = new Float32Array(n * 3)
  const lonLat = new Float32Array(n * 2)
  coordinates.forEach(([lon, lat], i) => {
    const la = lat! * DEG, lo = lon! * DEG
    xyz[i * 3] = Math.cos(la) * Math.cos(lo)
    xyz[i * 3 + 1] = Math.cos(la) * Math.sin(lo)
    xyz[i * 3 + 2] = Math.sin(la)
    lonLat[i * 2] = lon!
    lonLat[i * 2 + 1] = lat!
  })
  return { xyz, lonLat }
}

/** Nokta halkanın içinde mi? Kuzey kutbuna giden meridyenin halkayı kaç kez kestiğine bakar (kutup denizdir). */
export function contains(shape: Shape, lon: number, lat: number): boolean {
  const c = shape.lonLat
  let inside = false
  for (let i = 0, j = c.length - 2; i < c.length; j = i, i += 2) {
    const a = wrap(c[j]! - lon), b = a + wrap(c[i]! - c[j]!)
    if (a > 0 === b > 0 && (a > 0 || b <= 0)) continue
    const at = c[j + 1]! + ((c[i + 1]! - c[j + 1]!) * a) / (a - b)
    if (at > lat) inside = !inside
  }
  return inside
}

function mayContain(s: Shape, lon: number, lat: number): boolean {
  if (!s.center || s.radius === undefined) return true
  const a = s.center[1] * DEG, b = lat * DEG
  const cos = Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos((s.center[0] - lon) * DEG)
  return Math.acos(Math.max(-1, Math.min(1, cos))) <= s.radius + 0.01
}
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180

type Sink = Pick<CanvasPath, 'moveTo' | 'lineTo' | 'arc' | 'closePath'>

/**
 * Halkaları path'e ekler; 'evenodd' ile doldurulmalı ve küre diskine kırpılmalıdır.
 *
 * Arka yüzdeki noktalar kürenin kenarına itilir. Bu, kürenin arka kutbunu içeren tek halka dışında doğru
 * sonucu verir; o halkada iç ve dış yer değiştirir, bir tam disk eklemek de bunu geri çevirir.
 */
export function addRings(path: Sink, shapes: Shape[], v: View): void {
  const project = projector(v)
  const backLon = wrap(v.lon + 180), backLat = -v.lat
  for (const s of shapes) {
    const { xyz } = s
    let front = false
    const out: number[] = []
    const thin = thinner(v, out)
    for (let i = 0; i < xyz.length; i += 3) {
      project(xyz[i]!, xyz[i + 1]!, xyz[i + 2]!)
      let { x, y } = project
      if (project.depth > 0) front = true
      else {
        const k = (v.radius * 1.02) / (Math.hypot(x, y) || 1)
        x *= k
        y *= k
      }
      thin(v.cx + x, v.cy - y)
    }
    if (!front) continue // tamamı arkada: kenara sıkışan artık çizilmez
    thin(NaN, NaN)
    if (out.length < 6) continue
    path.moveTo(out[0]!, out[1]!)
    for (let i = 2; i < out.length; i += 2) path.lineTo(out[i]!, out[i + 1]!)
    // Halkanın ilk ve son noktası aynıdır, ayrıca kapatmak gerekmez.
    if (mayContain(s, backLon, backLat) && contains(s, backLon, backLat)) {
      path.moveTo(v.cx + v.radius * 1.05, v.cy)
      path.arc(v.cx, v.cy, v.radius * 1.05, 0, 2 * Math.PI)
      path.closePath()
    }
  }
}

/** Açık çizgiler; arka yüzde kalan parçalar atlanır. */
export function addLines(path: Sink, shapes: Shape[], v: View): void {
  const project = projector(v)
  for (const { xyz } of shapes) {
    let px = 0, py = 0, pen = false
    for (let i = 0; i < xyz.length; i += 3) {
      project(xyz[i]!, xyz[i + 1]!, xyz[i + 2]!)
      const x = v.cx + project.x, y = v.cy - project.y
      const visible = project.depth > 0 && x > -50 && y > -50 && x < v.width + 50 && y < v.height + 50
      if (!visible) {
        // Çizgi ekran dışına çıkarken son parçası da çizilsin.
        if (pen && project.depth > 0) path.lineTo(x, y)
        pen = false
      } else if (!pen) {
        path.moveTo(x, y)
        pen = true
      } else if (Math.abs(x - px) + Math.abs(y - py) < 1 && i < xyz.length - 3) {
        continue
      } else path.lineTo(x, y)
      px = x
      py = y
    }
  }
}

interface Projector { (x: number, y: number, z: number): void; x: number; y: number; depth: number }

function projector(v: View): Projector {
  const cl = Math.cos(v.lon * DEG), sl = Math.sin(v.lon * DEG)
  const cp = Math.cos(v.lat * DEG), sp = Math.sin(v.lat * DEG)
  const p = ((x: number, y: number, z: number) => {
    const f = x * cl + y * sl
    p.x = v.radius * (y * cl - x * sl)
    p.y = v.radius * (z * cp - f * sp)
    p.depth = f * cp + z * sp
  }) as Projector
  p.x = p.y = p.depth = 0
  return p
}

/** Aynı piksele düşen ve ekranın hep aynı yanında dışarıda kalan ara noktaları atar. */
function thinner(v: View, out: number[]) {
  let lx = NaN, ly = NaN // son yazılan
  let qx = NaN, qy = NaN // bekleyen
  let side = 0
  const code = (x: number, y: number) => (x < -9 ? 1 : x > v.width + 9 ? 2 : 0) | (y < -9 ? 4 : y > v.height + 9 ? 8 : 0)
  const write = (x: number, y: number) => {
    out.push(x, y)
    lx = x
    ly = y
    side = code(x, y)
    qx = NaN
  }
  return (x: number, y: number) => {
    if (x !== x) { if (qx === qx) write(qx, qy); return }
    if (lx !== lx) return write(x, y)
    const c = code(x, y)
    if (side & c) {
      side &= c
      qx = x
      qy = y
      return
    }
    if (qx === qx) write(qx, qy)
    if (side & c) { side &= c; qx = x; qy = y; return }
    if (c === 0 && Math.abs(x - lx) + Math.abs(y - ly) < 1) return
    write(x, y)
  }
}
