import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { getAirport } from '../lib/airports'
import { flightKm, formatKm, isValidDate, YEAR, type Flight } from '../lib/flights'

interface Props {
  flights: Flight[]
  onChange: (update: (fs: Flight[]) => Flight[]) => void
}

export function FlightList({ flights, onChange }: Props) {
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
              linkedPrev={flights[i - 1]?.to === f.from}
              linkedNext={flights[i + 1]?.from === f.to}
              onDate={(date) => onChange((fs) => fs.map((x) => (x.id === f.id ? { ...x, date } : x)))}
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
  linkedPrev: boolean
  linkedNext: boolean
  onDate: (date: string | undefined) => void
  onDelete: () => void
}

function Row({ flight, linkedPrev, linkedNext, onDate, onDelete }: RowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: flight.id })
  const from = getAirport(flight.from)!
  const to = getAirport(flight.to)!
  const label = `${from.city} – ${to.city}`
  const cls = ['flight', linkedPrev && 'linked-prev', linkedNext && 'linked-next', isDragging && 'dragging'].filter(Boolean).join(' ')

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
          min={`${YEAR}-01-01`}
          max={`${YEAR}-12-31`}
          defaultValue={flight.date ?? ''}
          aria-label={`${label} uçuş tarihi (isteğe bağlı)`}
          onChange={(e) => {
            if (isValidDate(e.target.value)) onDate(e.target.value)
            else if (e.target.value === '' && !e.target.validity.badInput) onDate(undefined)
          }}
          />
        </label>
      </div>
      <button type="button" className="delete" onClick={onDelete} aria-label={`${label} uçuşunu sil`}>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M1.5 1.5l9 9m0-9l-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      </button>
    </li>
  )
}
