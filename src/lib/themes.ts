// Animasyonun bütün renkleri burada.

/** [renk, kalınlık (kısa kenara oranla), saydamlık] */
export type Stroke = [string, number, number]

/** Vektör çizilen küre ve harita. */
export interface Drawn {
  /** Kürenin çevresindeki parıltı, içten dışa. */
  halo: [string, string, string]
  /** Küre: ortadan kenara. */
  sea: [string, string, string]
  graticule: string
  land: string
  coast: string
  border: string
  /** Şehir ışıkları, 'r,g,b' */
  lights: string
  /** Küreye hacim veren kenar gölgesi: iç, dış. */
  shade: [string, string]
  rim: string
}

export interface Theme {
  label: string
  /** Seçim düğmesindeki örnek: deniz, kara, rota. */
  swatch: [string, string, string]
  /** Dünya ya vektör çizilir ya da uydu fotoğrafıyla kaplanır (surface.ts). */
  drawn: Drawn | null
  /** Fotoğrafın üzerine istenirse çizilen ülke sınırları. */
  borders: string
  sky: [string, string]
  /** 'r,g,b' */
  stars: string
  route: Stroke[]
  /** Uçağın hemen arkasındaki iz. */
  trail: Stroke[]
  stop: { halo: string; dot: string; ring: string; edge: string }
  plane: { fill: string; edge: string; glow: [string, string] }
  ink: string
  soft: string
  accent: string
  rule: string
  /** Yazıların altındaki perde, 'r,g,b' */
  scrim: string
}

/** Fotoğraflı temaların ortak renkleri. */
const photo = {
  drawn: null,
  borders: 'rgba(255,255,255,.62)',
  sky: ['#010206', '#03060d'],
  stars: '236,240,255',
  // Koyu kenar, sarı çizginin çölde, buzda ve bulutta da seçilmesini sağlar.
  route: [['#04080f', 0.0125, 0.42], ['#04080f', 0.008, 0.5], ['#ffd84a', 0.0044, 1]],
  trail: [['#ffd84a', 0.018, 0.2], ['#fffbe6', 0.006, 1]],
  stop: { halo: '#ffd84a', dot: '#fffbe6', ring: '#fffbe6', edge: 'rgba(2,6,12,.85)' },
  plane: { fill: '#ffffff', edge: '#04080f', glow: ['rgba(4,8,15,.45)', 'rgba(4,8,15,0)'] },
  ink: '#ffffff',
  soft: '#c3ccd8',
  accent: '#ffd84a',
  rule: 'rgba(200,215,235,.3)',
  scrim: '1,4,10',
} satisfies Omit<Theme, 'label' | 'swatch'>

export const THEMES = {
  gece: {
    label: 'Gece',
    swatch: ['#0b1333', '#33478c', '#ffb454'],
    drawn: {
      halo: ['rgba(110,150,255,.5)', 'rgba(82,120,235,.22)', 'rgba(60,90,210,0)'],
      sea: ['#111d48', '#0b1333', '#0a102b'],
      graticule: 'rgba(130,155,235,.12)',
      land: '#1d2a57',
      coast: 'rgba(150,175,250,.6)',
      border: 'rgba(140,162,232,.42)',
      lights: '255,217,160',
      shade: ['rgba(5,8,22,0)', 'rgba(5,8,22,.62)'],
      rim: 'rgba(150,180,255,.45)',
    },
    borders: 'rgba(140,162,232,.42)',
    sky: ['#050816', '#0b1230'],
    stars: '223,230,255',
    route: [['#ffb454', 0.032, 0.07], ['#ffb454', 0.018, 0.1], ['#ffb454', 0.009, 0.24], ['#ffc478', 0.0036, 1]],
    trail: [['#ffb454', 0.02, 0.16], ['#fff3dc', 0.0055, 1]],
    stop: { halo: '#ffb454', dot: '#fff3dc', ring: '#fff3dc', edge: 'rgba(8,13,34,.75)' },
    plane: { fill: '#fffaf0', edge: '#0a1028', glow: ['rgba(255,196,110,.5)', 'rgba(255,180,84,0)'] },
    ink: '#eef1ff',
    soft: '#a3afd6',
    accent: '#ffb454',
    rule: 'rgba(150,170,235,.28)',
    scrim: '5,8,22',
  },
  uydu: { ...photo, label: 'Uydu', swatch: ['#12376b', '#5f7d3f', '#ffd84a'] },
  bulutlu: { ...photo, label: 'Bulutlu', swatch: ['#2b5f94', '#eef3f8', '#ffd84a'] },
  gunduz: { ...photo, label: 'Gündüz-Gece', swatch: ['#e08a45', '#0b1024', '#ffd84a'] },
} satisfies Record<string, Theme>

export type ThemeKey = keyof typeof THEMES
export const THEME_KEYS = Object.keys(THEMES) as ThemeKey[]
