import { useId, useRef, useState } from 'react'
import { dateRange, isValidDate, MAX_FLIGHTS, yearOfDate, type Flight } from '../lib/flights'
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
  // Yılı tarih belirler; tarih yoksa uçuş bulunduğu yılda kalır.
  const [year, setYear] = useState(flight.year)
  const dateInput = useRef<HTMLInputElement>(null)
  const id = useId()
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
      <label htmlFor={`${id}-date`}>Tarih (isteğe bağlı)</label>
      <input ref={dateInput} id={`${id}-date`} className="editor-date" type="date" {...dateRange()} defaultValue={flight.date ?? ''} onChange={(e) => setYear(yearOfDate(e.target.value) ?? flight.year)} />
      <p role="status">{problem}</p>
      <div className="editor-actions">
        <button type="submit" className="quiet lit" disabled={problem !== ''}>Kaydet</button>
        <button type="button" className="quiet" onClick={onCancel}>Vazgeç</button>
      </div>
    </form>
  )
}
