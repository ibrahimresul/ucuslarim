// OurAirports CSV → src/data/airports.json
// Çevrimdışıysak ya da kaynak bozuksa depodaki son JSON'u kullanmaya devam eder.
import { existsSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { cityNames, hubs } from './city-names.mjs'

const SOURCE = 'https://davidmegginson.github.io/ourairports-data/airports.csv'
const OUT = fileURLToPath(new URL('../src/data/airports.json', import.meta.url))

function parseCsv(text) {
  const rows = []
  let row = [], cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') { cell += '"'; i++ }
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else if (c !== '\r') cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows
}

// "Paris (Roissy…)" → "Paris", "Oulu / Oulunsalo" → "Oulu", "Leeds, West Yorkshire" → "Leeds"
const tidyCity = (s) => s.split(/\s*[(/,]/)[0].trim()

const tidyName = (s) =>
  s.replace(/\s+/g, ' ').trim()
    .replace(/(?:International |Regional |Municipal )?Airport$/i, 'Havalimanı')
    .replace(/^Istanbul /, 'İstanbul ')

function convert(csv) {
  const [head, ...rows] = parseCsv(csv)
  const col = Object.fromEntries(head.map((h, i) => [h, i]))
  const countryTr = new Intl.DisplayNames(['tr'], { type: 'region' })
  const countries = {}
  const airports = []
  for (const r of rows) {
    const iata = r[col.iata_code]
    if (r[col.scheduled_service] !== 'yes' || !/^[A-Z]{3}$/.test(iata ?? '')) continue
    const type = r[col.type]
    if (type === 'closed') continue
    const municipality = r[col.municipality]
    const name = tidyName(r[col.name])
    const city = cityNames[iata] ?? (tidyCity(municipality) || name.replace(/ Havalimanı$/, ''))
    const cc = r[col.iso_country]
    countries[cc] ??= countryTr.of(cc)
    const rank = hubs.has(iata) ? 3 : type === 'large_airport' ? 2 : type === 'medium_airport' ? 1 : 0
    const row = [iata, name, city, cc, +(+r[col.latitude_deg]).toFixed(3), +(+r[col.longitude_deg]).toFixed(3), rank]
    if (municipality && municipality !== city) row.push(municipality) // yalnızca arama için
    airports.push(row)
  }
  airports.sort((a, b) => (a[0] < b[0] ? -1 : 1))
  return { countries, airports }
}

try {
  const res = await fetch(SOURCE, { signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = convert(await res.text())
  if (data.airports.length < 3000) throw new Error(`beklenenden az havalimanı: ${data.airports.length}`)
  const json = JSON.stringify(data)
  writeFileSync(OUT, json)
  console.log(`airports.json: ${data.airports.length} havalimanı, ${(json.length / 1024).toFixed(0)} KB`)
} catch (err) {
  if (!existsSync(OUT)) throw err
  console.warn(`Havalimanı verisi güncellenemedi (${err.message}); mevcut airports.json kullanılıyor.`)
}
