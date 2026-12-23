export const FORMATS = {
  '9:16': { w: 1080, h: 1920, label: 'Dikey', hint: 'Reels, TikTok, hikâye' },
  '1:1': { w: 1080, h: 1080, label: 'Kare', hint: 'Gönderi' },
  '16:9': { w: 1920, h: 1080, label: 'Yatay', hint: 'YouTube, bilgisayar' },
} as const
export type Format = keyof typeof FORMATS
export const FORMAT_KEYS = Object.keys(FORMATS) as Format[]
