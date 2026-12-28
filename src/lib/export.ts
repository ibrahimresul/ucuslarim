import { FORMATS, type Format } from './formats'
import { prepareFlags } from './flags'
import type { Look } from './look'
import { prepareSurface, SurfaceError, surfaceReady } from './surface'
import { render } from './render'
import type { Scene } from './timeline'
import type { World } from './world'

export const FPS = 30
const BITRATE = 10_000_000

export type Method = 'webcodecs' | 'recorder'
export interface ExportResult { blob: Blob; filename: string; method: Method; container: 'MP4' | 'WebM' }
export interface ExportOptions {
  scene: Scene
  world: World
  format: Format
  look: Look
  signal: AbortSignal
  /** Seçilen yol belli olduğunda (ve yol değişirse yeniden) çağrılır. */
  onMethod: (m: Method) => void
  /** done: 0–1, t: o an çizilen an (saniye) */
  onProgress: (done: number, t: number) => void
}

/** Videodaki kare sayısı; son kare her zaman animasyonun bitmiş hâlidir. */
export const frameCount = (duration: number) => Math.max(1, Math.round(duration * FPS))
export const frameTime = (i: number, duration: number) => (i >= frameCount(duration) - 1 ? duration : i / FPS)

export const filenameFor = (year: number, format: Format, container: 'MP4' | 'WebM') =>
  `${year}-ucuslarim-${format.replace(':', 'x')}.${container.toLowerCase()}`

export class UnsupportedError extends Error {}

export async function exportVideo(o: ExportOptions): Promise<ExportResult> {
  const lock = await keepAwake()
  try {
    await Promise.all([prepareSurface(o.look.theme), o.look.flags && prepareFlags(o.scene.countries)])
    o.signal.throwIfAborted()
    if (await canUseWebCodecs(o.format)) {
      o.onMethod('webcodecs')
      try {
        return await withMediabunny(o)
      } catch (err) {
        o.signal.throwIfAborted()
        if (err instanceof SurfaceError) throw err
        // Bazı cihazlar destek bildirip kodlarken hata veriyor; o zaman yedek yola geçilir.
        console.warn('WebCodecs başarısız, MediaRecorder deneniyor:', err)
      }
    }
    o.signal.throwIfAborted()
    const mime = recorderMime()
    if (!mime) throw new UnsupportedError('Bu tarayıcı video oluşturmayı desteklemiyor.')
    o.onMethod('recorder')
    return await withMediaRecorder(o, mime)
  } finally {
    lock?.release().catch(() => undefined)
  }
}

/** Doku kaybolduysa (ekran kartı belleği boşaltıldı) eksik kare yazmak yerine dışa aktarma durur. */
function draw(ctx: CanvasRenderingContext2D, { scene, world, look }: ExportOptions, t: number, w: number, h: number) {
  if (!surfaceReady(look.theme)) throw new SurfaceError('Ekran kartı uydu görüntüsünü bellekten attı. Diğer sekmeleri kapatıp yeniden dene.')
  render(ctx, scene, world, t, w, h, look)
}

async function keepAwake(): Promise<WakeLockSentinel | undefined> {
  try {
    return await navigator.wakeLock?.request('screen')
  } catch {
    return undefined // düşük pilde reddedilebilir; dışa aktarmayı engellemez
  }
}

function makeCanvas(format: Format) {
  const { w, h } = FORMATS[format]
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('Tuval oluşturulamadı.')
  return { canvas, ctx, w, h }
}

// ---- WebCodecs + Mediabunny → MP4 (H.264) ----

const loadMediabunny = () => import('mediabunny')

async function canUseWebCodecs(format: Format): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined') return false
  try {
    const { canEncodeVideo, Quality } = await loadMediabunny()
    const { w, h } = FORMATS[format]
    return await canEncodeVideo('avc', { width: w, height: h, frameRate: FPS, quality: new Quality({ bitrate: BITRATE }) })
  } catch {
    return false
  }
}

/** Arayüze nefes aldırır. setTimeout'tan farklı olarak arka plan sekmesinde yavaşlatılmaz. */
const breathe = () => new Promise<void>((resolve) => {
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = () => { port1.close(); resolve() }
  port2.postMessage(0)
})

async function withMediabunny(o: ExportOptions): Promise<ExportResult> {
  const { scene, format, signal, onProgress } = o
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality } = await loadMediabunny()
  const { canvas, ctx, w, h } = makeCanvas(format)
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
  const source = new CanvasSource(canvas, { codec: 'avc', quality: new Quality({ bitrate: BITRATE }), keyFrameInterval: 2 })
  output.addVideoTrack(source, { frameRate: FPS })
  try {
    await output.start()
    const total = frameCount(scene.duration)
    for (let i = 0; i < total; i++) {
      signal.throwIfAborted()
      const t = frameTime(i, scene.duration)
      draw(ctx, o, t, w, h)
      await source.add(i / FPS, 1 / FPS)
      onProgress((i + 1) / total, t)
      if (i % 3 === 0) await breathe()
    }
    await output.finalize()
    signal.throwIfAborted()
  } catch (err) {
    if (output.state !== 'finalized') await output.cancel().catch(() => undefined)
    throw err
  }
  const { buffer } = output.target
  if (!buffer) throw new Error('Video dosyası boş çıktı.')
  return { blob: new Blob([buffer], { type: 'video/mp4' }), filename: filenameFor(scene.year, format, 'MP4'), method: 'webcodecs', container: 'MP4' }
}

// ---- Yedek yol: MediaRecorder, gerçek zamanlı kayıt ----

function recorderMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype)) return undefined
  return [
    'video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E028', 'video/mp4',
    'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm',
  ].find((m) => MediaRecorder.isTypeSupported(m))
}

async function withMediaRecorder(o: ExportOptions, mimeType: string): Promise<ExportResult> {
  const { scene, format, signal, onProgress } = o
  const { canvas, ctx, w, h } = makeCanvas(format)
  draw(ctx, o, 0, w, h)
  const stream = canvas.captureStream(FPS)
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: BITRATE })
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }

  let raf = 0
  let cleanup = () => {}
  try {
    await new Promise<void>((resolve, reject) => {
      let elapsed = 0, last: number | undefined, frame = -1
      const tick = (now: number) => {
        elapsed += last === undefined ? 0 : (now - last) / 1000
        last = now
        const i = Math.floor(elapsed * FPS)
        if (i !== frame) {
          frame = i
          const t = Math.min(scene.duration, i / FPS)
          try { draw(ctx, o, t, w, h) } catch (err) { reject(err); return }
          onProgress(Math.min(1, t / scene.duration), t)
        }
        // Son kare de kayda girsin diye kısa bir pay bırakılır.
        if (elapsed >= scene.duration + 0.1) recorder.stop()
        else raf = requestAnimationFrame(tick)
      }
      // Arka plandaki sekmede çizim durur; kayıt da durmazsa videoda donuk bir bölüm oluşur.
      const onVisibility = () => {
        if (recorder.state === 'inactive') return
        cancelAnimationFrame(raf)
        if (document.hidden) recorder.pause()
        else {
          recorder.resume()
          last = undefined
          raf = requestAnimationFrame(tick)
        }
      }
      const onAbort = () => reject(signal.reason)
      document.addEventListener('visibilitychange', onVisibility)
      signal.addEventListener('abort', onAbort)
      cleanup = () => {
        document.removeEventListener('visibilitychange', onVisibility)
        signal.removeEventListener('abort', onAbort)
      }
      recorder.onstop = () => resolve()
      recorder.onerror = () => reject(new Error('Kayıt sırasında hata oluştu.'))
      recorder.start(1000)
      raf = requestAnimationFrame(tick)
      if (document.hidden) onVisibility()
    })
  } finally {
    cleanup()
    cancelAnimationFrame(raf)
    recorder.onstop = null
    if (recorder.state !== 'inactive') recorder.stop()
    stream.getTracks().forEach((track) => track.stop())
  }

  // Tarayıcı isteneni değil kendi seçtiğini yazabilir; adı gerçek türe göre ver.
  const container = (recorder.mimeType || mimeType).startsWith('video/mp4') ? 'MP4' : 'WebM'
  const raw = new Blob(chunks, { type: container === 'MP4' ? 'video/mp4' : 'video/webm' })
  if (!raw.size) throw new Error('Kayıt boş çıktı.')
  return { blob: await repack(raw, container), filename: filenameFor(scene.year, format, container), method: 'recorder', container }
}

/** MediaRecorder dosyalarında süre bilgisi eksik olur ve ileri sarılamaz; yeniden kodlamadan düzgün paketler. */
async function repack(raw: Blob, container: 'MP4' | 'WebM'): Promise<Blob> {
  try {
    const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, WebMOutputFormat } = await loadMediabunny()
    const input = new Input({ source: new BlobSource(raw), formats: ALL_FORMATS })
    const output = new Output({
      format: container === 'MP4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
      target: new BufferTarget(),
    })
    const conversion = await Conversion.init({ input, output, showWarnings: false })
    if (!conversion.isValid) return raw
    await conversion.execute()
    return output.target.buffer ? new Blob([output.target.buffer], { type: raw.type }) : raw
  } catch {
    return raw // ham dosya da oynatılabilir
  }
}

export function download({ blob, filename }: Pick<ExportResult, 'blob' | 'filename'>): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
