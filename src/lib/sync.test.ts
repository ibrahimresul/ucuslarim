import { describe, expect, it } from 'vitest'
import type { PlainFlight } from './flights'
import { reconcile } from './sync'

const f = (to: string, year = 2026): PlainFlight => ({ from: 'IST', to, year })
const [a, b, c, d] = [f('LHR'), f('CDG'), f('BER'), f('ESB')] as const

describe('hesapla eşitleme', () => {
  it('ilk girişte cihazdakileri hesaba katar, aynı uçuşu çoğaltmaz', () => {
    expect(reconcile([a, b], [], 'u', null)).toEqual([a, b])
    expect(reconcile([], [a], 'u', null)).toEqual([a])
    expect(reconcile([a, b], [c, a], 'u', null)).toEqual([c, a, b])
    expect(reconcile([a, a], [a], 'u', null)).toEqual([a, a])
  })
  it('cihazda değişiklik yoksa hesaptakini alır; başka cihazda silinen geri gelmez', () => {
    expect(reconcile([a, b], [a], 'u', { uid: 'u', saved: [a, b] })).toEqual([a])
  })
  it('yalnızca cihaz değiştiyse cihazdakini korur, sıra değişikliği dahil', () => {
    expect(reconcile([b, a], [a, b], 'u', { uid: 'u', saved: [a, b] })).toEqual([b, a])
    expect(reconcile([], [a], 'u', { uid: 'u', saved: [a] })).toEqual([])
  })
  it('iki yanda da değiştiyse hiçbir eklemeyi kaybetmez, silmeleri uygular', () => {
    expect(reconcile([b, c], [a, b, d], 'u', { uid: 'u', saved: [a, b] })).toEqual([b, d, c])
    expect(reconcile([a, c], [a, c, d], 'u', { uid: 'u', saved: [a] })).toEqual([a, c, d])
  })
  it('başka hesabın uçuşlarını karıştırmaz', () => {
    expect(reconcile([a, b], [c], 'u', { uid: 'x', saved: [a] })).toEqual([c])
  })
})
