// Küreyi uydu fotoğrafıyla kaplar. Her piksel için d3.geoOrthographic'in tersi alınır; böylece 2D çizilen rotalar ve sınırlar fotoğrafın tam üstüne düşer.
import type { Clearing } from './clearings'
import type { ThemeKey } from './themes'
import type { LonLat } from './timeline'

export interface Shot { lon: number; lat: number; radius: number; cx: number; cy: number }
/** Temaya göre fotoğrafın üzerine eklenenler. */
export interface Sky {
  /** drift: bulutların doğuya kaydığı açı (derece) */
  clouds?: { drift: number; clearings: Clearing[] }
  /** Güneşin tepede olduğu nokta; verilirse karanlık yarıda şehir ışıkları görünür. */
  sun?: LonLat
}

const SIZES = [8192, 4096] as const
type Size = (typeof SIZES)[number]
type Layer = 'uydu' | 'bulut' | 'isik'
const FILES: Record<Layer, Record<Size, () => Promise<{ default: string }>>> = {
  uydu: {
    8192: () => import('../assets/uydu-8192.webp?url'),
    4096: () => import('../assets/uydu-4096.webp?url'),
  },
  bulut: {
    8192: () => import('../assets/bulut-8192.webp?url'),
    4096: () => import('../assets/bulut-4096.webp?url'),
  },
  isik: {
    8192: () => import('../assets/isik-8192.webp?url'),
    4096: () => import('../assets/isik-4096.webp?url'),
  },
}
/** Her katmanın shader'daki doku birimi. */
const UNITS: Record<Layer, number> = { uydu: 0, bulut: 1, isik: 2 }
const LAYERS: Record<ThemeKey, Layer[]> = { gece: [], uydu: ['uydu'], bulutlu: ['uydu', 'bulut'], gunduz: ['uydu', 'isik'] }

/** Fotoğrafın bir pikseli, 1080p karede en çok bu kadar büyütülür; ötesi bulanık görünür. */
export const MAGNIFY = 1.75
/** Yakınlaşma sınırı: ln(yarıçap / kısa kenar). */
export const zoomLimit = (size: number) => Math.log((size / (2 * Math.PI) / 1080) * MAGNIFY)

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}`

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D photo;
uniform vec2 texSize;
uniform vec2 origin;    // çizim alanının sol üst köşesi, gl_FragCoord cinsinden
uniform vec2 center;    // kürenin ortası, piksel
uniform float scale;    // yarıçap, piksel
uniform vec4 turn;      // cos boylam, sin boylam, cos enlem, sin enlem
uniform float air;      // atmosferin kalınlığı, yarıçapa oranla
uniform bool cloudy;
uniform sampler2D cloudMap;
uniform float drift;    // bulutların kayması, tam tura oranla
uniform vec4 clear[3];  // açıklık: yön (birim vektör) ve güç
uniform vec2 clearSize; // açıklığın iç ve dış yarıçapı, radyan
uniform bool sunlit;
uniform sampler2D nightMap;
uniform vec3 sun;       // güneşin yönü (birim vektör)
out vec4 color;

const float PI = 3.141592653589793;

vec3 grade(vec3 c) {
  // Blue Marble koyu bir görüntüdür: ara tonlar açılır, doygunluk biraz artar.
  c = pow(c, vec3(0.80));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 1.08) * 1.04;
  // Sığ denizler görüntüde fazla parlak mavi; gerçeğe yakın, daha derin bir tona çekilir.
  float water = smoothstep(0.04, 0.22, c.b - max(c.r, c.g));
  c = mix(c, mix(vec3(l), c, 0.70) * vec3(0.80, 0.98, 0.86), water);
  return clamp(c, 0.0, 1.0);
}

// Büyütürken doğrusal süzgeçten daha keskin olan Catmull-Rom (dokuz okuma).
vec3 sharp(vec2 uv) {
  vec2 p = uv * texSize, c = floor(p - 0.5) + 0.5, f = p - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 a = (c - 1.0) / texSize, b = (c + w2 / w12) / texSize, d = (c + 2.0) / texSize;
  vec3 s = textureLod(photo, vec2(b.x, b.y), 0.0).rgb * w12.x * w12.y;
  s += textureLod(photo, vec2(a.x, b.y), 0.0).rgb * w0.x * w12.y;
  s += textureLod(photo, vec2(d.x, b.y), 0.0).rgb * w3.x * w12.y;
  s += textureLod(photo, vec2(b.x, a.y), 0.0).rgb * w12.x * w0.y;
  s += textureLod(photo, vec2(b.x, d.y), 0.0).rgb * w12.x * w3.y;
  s += textureLod(photo, vec2(a.x, a.y), 0.0).rgb * w0.x * w0.y;
  s += textureLod(photo, vec2(d.x, a.y), 0.0).rgb * w3.x * w0.y;
  s += textureLod(photo, vec2(a.x, d.y), 0.0).rgb * w0.x * w3.y;
  s += textureLod(photo, vec2(d.x, d.y), 0.0).rgb * w3.x * w3.y;
  return clamp(s, 0.0, 1.0);
}

vec3 look(vec2 uv) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  // 180. meridyende u 1'den 0'a atlar; türev düzeltilmezse orada bulanık bir dikiş görünür.
  dx.x -= floor(dx.x + 0.5);
  dy.x -= floor(dy.x + 0.5);
  float step = max(length(dx * texSize), length(dy * texSize));
  vec3 smoothed = textureGrad(photo, uv, dx, dy).rgb;
  return grade(mix(sharp(uv), smoothed, smoothstep(0.75, 1.1, step)));
}

// Görünen yüzdeki noktanın (doğu, kuzey, derinlik) Dünya üzerindeki yönü
vec3 onEarth(vec2 q) {
  float depth = sqrt(max(0.0, 1.0 - dot(q, q)));
  float f = depth * turn.z - q.y * turn.w;
  return vec3(f * turn.x - q.x * turn.y, f * turn.y + q.x * turn.x, depth * turn.w + q.y * turn.z);
}

float cloudAt(vec3 n, float blur) {
  vec2 uv = vec2(atan(n.y, n.x) / (2.0 * PI) + 0.5 - drift, 0.5 - atan(n.z, length(n.xy)) / PI);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= floor(dx.x + 0.5);
  dy.x -= floor(dy.x + 0.5);
  float c = smoothstep(0.10, 0.92, textureGrad(cloudMap, uv, dx * blur, dy * blur).r);
  float open = 0.0;
  for (int i = 0; i < 3; i++) {
    float away = 2.0 * asin(min(1.0, 0.5 * distance(n, clear[i].xyz)));
    open = max(open, clear[i].w * (1.0 - smoothstep(clearSize.x, clearSize.y, away)));
  }
  return c * (1.0 - 0.92 * open);
}

vec3 withClouds(vec3 ground, vec2 q) {
  // Işık sol üstten gelir; gölge bulutun sağ altına düşer.
  vec2 s = q + vec2(-0.62, 0.78) * 0.0075;
  float far = length(s);
  if (far > 0.9995) s *= 0.9995 / far;
  ground *= 1.0 - 0.42 * cloudAt(onEarth(s), 3.0);
  float c = cloudAt(onEarth(q), 1.0);
  return mix(ground, vec3(0.86, 0.90, 0.95) + 0.13 * c, 0.80 * c);
}

// Black Marble tek kanallıdır: karanlık yerler lacivert ay ışığı, parlak yerler sıcak şehir ışığı olur.
vec3 night(vec2 uv) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= floor(dx.x + 0.5);
  dy.x -= floor(dy.x + 0.5);
  float l = textureGrad(nightMap, uv, dx, dy).r;
  vec3 dark = vec3(0.50, 0.64, 1.18) * min(l, 0.24) + vec3(0.004, 0.007, 0.016);
  float lamp = smoothstep(0.17, 0.95, l);
  return dark * (1.0 - lamp) + mix(vec3(1.0, 0.62, 0.26), vec3(1.0, 0.93, 0.76), lamp) * pow(lamp, 0.85);
}

// e: güneşin yüksekliğinin sinüsü
vec3 withSun(vec3 day, vec2 uv, float e) {
  day *= 0.50 + 0.50 * smoothstep(-0.02, 0.38, e);
  float dusk = exp(-pow((e - 0.015) / 0.085, 2.0));
  day = mix(day, day * vec3(1.30, 0.92, 0.70) + vec3(0.040, 0.018, 0.004), 0.70 * dusk);
  return mix(night(uv), day, smoothstep(-0.13, 0.10, e)) + vec3(0.050, 0.024, 0.010) * dusk;
}

vec4 globe(vec2 p) {
  float r = length(p);
  float edge = (1.0 - r) * scale; // kenara uzaklık, piksel
  float inside = clamp(edge + 0.5, 0.0, 1.0);
  // Küre dışında da türev sürekli kalsın diye en yakın kenar noktası örneklenir.
  vec2 q = r > 0.9995 ? p * (0.9995 / r) : p;
  float depth = sqrt(1.0 - dot(q, q));
  float f = depth * turn.z - q.y * turn.w;
  float z = depth * turn.w + q.y * turn.z;
  vec2 xy = vec2(f * turn.x - q.x * turn.y, f * turn.y + q.x * turn.x);
  vec2 uv = vec2(atan(xy.y, xy.x) / (2.0 * PI) + 0.5, 0.5 - atan(z, length(xy)) / PI);
  vec3 ground = look(uv);
  if (cloudy) ground = withClouds(ground, q);
  float lit = 1.0; // atmosfer karanlık yarıda soluklaşır
  if (sunlit) {
    float e = dot(onEarth(q), sun);
    ground = withSun(ground, uv, e);
    lit = 0.22 + 0.78 * smoothstep(-0.22, 0.20, e);
  }
  // Atmosfer: kenara doğru kalınlaşan mavi pus.
  float rim = 1.0 - depth;
  ground *= 1.0 - 0.32 * pow(rim, 3.0);
  ground = mix(ground, vec3(0.42, 0.66, 1.0), (0.07 * rim + 0.62 * pow(rim, 5.0)) * lit);
  // Dışarıda ince parıltı
  float h = max(0.0, r - 1.0) / air;
  float glow = 0.75 * exp(-5.5 * h) * smoothstep(1.0, 0.55, h) * lit;
  vec4 sky = vec4(vec3(0.30, 0.56, 1.0) * glow, glow * 0.8);
  return mix(sky, vec4(ground, 1.0), inside);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x - origin.x, origin.y - gl_FragCoord.y);
  vec2 p = vec2(px.x - center.x, center.y - px.y) / scale;
  color = globe(p);
}`

interface Engine {
  canvas: HTMLCanvasElement
  gl: WebGL2RenderingContext
  sizes: Size[]
  layers: Partial<Record<Layer, Size>>
  at: (name: string) => WebGLUniformLocation | null
}

let engine: Engine | null = null
let queue: Promise<void> = Promise.resolve()
/** Bellek yetmediği için vazgeçilen 'katman-boyut' çiftleri bir daha denenmez. */
let failed = new Set<string>()

const lost = new Set<() => void>()
/** Ekran kartı dokuyu bellekten atarsa haber verir; dönen işlev dinlemeyi bırakır. */
export function onSurfaceLost(listener: () => void): () => void {
  lost.add(listener)
  return () => { lost.delete(listener) }
}

export class SurfaceError extends Error {}

const live = () => (engine && !engine.gl.isContextLost() ? engine : null)
const missing = (theme: ThemeKey) => LAYERS[theme].filter((l) => !live()?.layers[l])
export const usesPhoto = (theme: ThemeKey) => LAYERS[theme].length > 0
export const surfaceReady = (theme: ThemeKey) => missing(theme).length === 0
/** Işık katmanı küçük boyda kaldıysa yakınlaşma ona göre sınırlanır; bulutlar zaten yumuşaktır. */
export function surfaceLimit(theme: ThemeKey): number | undefined {
  const { uydu, isik } = engine?.layers ?? {}
  return uydu && zoomLimit(theme === 'gunduz' && isik ? Math.min(uydu, isik) : uydu)
}

function start(): Engine {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 16
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false })
  if (!gl) throw new SurfaceError('Bu tarayıcı uydu görüntüsünü çizemiyor. Gece temasını seçebilirsin.')
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader')
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'program')
  gl.useProgram(program)
  const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8
  const sizes = SIZES.filter((s) => s <= max && (s < 8192 || memory >= 4))
  const at = (name: string) => gl.getUniformLocation(program, name)
  gl.uniform1i(at('photo'), UNITS.uydu)
  gl.uniform1i(at('cloudMap'), UNITS.bulut)
  gl.uniform1i(at('nightMap'), UNITS.isik)
  canvas.addEventListener('webglcontextlost', () => {
    if (engine?.canvas !== canvas) return
    engine = null
    lost.forEach((f) => f())
  })
  return { canvas, gl, sizes, layers: {}, at }
}

async function fetchPhoto(url: string, onProgress: (p: number) => void): Promise<Blob> {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)
  const total = Number(res.headers.get('content-length')) || 0
  const parts: BlobPart[] = []
  let got = 0
  const reader = res.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    got += value.length
    if (total) onProgress(Math.min(1, got / total))
  }
  return new Blob(parts, { type: 'image/webp' })
}

async function loadLayer({ gl, sizes, layers }: Engine, layer: Layer, onProgress: (p: number) => void): Promise<void> {
  for (const size of sizes) {
    if (failed.has(`${layer}-${size}`)) continue
    // Ağ hatası burada yukarı çıkar: küçük boyu denemek de işe yaramaz, kullanıcı yeniden dener.
    const blob = await fetchPhoto((await FILES[layer][size]()).default, onProgress)
    const texture = gl.createTexture()
    try {
      const image = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
      gl.activeTexture(gl.TEXTURE0 + UNITS[layer])
      gl.bindTexture(gl.TEXTURE_2D, texture)
      // Bulut ve ışık tek kanallı; belleğin üçte biri yeter.
      if (layer !== 'uydu') gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, image)
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image)
      image.close()
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
      if (aniso) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
      if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw new Error('doku belleğe sığmadı')
      layers[layer] = size
      return
    } catch (err) {
      console.warn(`${layer}: ${size} piksellik doku açılamadı:`, err)
      failed.add(`${layer}-${size}`)
      gl.deleteTexture(texture)
      if (gl.isContextLost()) return // çağıran, eksik katmanları baştan yükler
    }
  }
  failed = new Set()
  throw new SurfaceError('Uydu görüntüsü bu cihazın belleğine sığmadı. Gece temasını seçebilirsin.')
}

async function load(theme: ThemeKey, onProgress: (p: number) => void): Promise<void> {
  const total = missing(theme).length
  for (let todo = missing(theme); todo[0]; todo = missing(theme)) {
    engine = live() ?? start()
    const done = Math.max(0, total - todo.length)
    await loadLayer(engine, todo[0], (p) => onProgress((done + p) / total))
  }
}

/** Temanın dokuları ekran kartında hazır olunca biter; yalnızca eksik olanlar iner. Gece teması hiçbir şey indirmez. */
export function prepareSurface(theme: ThemeKey, onProgress: (p: number) => void = () => {}): Promise<void> {
  if (surfaceReady(theme)) return Promise.resolve()
  // Sırayla: tema hızlı değiştirilirse aynı dosya iki kez inmez.
  const job = queue.then(() => load(theme, onProgress))
  queue = job.catch(() => undefined)
  return job
}

function direction([lon, lat]: LonLat): [number, number, number] {
  const lo = (lon * Math.PI) / 180, la = (lat * Math.PI) / 180
  return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]
}

/** Dünya'yı ctx'in üzerine basar; doku hazır değilse hiçbir şey çizmez ve false döner. */
export function drawSurface(ctx: CanvasRenderingContext2D, shot: Shot, w: number, h: number, m: number, sky?: Sky): boolean {
  const size = live()?.layers.uydu
  if (!engine || !size) return false
  const { canvas, gl, at } = engine
  // Önizleme ile video farklı boyda; tuval yalnızca büyür, her seferinde yeniden ayrılmaz.
  if (canvas.width < w || canvas.height < h) {
    canvas.width = Math.max(canvas.width, w)
    canvas.height = Math.max(canvas.height, h)
  }
  gl.viewport(0, canvas.height - h, w, h)
  gl.uniform2f(at('origin'), 0, canvas.height)
  gl.uniform2f(at('texSize'), size, size / 2)
  const lon = (shot.lon * Math.PI) / 180, lat = (shot.lat * Math.PI) / 180
  gl.uniform2f(at('center'), shot.cx, shot.cy)
  gl.uniform1f(at('scale'), shot.radius)
  gl.uniform1f(at('air'), (0.075 * m) / shot.radius)
  gl.uniform4f(at('turn'), Math.cos(lon), Math.sin(lon), Math.cos(lat), Math.sin(lat))
  const clouds = sky?.clouds, sun = sky?.sun
  const cloudy = clouds !== undefined && engine.layers.bulut !== undefined
  gl.uniform1i(at('cloudy'), cloudy ? 1 : 0)
  if (cloudy) {
    gl.uniform1f(at('drift'), clouds.drift / 360)
    gl.uniform2f(at('clearSize'), (0.055 * m) / shot.radius, (0.24 * m) / shot.radius)
    gl.uniform4fv(at('clear'), [0, 1, 2].flatMap((i) => {
      const c = clouds.clearings[i]
      if (!c) return [0, 0, 0, 0]
      return [...direction(c.at), c.power]
    }))
  }
  const sunlit = sun !== undefined && engine.layers.isik !== undefined
  gl.uniform1i(at('sunlit'), sunlit ? 1 : 0)
  if (sunlit) gl.uniform3fv(at('sun'), direction(sun))
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  ctx.drawImage(canvas, 0, 0, w, h, 0, 0, w, h)
  return true
}
