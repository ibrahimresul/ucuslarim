import { describe, expect, it } from 'vitest'
import { normalize, searchAirports } from './search'

const codes = (q: string, n?: number) => searchAirports(q, n).map((a) => a.iata)

describe('normalize', () => {
  it('Türkçe harfleri sadeleştirir', () => {
    for (const s of ['İstanbul', 'istanbul', 'ISTANBUL', 'ıstanbul', 'İSTANBUL']) expect(normalize(s)).toBe('istanbul')
    expect(normalize('Iğdır Şanlıurfa Çöğü')).toBe('igdir sanliurfa cogu')
  })
})

describe('searchAirports', () => {
  it('istanbul, İstanbul ve IST aynı sonucu bulur', () => {
    const expected = codes('istanbul')
    expect(expected.slice(0, 2)).toEqual(['IST', 'SAW'])
    for (const q of ['İstanbul', 'ISTANBUL', 'ıstanbul']) expect(codes(q)).toEqual(expected)
    expect(codes('IST').slice(0, 2)).toEqual(['IST', 'SAW'])
    expect(codes('ıst')[0]).toBe('IST')
  })
  it('Türkçe ve İngilizce şehir adını bulur', () => {
    for (const q of ['Londra', 'London']) expect(codes(q)).toContain('LHR')
    for (const q of ['Münih', 'munich', 'MUC']) expect(codes(q)[0]).toBe('MUC')
    for (const q of ['izmir', 'İZMİR', 'adnan menderes']) expect(codes(q)[0]).toBe('ADB')
  })
  it('havalimanı adı, çoklu kelime ve ülkeyle arar', () => {
    expect(codes('sabiha gokcen')[0]).toBe('SAW')
    expect(codes('new york kennedy')[0]).toBe('JFK')
    expect(codes('italya', 30)).toContain('FCO')
  })
  it('boş ve eşleşmeyen aramada boş döner', () => {
    expect(codes('  ')).toEqual([])
    expect(codes('qqqqzz')).toEqual([])
  })
})
