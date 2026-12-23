import { useEffect, useRef, useState } from 'react'
import { download, exportVideo, UnsupportedError, type ExportResult, type Method } from '../lib/export'
import { FORMAT_KEYS, FORMATS, type Format } from '../lib/formats'
import { render } from '../lib/render'
import { canShareVideo, copyText, shareUrl, shareVideo } from '../lib/share'
import type { Scene } from '../lib/timeline'
import type { Flight } from '../lib/flights'
import type { Assets } from '../useAssets'

interface Props {
  scene: Scene
  /** Rota paylaşılan bir bağlantıdan mı geldi? */
  fromLink: boolean
  flights: Flight[]
  assets: Assets
  format: Format
  onFormat: (f: Format) => void
  playing: boolean
  onPlaying: (p: boolean) => void
  /** Mobilde sahne tam ekran açılır; masaüstünde hep görünür. */
  open: boolean
  onClose: () => void
}

type Job =
  | { state: 'idle' }
  | { state: 'running'; method: Method | null; done: number }
  | { state: 'done'; result: ExportResult; scene: Scene; format: Format }
  | { state: 'failed'; message: string }

const megabytes = (n: number) => (n / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 })
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function Stage({ scene, fromLink, flights, assets, format, onFormat, playing, onPlaying, open, onClose }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const range = useRef<HTMLInputElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  const playButton = useRef<HTMLButtonElement>(null)
  const now = useRef(0)
  const [job, setJob] = useState<Job>({ state: 'idle' })
  const abort = useRef<AbortController | null>(null)
  const exporting = job.state === 'running'
  const [size, setSize] = useState({ w: 0, h: 0 })
  const spec = FORMATS[format]
  const empty = scene.duration === 0
  const { world, fontReady, mapError, retry } = assets
  const loaded = fontReady && (world !== null || mapError)
  const [sharable] = useState(canShareVideo)
  const [link, setLink] = useState<{ state: 'copied' | 'failed'; url: string } | null>(null)

  // Kutunun içine sığan en büyük çerçeve
  useEffect(() => {
    const el = box.current!
    const fit = () => {
      const k = Math.min(el.clientWidth / spec.w, el.clientHeight / spec.h)
      setSize({ w: Math.floor(spec.w * k), h: Math.floor(spec.h * k) })
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [spec])

  const draw = useRef(() => {})
  draw.current = () => {
    const c = canvas.current
    if (!c || !size.w) return
    const k = Math.min(1, (size.w * devicePixelRatio) / spec.w)
    const w = Math.round(spec.w * k), h = Math.round(spec.h * k)
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
    render(c.getContext('2d', { alpha: false })!, scene, world, now.current, w, h)
    if (range.current) range.current.value = String(now.current)
    if (time.current) time.current.textContent = `${clock(now.current)} / ${clock(scene.duration)}`
  }

  // Liste değişince özet karesi gösterilir; eklenen her uçuş haritada hemen görünür.
  // Bağlantıyla gelen rota ise doğrudan baştan oynar; özet önceden görünmesin.
  const autoplay = useRef(playing)
  autoplay.current = playing && fromLink
  useEffect(() => { now.current = autoplay.current ? 0 : scene.duration }, [scene])
  useEffect(() => setLink(null), [scene, format])
  useEffect(() => { draw.current() }, [scene, world, fontReady, size, spec, exporting])

  useEffect(() => {
    if (!playing || !loaded) return
    if (now.current >= scene.duration) now.current = 0
    let last: number | undefined
    let raf = requestAnimationFrame(function tick(ts) {
      // Sekme arka plandan dönünce ileri atlamasın.
      now.current = Math.min(scene.duration, now.current + Math.min(0.1, (ts - (last ?? ts)) / 1000))
      last = ts
      draw.current()
      if (now.current >= scene.duration) onPlaying(false)
      else raf = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(raf)
  }, [playing, loaded, scene, onPlaying])

  useEffect(() => {
    if (!open) return
    playButton.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !abort.current && onClose()
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [open, onClose])

  useEffect(() => () => abort.current?.abort(), [])

  const startExport = async (then: 'download' | 'share') => {
    if (!world || abort.current) return
    const controller = new AbortController()
    abort.current = controller
    onPlaying(false)
    setJob({ state: 'running', method: null, done: 0 })
    let shown = 0
    try {
      const result = await exportVideo({
        scene, world, format, signal: controller.signal,
        onMethod: (method) => setJob({ state: 'running', method, done: 0 }),
        onProgress: (done, t) => {
          // Önizleme de ilerlemeyi izler; her karede yenilemek dışa aktarmayı yavaşlatırdı.
          const ts = performance.now()
          if (ts - shown < 200 && done < 1) return
          shown = ts
          setJob((j) => (j.state === 'running' ? { ...j, done } : j))
          now.current = t
          draw.current()
        },
      })
      setJob({ state: 'done', result, scene, format })
      if (then === 'download') download(result)
      else await share(result)
    } catch (err) {
      if (controller.signal.aborted) setJob({ state: 'idle' })
      else {
        console.error(err)
        setJob({ state: 'failed', message: err instanceof UnsupportedError ? `${err.message} Güncel Chrome, Edge veya Safari ile dene.` : 'Video oluşturulamadı. Diğer sekmeleri kapatıp yeniden dene.' })
      }
    } finally {
      abort.current = null
    }
  }
  // Hazırlık uzun sürdüyse tarayıcı paylaşım için yeni dokunuş ister; o zaman düğme parlayarak bekler.
  const share = async (result: ExportResult) => {
    if ((await shareVideo(result.blob, result.filename)) === 'unsupported') download(result)
  }
  const copyLink = async () => {
    const url = shareUrl(flights, format)
    setLink({ state: (await copyText(url)) ? 'copied' : 'failed', url })
  }
  // Liste ya da biçim değiştiyse eldeki dosya artık ekrandaki videonun dosyası değildir.
  const ready = job.state === 'done' && job.scene === scene && job.format === format ? job.result : null

  return (
    <section className={open ? 'stage open' : 'stage'} aria-label="Önizleme">
      <div className="stage-top">
        <div className="formats" role="radiogroup" aria-label="Video biçimi">
          {FORMAT_KEYS.map((f) => (
            <label key={f} title={FORMATS[f].hint}>
              <input type="radio" name="format" checked={f === format} disabled={exporting} onChange={() => onFormat(f)} />
              <i style={{ aspectRatio: `${FORMATS[f].w} / ${FORMATS[f].h}` }} aria-hidden="true" />
              {FORMATS[f].label} <small>{f}</small>
            </label>
          ))}
        </div>
        <button type="button" className="close" disabled={exporting} onClick={onClose}>Kapat</button>
      </div>
      <div className="frame" ref={box}>
        <canvas ref={canvas} style={{ width: size.w, height: size.h }} role="img" aria-label="Uçuşların küre üzerindeki animasyonu" />
        {mapError && (
          <p className="map-error" role="alert">
            Harita yüklenemedi. Bağlantını kontrol edip <button type="button" onClick={retry}>yeniden dene</button>.
          </p>
        )}
      </div>
      {exporting ? (
        <div className="exporting">
          <div className="export-row">
            <progress value={job.done} max={1} aria-label="Video hazırlanıyor" />
            <output>%{Math.floor(job.done * 100)}</output>
            <button type="button" className="quiet" onClick={() => abort.current?.abort()}>İptal</button>
          </div>
          <p>
            {job.method === 'recorder'
              ? `Bu tarayıcıda hızlı dışa aktarma yok, video gerçek zamanlı kaydediliyor (${clock(scene.duration)}). Bu sekmeyi açık tut.`
              : sharable ? 'Video hazırlanıyor.' : 'Video hazırlanıyor, bitince kendiliğinden inecek.'}
          </p>
        </div>
      ) : (<>
      <div className="controls">
        <button type="button" className="play" ref={playButton} disabled={empty} onClick={() => onPlaying(!playing)}>
          {playing ? 'Duraklat' : 'Oynat'}
        </button>
        <input
          ref={range} type="range" min={0} max={scene.duration || 1} step={0.01} defaultValue={0} disabled={empty}
          aria-label="Animasyon konumu"
          onChange={(e) => { onPlaying(false); now.current = Number(e.target.value); draw.current() }}
        />
        <span className="time" ref={time} />
      </div>
      <div className="export">
        <div className="export-buttons">
          {sharable && (
            <button type="button" className={ready ? 'quiet lit' : 'quiet'} disabled={empty || !world || !fontReady} onClick={() => void (ready ? share(ready) : startExport('share'))}>
              Paylaş
            </button>
          )}
          <button type="button" className="quiet" disabled={empty || !world || !fontReady} onClick={() => (ready ? download(ready) : void startExport('download'))}>
            {sharable ? 'İndir' : ready ? 'Yeniden indir' : 'Videoyu indir'}
          </button>
          <button type="button" className="quiet" disabled={empty} onClick={() => void copyLink()}>Bağlantıyı kopyala</button>
        </div>
        <p role="status">
          {link?.state === 'copied' && 'Bağlantı kopyalandı. Açan herkes aynı animasyonu izler. '}
          {link?.state === 'failed' && <>Kopyalanamadı, elle seç: <input className="link" readOnly value={link.url} aria-label="Paylaşım bağlantısı" onFocus={(e) => e.target.select()} /></>}
          {ready && (
            <>
              Video hazır: {ready.container}, {megabytes(ready.blob.size)} MB.
              {ready.container === 'WebM' && ' Instagram ve WhatsApp WebM kabul etmeyebilir. MP4 için güncel Chrome, Edge veya Safari kullan.'}
            </>
          )}
          {job.state === 'failed' && job.message}
        </p>
      </div>
      </>)}
    </section>
  )
}
