import { describe, expect, it } from 'vitest'
import { filenameFor, FPS, frameCount, frameTime } from './export'

describe('video kareleri', () => {
  it('süreyi 30 fps kareye böler ve son kareyi bitmiş ekrana denk getirir', () => {
    for (const d of [9.37, 31.2878, 60]) {
      const n = frameCount(d)
      expect(Math.abs(n / FPS - d)).toBeLessThanOrEqual(0.5 / FPS + 1e-9)
      expect(frameTime(0, d)).toBe(0)
      expect(frameTime(n - 1, d)).toBe(d)
      for (let i = 1; i < n; i++) expect(frameTime(i, d)).toBeGreaterThan(frameTime(i - 1, d))
    }
    expect(frameCount(60)).toBe(1800)
  })
  it('dosya adı biçimi ve gerçek uzantıyı taşır', () => {
    expect(filenameFor(2026, '9:16', 'MP4')).toBe('2026-ucuslarim-9x16.mp4')
    expect(filenameFor(2024, '1:1', 'WebM')).toBe('2024-ucuslarim-1x1.webm')
  })
})
