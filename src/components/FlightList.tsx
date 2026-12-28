import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useEffect, useRef, useState } from 'react'
import { getAirport } from '../lib/airports'
import { flightKm, formatKm, dateRange, MAX_FLIGHTS, yearOfDate, type Flight } from '../lib/flights'
import { FlightEditor } from './FlightEditor'

interface Props {
  flights: Flight[]
  flags: boolean
  /** Yılda yeni uçuşa yer kalmadı mı? */
  isFull: (year: number) => boolean
  onSave: (flight: Flight) => void
  onChange: (update: (fs: Flight[]) => Flight[]) => void
}

export function FlightList({ flights, flags, isFull, onSave, onChange }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    onChange((fs) => arrayMove(fs, fs.findIndex((f) => f.id === active.id), fs.findIndex((f) => f.id === over.id)))
  }
  const pos = (id: string | number) => flights.findIndex((f) => f.id === id) + 1

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        screenReaderInstructions: { draggable: 'Taşımak için boşluk tuşuna bas, ok tuşlarıyla yerini değiştir, bırakmak için yeniden boşluğa bas. Vazgeçmek için Escape.' },
        announcements: {
          onDragStart: ({ active }) => `${pos(active.id)}. uçuş taşınıyor.`,
          onDragOver: ({ over }) => (over ? `Yeni sıra: ${pos(over.id)}.` : undefined),
          onDragEnd: ({ over }) => (over ? `Uçuş ${pos(over.id)}. sıraya bırakıldı.` : 'Uçuş bırakıldı.'),
          onDragCancel: () => 'Taşıma iptal edildi.',
        },
      }}
    >
      <SortableContext items={flights} strategy={verticalListSortingStrategy}>
        <ol className="flights">
          {flights.map((f, i) => (
            <Row
              key={f.id}
              flight={f}
              flags={flags}
              linkedPrev={flights[i - 1]?.to === f.from}
              linkedNext={flights[i + 1]?.from === f.to}
              isFull={isFull}
              onSave={onSave}
              onDate={(date) => onSave({ ...f, date, year: yearOfDate(date) ?? f.year })}
              onDelete={() => onChange((fs) => fs.filter((x) => x.id !== f.id))}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}

interface RowProps {
  flight: Flight
  flags: boolean
  linkedPrev: boolean
  linkedNext: boolean
  isFull: (year: number) => boolean
  onSave: (flight: Flight) => void
  onDate: (date: string | undefined) => void
  onDelete: () => void
}

function Row({ flight, flags, linkedPrev, linkedNext, isFull, onSave, onDate, onDelete }: RowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: flight.id })
  const [editing, setEditing] = useState(false)
  const editButton = useRef<HTMLButtonElement>(null)
  const wasEditing = useRef(false)
  // Düzenleme kapanınca odak, açıldığı düğmeye döner.
  useEffect(() => {
    if (wasEditing.current && !editing) editButton.current?.focus()
    wasEditing.current = editing
  }, [editing])
  const from = getAirport(flight.from)!
  const to = getAirport(flight.to)!
  // Klavyeyle yazarken satır yer değiştirmesin; tarih kutudan çıkınca işlenir.
  const typing = useRef(false)
  const commitDate = (box: HTMLInputElement) => {
    if (box.value === (flight.date ?? '')) return
    box.setCustomValidity('')
    const year = yearOfDate(box.value)
    if (year && year !== flight.year && isFull(year)) {
      box.value = flight.date ?? ''
      box.setCustomValidity(`${year} yılında zaten ${MAX_FLIGHTS} uçuş var.`)
      box.reportValidity()
    } else if (year) onDate(box.value)
    else if (box.value === '' && !box.validity.badInput) onDate(undefined)
  }
  const label = `${from.city} – ${to.city}`
  const cls = ['flight', linkedPrev && 'linked-prev', linkedNext && 'linked-next', isDragging && 'dragging'].filter(Boolean).join(' ')

  if (editing) {
    return (
      <li ref={setNodeRef} className="flight editing" style={{ transform: CSS.Translate.toString(transform), transition }}>
        <FlightEditor flight={flight} flags={flags} isFull={isFull} onSave={(next) => { onSave(next); setEditing(false) }} onCancel={() => setEditing(false)} />
      </li>
    )
  }

  return (
    <li ref={setNodeRef} className={cls} style={{ transform: CSS.Translate.toString(transform), transition }}>
      <button type="button" className="grip" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-roledescription="sıralanabilir uçuş" aria-label={`${label} uçuşunu taşı`}>
        <svg viewBox="0 0 10 16" width="10" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="2" cy="3" r="1.3" /><circle cx="8" cy="3" r="1.3" /><circle cx="2" cy="8" r="1.3" /><circle cx="8" cy="8" r="1.3" /><circle cx="2" cy="13" r="1.3" /><circle cx="8" cy="13" r="1.3" /></g></svg>
      </button>
      <span className="rail" aria-hidden="true" />
      <div className="route">
        <div className="codes"><span>{from.iata}</span><i aria-hidden="true" /><span>{to.iata}</span></div>
        <div className="cities">{label}</div>
      </div>
      <div className="meta">
        <span className="km">{formatKm(flightKm(flight))}</span>
        <label className={flight.date ? 'date' : 'date unset'}>
          <span aria-hidden="true">Tarih ekle</span>
          <input
          type="date"
          onClick={(e) => { try { e.currentTarget.showPicker() } catch { /* desteklenmiyorsa elle yazılır */ } }}
          {...dateRange()}
          defaultValue={flight.date ?? ''}
          aria-label={`${label} uçuş tarihi`}
          onKeyDown={(e) => { typing.current = true; if (e.key === 'Enter') commitDate(e.currentTarget) }}
          onPointerDown={() => { typing.current = false }}
          onChange={(e) => { if (!typing.current) commitDate(e.target) }}
          onBlur={(e) => { typing.current = false; commitDate(e.target) }}
          />
        </label>
      </div>
      <div className="actions">
        <button type="button" className="edit" ref={editButton} onClick={() => setEditing(true)} aria-label={`${label} uçuşunu düzenle`} title="Düzenle">
          <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M2.5 13.5l.7-3.2 7.6-7.6a1.4 1.4 0 0 1 2 0l.5.5a1.4 1.4 0 0 1 0 2l-7.6 7.6zM9.6 3.9l2.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <button type="button" className="delete" onClick={onDelete} aria-label={`${label} uçuşunu sil`}>
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M1.5 1.5l9 9m0-9l-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
      </div>
    </li>
  )
}
