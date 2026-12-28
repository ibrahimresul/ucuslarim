import { getAirport } from '../lib/airports'
import { flightKm, formatKm, type Flight } from '../lib/flights'

interface Props { flights: Flight[]; year: number; hasOwn: boolean; /** Bu yıl için kayıtlı uçuşu var mı? */ replaces: boolean; onOwn: () => void; onAdopt: () => void }

const day = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' })

/** Bağlantıyla gelen rota: salt okunur. İzleyenin kendi listesine dokunmaz. */
export function SharedPanel({ flights, year, hasOwn, replaces, onOwn, onAdopt }: Props) {
  return (
    <>
      <div className="shared-actions">
        <button type="button" className="play" onClick={onOwn}>{hasOwn ? 'Kendi uçuşlarıma dön' : 'Kendi uçuşlarımı ekle'}</button>
        <button type="button" className="quiet" onClick={() => {
          if (!replaces || confirm(`Kayıtlı ${year} uçuşlarının yerine bu rota geçecek. Devam edilsin mi?`)) onAdopt()
        }}>Bu rotayı düzenle</button>
      </div>
      <div className="list-head">
        <span>{flights.length} uçuş</span>
        <span>{formatKm(flights.reduce((s, f) => s + flightKm(f), 0))}</span>
      </div>
      <ol className="flights read-only" aria-label={`Paylaşılan ${year} uçuşları`}>
        {flights.map((f, i) => (
          <li key={f.id} className={['flight', flights[i - 1]?.to === f.from && 'linked-prev', flights[i + 1]?.from === f.to && 'linked-next'].filter(Boolean).join(' ')}>
            <span className="rail" aria-hidden="true" />
            <div className="route">
              <div className="codes"><span>{f.from}</span><i aria-hidden="true" /><span>{f.to}</span></div>
              <div className="cities">{getAirport(f.from)!.city} – {getAirport(f.to)!.city}</div>
            </div>
            <div className="meta">
              <span className="km">{formatKm(flightKm(f))}</span>
              {f.date && <span className="day">{day.format(new Date(`${f.date}T00:00:00Z`))}</span>}
            </div>
          </li>
        ))}
      </ol>
    </>
  )
}
