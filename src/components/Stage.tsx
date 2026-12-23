import { useEffect, useRef, useState } from 'react'
import { download, exportVideo, UnsupportedError, type ExportResult, type Method } from '../lib/export'
import { FlagError, flagsReady, prepareFlags } from '../lib/flags'
import { FORMAT_KEYS, FORMATS, type Format } from '../lib/formats'
import type { Look } from '../lib/look'
import { render } from '../lib/render'
import { canShareVideo, copyText, shareUrl, shareVideo } from '../lib/share'
import { onSurfaceLost, prepareSurface, SurfaceError, surfaceReady, usesPhoto } from '../lib/surface'
import { THEME_KEYS, THEMES } from '../lib/themes'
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
  look: Look
  onLook: (l: Look) => void
  playing: boolean
  onPlaying: (p: boolean) => void
  /** Mobilde sahne tam ekran açılır; masaüstünde hep görünür. */
  open: boolean
  onClose: () => void
}

type Job =
  | { state: 'idle' }
  | { state: 'running'; method: Method | null; done: number }
  | { state: 'done'; result: ExportResult; scene: Scene; format: Format; look: Look }
  | { state: 'failed'; message: string }

const megabytes = (n: number) => (n / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 })
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Temanın uydu görüntüsü; yalnızca o tema seçilince iner. */
function useSurface(theme: Look['theme']) {
  const [state, setState] = useState<{ theme: string; done: number; error: string | null }>({ theme, done: 0, error: null })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => onSurfaceLost(() => setAttempt((n) => n + 1)), [])
  const ready = surfaceReady(theme)
  useEffect(() => {
    if (surfaceReady(theme)) return
    let alive = true
    setState({ theme, done: 0, error: null })
    prepareSurface(theme, (done) => alive && setState({ theme, done, error: null })).then(
      () => alive && setState({ theme, done: 1, error: null }),
      (err) => {
        console.error(err)
        if (alive) setState({ theme, done: 0, error: err instanceof SurfaceError ? err.message : 'Uydu görüntüsü indirilemedi. Bağlantını kontrol et.' })
      },
    )
    return () => { alive = false }
  }, [theme, attempt, ready])
  return { ready, done: state.done, error: ready || state.theme !== theme ? null : state.error, retry: () => setAttempt((n) => n + 1) }
}

/** Rotadaki ülkelerin bayrakları. İnemezse önizleme bayraksız sürer; video hazırlanırken yeniden denenir. */
function useFlags(codes: string[], on: boolean) {
  const [settled, setSettled] = useState<string[] | null>(null)
  useEffect(() => {
    if (!on || flagsReady(codes)) return
    let alive = true
    const done = () => { if (alive) setSettled(codes) }
    prepareFlags(codes).then(done, done)
    return () => { alive = false }
  }, [codes, on])
  return !on || settled === codes || flagsReady(codes)
}

export function Stage({ scene, fromLink, flights, assets, format, onFormat, look, onLook, playing, onPlaying, open, onClose }: Props) {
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
  const surface = useSurface(look.theme)
  const flagsLoaded = useFlags(scene.countries, look.flags)
  const loaded = fontReady && (world !== null || mapError) && surface.ready && flagsLoaded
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
    render(c.getContext('2d', { alpha: false })!, scene, world, now.current, w, h, look)
    if (range.current) range.current.value = String(now.current)
    if (time.current) time.current.textContent = `${clock(now.current)} / ${clock(scene.duration)}`
  }

  // Liste değişince özet karesi gösterilir; eklenen her uçuş haritada hemen görünür.
  // Bağlantıyla gelen rota ise doğrudan baştan oynar; özet önceden görünmesin.
  const autoplay = useRef(playing)
  autoplay.current = playing && fromLink
  useEffect(() => { now.current = autoplay.current ? 0 : scene.duration }, [scene])
  useEffect(() => setLink(null), [scene, format, look])
  useEffect(() => { draw.current() }, [scene, world, fontReady, size, spec, exporting, look, surface.ready, flagsLoaded])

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
        scene, world, format, look, signal: controller.signal,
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
      setJob({ state: 'done', result, scene, format, look })
      if (then === 'download') download(result)
      else await share(result)
    } catch (err) {
      if (controller.signal.aborted) setJob({ state: 'idle' })
      else {
        console.error(err)
        setJob({ state: 'failed', message: err instanceof UnsupportedError ? `${err.message} Güncel Chrome, Edge veya Safari ile dene.` : err instanceof SurfaceError || err instanceof FlagError ? err.message : 'Video oluşturulamadı. Diğer sekmeleri kapatıp yeniden dene.' })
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
    const url = shareUrl(flights, format, look)
    setLink({ state: (await copyText(url)) ? 'copied' : 'failed', url })
  }
  // Liste, biçim ya da görünüm değiştiyse eldeki dosya artık ekrandaki videonun dosyası değildir.
  const ready = job.state === 'done' && job.scene === scene && job.format === format && job.look === look ? job.result : null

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
      <div className="looks">
        <div className="formats themes" role="radiogroup" aria-label="Tema">
          {THEME_KEYS.map((t) => {
            const [ground, land, route] = THEMES[t].swatch
            return (
              <label key={t} title={THEMES[t].label}>
                <input type="radio" name="theme" checked={t === look.theme} disabled={exporting} onChange={() => onLook({ ...look, theme: t })} />
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="11" fill={ground} />
                  <path d="M1.5 15.5C6 11 9 17 14 13s6-3 8.7-3A11 11 0 0 1 1.5 15.5Z" fill={land} />
                  <path d="M5 9.5Q12 3.5 19 10" fill="none" stroke={route} strokeWidth="2.4" strokeLinecap="round" />
                </svg>
                <span>{THEMES[t].label}</span>
              </label>
            )
          })}
        </div>
        <label className="borders">
          <input type="checkbox" checked={look.flags} disabled={exporting} onChange={(e) => onLook({ ...look, flags: e.target.checked })} />
          <span className="long">Ülke bayrakları</span><span className="short" aria-hidden="true">Bayraklar</span>
        </label>
        {usesPhoto(look.theme) && (
          <label className="borders">
            <input type="checkbox" checked={look.borders} disabled={exporting} onChange={(e) => onLook({ ...look, borders: e.target.checked })} />
            <span className="long">Ülke sınırları</span><span className="short" aria-hidden="true">Sınırlar</span>
          </label>
        )}
      </div>
      <div className="frame" ref={box}>
        <canvas ref={canvas} style={{ width: size.w, height: size.h }} role="img" aria-label="Uçuşların küre üzerindeki animasyonu" />
        {mapError && (
          <p className="map-error" role="alert">
            Harita yüklenemedi. Bağlantını kontrol edip <button type="button" onClick={retry}>yeniden dene</button>.
          </p>
        )}
        {!surface.ready && !surface.error && (
          <p className="surface-note" role="status">Uydu görüntüsü iniyor{surface.done > 0 && ` %${Math.floor(surface.done * 100)}`}</p>
        )}
        {surface.error && (
          <p className="map-error" role="alert">
            {surface.error} <button type="button" onClick={surface.retry}>Yeniden dene</button>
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
            <button type="button" className={ready ? 'quiet lit' : 'quiet'} disabled={empty || !world || !loaded} onClick={() => void (ready ? share(ready) : startExport('share'))}>
              Paylaş
            </button>
          )}
          <button type="button" className="quiet" disabled={empty || !world || !loaded} onClick={() => (ready ? download(ready) : void startExport('download'))}>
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
