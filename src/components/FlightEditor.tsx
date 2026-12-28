import { useId, useRef, useState } from 'react'
import { dateRange, isValidDate, MAX_FLIGHTS, moveDate, yearOfDate, yearOptions, type Flight } from '../lib/flights'
import { AirportCombo } from './AirportCombo'

interface Props {
  flight: Flight
  flags: boolean
  isFull: (year: number) => boolean
  onSave: (flight: Flight) => void
  onCancel: () => void
}

export function FlightEditor({ flight, flags, isFull, onSave, onCancel }: Props) {
  // null: kutuya yazıldı ama listeden henüz havalimanı seçilmedi
  const [from, setFrom] = useState<string | null>(flight.from)
  const [to, setTo] = useState<string | null>(flight.to)
  const [year, setYear] = useState(flight.year)
  const dateInput = useRef<HTMLInputElement>(null)
  const id = useId()
  const years = yearOptions()
  if (!years.includes(flight.year)) years.unshift(flight.year)
  const problem = !from || !to ? 'Listeden bir havalimanı seç.' : from === to ? 'Kalkış ve varış aynı olamaz.'
    : year !== flight.year && isFull(year) ? `${year} yılında zaten ${MAX_FLIGHTS} uçuş var.` : ''

  return (
    <form
      className="editor"
      aria-label="Uçuşu düzenle"
      onSubmit={(e) => {
        e.preventDefault()
        if (!from || !to || problem) return
        const day = dateInput.current?.value
        onSave({ ...flight, from, to, year, date: isValidDate(day, year) ? day : undefined })
      }}
      onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) onCancel() }}
    >
      <label htmlFor={`${id}-from-input`}>Nereden</label>
      <AirportCombo id={`${id}-from`} flags={flags} selected={from} autoFocus onPick={setFrom} onType={() => setFrom(null)} />
      <label htmlFor={`${id}-to-input`}>Nereye</label>
      <AirportCombo id={`${id}-to`} flags={flags} selected={to} onPick={setTo} onType={() => setTo(null)} />
      <div className="editor-when">
        <div>
          <label htmlFor={`${id}-year`}>Yıl</label>
          <select
            id={`${id}-year`}
            className="editor-date"
            value={year}
            onChange={(e) => {
              const next = Number(e.target.value)
              if (dateInput.current) dateInput.current.value = moveDate(dateInput.current.value, next) ?? ''
              setYear(next)
            }}
          >
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-date`}>Tarih (isteğe bağlı)</label>
          <input ref={dateInput} id={`${id}-date`} className="editor-date" type="date" {...dateRange()} defaultValue={flight.date ?? ''} onChange={(e) => setYear((y) => yearOfDate(e.target.value) ?? y)} />
        </div>
      </div>
      <p role="status">{problem}</p>
      <div className="editor-actions">
        <button type="submit" className="quiet lit" disabled={problem !== ''}>Kaydet</button>
        <button type="button" className="quiet" onClick={onCancel}>Vazgeç</button>
      </div>
    </form>
  )
}
