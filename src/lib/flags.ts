// Ülke bayrakları (flag-icons). Her bayrak ayrı dosyadır; yalnızca gösterilenler iner.
const files = import.meta.glob<string>('/node_modules/flag-icons/flags/4x3/[a-z][a-z].svg', { query: '?url&no-inline', import: 'default', eager: true })
const urls = new Map(Object.entries(files).map(([path, url]) => [path.slice(-6, -4).toUpperCase(), url]))

/** Bayrağı olmayan ülke kodunda undefined; o zaman yalnızca ad gösterilir. */
export const flagUrl = (cc: string): string | undefined => urls.get(cc)

export class FlagError extends Error {}

/** Karmaşık SVG'leri her karede yeniden çizmek yavaştır; bayraklar bir kez bu genişliklere basılır. */
const WIDTHS = [40, 80]
const ready = new Map<string, HTMLCanvasElement[]>()
const pending = new Map<string, Promise<void>>()

async function load(cc: string, url: string): Promise<void> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${cc}: HTTP ${res.status}`)
  // Dosyalarda en ve boy yazmaz; Firefox böyle bir SVG'yi tuvale çizmez.
  const svg = (await res.text()).replace('<svg ', '<svg width="640" height="480" ')
  const blob = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = blob
    await img.decode()
    ready.set(cc, WIDTHS.map((w) => {
      const c = document.createElement('canvas')
      const h = (c.height = (w * 3) / 4)
      c.width = w
      const g = c.getContext('2d')!
      g.beginPath()
      g.roundRect(0, 0, w, h, w * 0.09)
      g.clip()
      g.drawImage(img, 0, 0, w, h)
      // Beyaz bayraklar buzda ve bulutta kaybolmasın.
      g.strokeStyle = 'rgba(0,0,0,.35)'
      g.lineWidth = w * 0.05
      g.stroke()
      return c
    }))
  } finally {
    URL.revokeObjectURL(blob)
  }
}

export const flagsReady = (codes: string[]) => codes.every((cc) => ready.has(cc) || !urls.has(cc))

/** Verilen ülkelerin bayrakları çizilmeye hazır olunca biter; biri bile inemezse hata verir. */
export async function prepareFlags(codes: string[]): Promise<void> {
  const jobs = codes.flatMap((cc) => {
    const url = urls.get(cc)
    if (!url || ready.has(cc)) return []
    let job = pending.get(cc)
    if (!job) pending.set(cc, (job = load(cc, url).finally(() => pending.delete(cc))))
    return [job]
  })
  try {
    await Promise.all(jobs)
  } catch (err) {
    console.warn('Bayrak yüklenemedi:', err)
    throw new FlagError('Ülke bayrakları indirilemedi. Bağlantını kontrol edip yeniden dene ya da bayrakları kapat.')
  }
}

/** width: çizileceği genişlik, piksel. Bayrak yoksa ya da henüz inmediyse null. */
export function flagImage(cc: string, width: number): HTMLCanvasElement | null {
  const sizes = ready.get(cc)
  return sizes ? sizes[WIDTHS.findIndex((w) => w >= width)] ?? sizes.at(-1)! : null
}
