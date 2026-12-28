import type { PlainFlight } from './flights'

/** Bu cihazdaki listenin hangi hesaba ait olduğu ve o hesapta en son hangi hâliyle kayıtlı olduğu */
export interface Mark { uid: string; saved: PlainFlight[] }

const key = (f: PlainFlight) => `${f.from}-${f.to}-${f.year}-${f.date ?? ''}`
export const sameFlights = (a: PlainFlight[], b: PlainFlight[]) => a.length === b.length && a.every((f, i) => key(f) === key(b[i]!))

/** a'da olup b'de olmayanlar; aynı uçuş iki kez varsa ikisi ayrı sayılır. */
function minus(a: PlainFlight[], b: PlainFlight[]): PlainFlight[] {
  const left = new Map<string, number>()
  for (const f of b) left.set(key(f), (left.get(key(f)) ?? 0) + 1)
  return a.filter((f) => {
    const n = left.get(key(f)) ?? 0
    if (n > 0) left.set(key(f), n - 1)
    return n === 0
  })
}

/** Cihazdaki ve hesaptaki listeden geçerli olanı bulur. */
export function reconcile(local: PlainFlight[], cloud: PlainFlight[], uid: string, mark: Mark | null): PlainFlight[] {
  // İlk giriş: girişten önce eklenenler hesaptakilere katılır.
  if (!mark) return [...cloud, ...minus(local, cloud)]
  // Cihazdaki liste başka bir hesabın; bu hesaba karışmasın.
  if (mark.uid !== uid) return cloud
  if (sameFlights(local, mark.saved)) return cloud
  if (sameFlights(cloud, mark.saved)) return local
  // İki yanda da değişmiş: buradaki eklemeler ve silmeler hesaptakinin üstüne uygulanır.
  return [...minus(cloud, minus(mark.saved, local)), ...minus(minus(local, mark.saved), minus(cloud, mark.saved))]
}

const KEY = 'ucuslarim-hesap'

export function loadMark(): Mark | null {
  try {
    const mark = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return typeof mark?.uid === 'string' && Array.isArray(mark.saved) ? mark : null
  } catch {
    return null
  }
}

export function saveMark(mark: Mark | null): void {
  try {
    if (mark) localStorage.setItem(KEY, JSON.stringify(mark))
    else localStorage.removeItem(KEY)
  } catch {
    // Kayıt yapılamıyorsa bir sonraki açılışta listeler yeniden birleştirilir.
  }
}
