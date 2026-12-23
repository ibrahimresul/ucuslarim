import raw from '../data/airports.json'

export interface Airport {
  iata: string
  name: string
  city: string
  cc: string
  country: string
  lat: number
  lon: number
  /** 3: ana merkez, 0: küçük meydan. Yalnızca arama sıralamasında kullanılır. */
  rank: number
  /** Kaynaktaki yerleşim adı (ör. "Munich"); yalnızca aramada kullanılır. */
  altCity: string
}

type Row = [string, string, string, string, number, number, number, string?]
const data = raw as unknown as { countries: Record<string, string>; airports: Row[] }

export const airports: Airport[] = data.airports.map(([iata, name, city, cc, lat, lon, rank, altCity = '']) => ({
  iata, name, city, cc, lat, lon, rank, altCity,
  country: data.countries[cc] ?? cc,
}))

const byIata = new Map(airports.map((a) => [a.iata, a]))
export const getAirport = (iata: string): Airport | undefined => byIata.get(iata)
