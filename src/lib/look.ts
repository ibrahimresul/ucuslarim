import { THEME_KEYS, type ThemeKey } from './themes'

export interface Look {
  theme: ThemeKey
  /** Uydu fotoğrafının üzerine ülke sınırları çizilsin mi? */
  borders: boolean
}
export const DEFAULT_LOOK: Look = { theme: 'gece', borders: false }

/** Kaldırılan temalar; onlarla kopyalanmış bağlantılar ve kayıtlı seçimler Uydu ile açılır. */
const RETIRED = ['atlas', 'vintage', 'minimal', 'gunduz']

/** Tanınmayan değerler (eski ya da bozuk kayıt) varsayılana döner. */
export const toLook = (theme: unknown, borders: unknown): Look => ({
  theme: RETIRED.includes(theme as string) ? 'uydu' : THEME_KEYS.find((t) => t === theme) ?? DEFAULT_LOOK.theme,
  borders: borders === true || borders === '1',
})

const KEY = 'ucuslarim-gorunum'

export function loadLook(): Look {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return toLook(saved?.theme, saved?.borders)
  } catch {
    return DEFAULT_LOOK
  }
}

export function saveLook(look: Look): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(look))
  } catch {
    // Kayıt yapılamazsa seçim yalnızca bu oturumda geçerli olur.
  }
}
