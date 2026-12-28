import { useId, useRef } from 'react'
import { getAirport } from '../lib/airports'
import { AirportCombo } from './AirportCombo'
import { MAX_FLIGHTS, type Flight } from '../lib/flights'

interface Props {
  origin: string | null
  /** Yeni uçuşun ekleneceği yıl */
  year: number
  full: boolean
  flags: boolean
  lastFlight: Flight | undefined
  canCancelFresh: boolean
  onPick: (iata: string) => void
  onFresh: () => void
  onCancelFresh: () => void
  onReturn: (f: Flight) => void
}

export function Composer({ origin, year, full, flags, lastFlight, canCancelFresh, onPick, onFresh, onCancelFresh, onReturn }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const id = useId()

  const from = origin ? getAirport(origin) : undefined

  const startFresh = () => {
    onFresh()
    input.current?.focus()
  }

  if (full) return <p className="composer note">{year} için en fazla {MAX_FLIGHTS} uçuş eklenebilir. Yeni uçuş için listeden birini sil.</p>

  return (
    <div className="composer">
      <label htmlFor={`${id}-input`}>
        {from ? <><b>{from.city}</b> ({from.iata}) çıkışlı uçuş nereye?</> : 'Nereden kalktın?'}
      </label>
      <AirportCombo
        id={id}
        ref={input}
        flags={flags}
        exclude={origin}
        onPick={(iata) => { onPick(iata); input.current?.focus() }}
      />
      <div className="composer-actions">
        {lastFlight && (
          <>
            <button type="button" onClick={() => onReturn(lastFlight)}>Dönüşü ekle: {lastFlight.to} → {lastFlight.from}</button>
            <button type="button" onClick={startFresh}>Başka yerden kalktım</button>
          </>
        )}
        {canCancelFresh && <button type="button" onClick={onCancelFresh}>Vazgeç, son varıştan devam et</button>}
        {!canCancelFresh && !lastFlight && from && <button type="button" onClick={startFresh}>Kalkışı değiştir</button>}
      </div>
    </div>
  )
}
