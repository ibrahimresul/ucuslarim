import { useId, useRef, useState } from 'react'
import { getAirport } from '../lib/airports'
import { Flag } from './Flag'
import { MAX_FLIGHTS, type Flight } from '../lib/flights'
import { searchAirports } from '../lib/search'

interface Props {
  origin: string | null
  full: boolean
  flags: boolean
  lastFlight: Flight | undefined
  canCancelFresh: boolean
  onPick: (iata: string) => void
  onFresh: () => void
  onCancelFresh: () => void
  onReturn: (f: Flight) => void
}

export function Composer({ origin, full, flags, lastFlight, canCancelFresh, onPick, onFresh, onCancelFresh, onReturn }: Props) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()

  const results = searchAirports(query)
  const from = origin ? getAirport(origin) : undefined
  const showList = open && query.trim() !== ''

  const pick = (iata: string | undefined) => {
    if (!iata || iata === origin) return
    onPick(iata)
    setQuery('')
    setActive(0)
    input.current?.focus()
  }

  const startFresh = () => {
    onFresh()
    input.current?.focus()
  }

  if (full) return <p className="composer note">En fazla {MAX_FLIGHTS} uçuş eklenebilir. Yeni uçuş için listeden birini sil.</p>

  return (
    <div className="composer">
      <label htmlFor={`${id}-input`}>
        {from ? <><b>{from.city}</b> ({from.iata}) çıkışlı uçuş nereye?</> : 'Nereden kalktın?'}
      </label>
      <div className="combo">
        <input
          ref={input}
          id={`${id}-input`}
          type="text"
          role="combobox"
          aria-expanded={showList}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={showList && results[active] ? `${id}-${active}` : undefined}
          placeholder="Şehir, havalimanı veya kod"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false)
            if (!showList || results.length === 0) return
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((active + 1) % results.length) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((active - 1 + results.length) % results.length) }
            if (e.key === 'Enter') { e.preventDefault(); pick(results[active]?.iata) }
          }}
        />
        {showList && (
          <ul id={`${id}-list`} role="listbox" aria-label="Havalimanları" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
            {results.map((a, i) => (
              <li
                key={a.iata}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                aria-disabled={a.iata === origin}
                onPointerMove={() => setActive(i)}
                onClick={() => pick(a.iata)}
              >
                <span className="code">{a.iata}</span>
                <span className="place">
                  <b>{flags && <Flag cc={a.cc} />}{a.city}</b>
                  <small>{a.iata === origin ? 'Zaten kalkış noktan' : `${a.name}, ${a.country}`}</small>
                </span>
              </li>
            ))}
            {results.length === 0 && <li className="none">“{query.trim()}” için havalimanı bulunamadı. Yalnızca tarifeli seferi olanlar listelenir.</li>}
          </ul>
        )}
      </div>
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
