import { FORMAT_KEYS, type Format } from './formats'
import { DEFAULT_LOOK, toLook, type Look } from './look'
import { sanitizeFlights, YEAR, type Flight } from './flights'

// #v1=IST-LHR.0314~LHR-IST&b=1x1&t=uydu&s=1
// Varsayılan değerler yazılmaz; b, t ve s olmayan eski bağlantılar bu yüzden eskisi gibi açılır.
// d=20261223 yalnızca Gündüz-Gece'de, tarihsiz uçuş varsa yazılır: gölge başka gün açılınca da aynı yerde durur.
// Bir ara kullanılan g=duz (düz harita) ayarı yok sayılır; o bağlantılar küreyle açılır.
// Başındaki sürüm, biçim ileride değişirse eski bağlantıların açılmaya devam etmesi için.
const PREFIX = 'v1='

export interface SharedRoute { flights: Flight[]; format: Format; look: Look; today?: string }

export function encodeRoute(flights: Pick<Flight, 'from' | 'to' | 'date'>[], format: Format, look: Look = DEFAULT_LOOK, today?: string): string {
  const route = flights
    .map((f) => `${f.from}-${f.to}${f.date ? `.${f.date.slice(5).replace('-', '')}` : ''}`)
    .join('~')
  const params = [
    format !== '9:16' && `&b=${format.replace(':', 'x')}`,
    look.theme !== DEFAULT_LOOK.theme && `&t=${look.theme}`,
    look.borders && '&s=1',
    today && look.theme === 'gunduz' && flights.some((f) => !f.date) && `&d=${today.replaceAll('-', '')}`,
  ]
  return `#${PREFIX}${route}${params.filter(Boolean).join('')}`
}

/** null: adreste rota yok · flights boşsa: rota var ama okunamadı */
export function decodeRoute(hash: string): SharedRoute | null {
  let text = hash.replace(/^#/, '')
  try {
    text = decodeURIComponent(text) // bazı uygulamalar ~ ve = işaretlerini kodlayıp gönderiyor
  } catch {
    // bozuk % dizisi; olduğu gibi okunur
  }
  if (!text.startsWith(PREFIX)) return null
  const [route = '', ...params] = text.slice(PREFIX.length).split('&')
  const flights = route.split('~').map((part) => {
    const m = /^([A-Z]{3})-([A-Z]{3})(?:\.(\d{2})(\d{2}))?/i.exec(part)
    return m && {
      from: m[1]!.toUpperCase(),
      to: m[2]!.toUpperCase(),
      date: m[3] ? `${YEAR}-${m[3]}-${m[4]}` : undefined,
    }
  })
  const param = (name: string) => /^\w+/.exec(params.find((p) => p.startsWith(`${name}=`))?.slice(name.length + 1) ?? '')?.[0].toLowerCase()
  const wanted = param('b')?.replace('x', ':')
  const day = param('d')?.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3') ?? ''
  const today = /^\d{4}-\d\d-\d\d$/.test(day) && !Number.isNaN(Date.parse(day)) ? day : undefined
  return { flights: sanitizeFlights(flights), format: FORMAT_KEYS.find((f) => f === wanted) ?? '9:16', look: toLook(param('t'), param('s')), ...(today && { today }) }
}

export const shareUrl = (flights: Flight[], format: Format, look: Look, today: string): string =>
  `${location.origin}${location.pathname}${encodeRoute(flights, format, look, today)}`

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Pano izni yoksa ya da sayfa https değilse eski yöntem
    const area = document.createElement('textarea')
    area.value = text
    area.style.cssText = 'position:fixed;opacity:0'
    document.body.append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

const asFile = (blob: Blob, name: string) => new File([blob], name, { type: blob.type })

/** Telefon ve tablette sistemin paylaşım menüsü video dosyası kabul ediyor mu? */
export function canShareVideo(): boolean {
  try {
    return matchMedia('(pointer: coarse)').matches
      && !!navigator.canShare?.({ files: [asFile(new Blob(['x'], { type: 'video/mp4' }), 'video.mp4')] })
  } catch {
    return false
  }
}

/** 'needs-tap': tarayıcı, uzun hazırlıktan sonra paylaşım için yeni bir dokunuş istiyor. */
export async function shareVideo(blob: Blob, filename: string): Promise<'shared' | 'cancelled' | 'needs-tap' | 'unsupported'> {
  const data = { files: [asFile(blob, filename)] }
  if (!navigator.canShare?.(data)) return 'unsupported'
  try {
    await navigator.share(data)
    return 'shared'
  } catch (err) {
    const name = err instanceof DOMException ? err.name : ''
    return name === 'AbortError' ? 'cancelled' : name === 'NotAllowedError' ? 'needs-tap' : 'unsupported'
  }
}
