import { useState, type Ref } from 'react'
import { getAirport } from '../lib/airports'
import { searchAirports } from '../lib/search'
import { Flag } from './Flag'

interface Props {
  id: string
  ref?: Ref<HTMLInputElement>
  flags: boolean
  /** Seçili havalimanı; arama yazılmadığında kutuda görünür. */
  selected?: string | null
  /** Listede görünen ama seçilemeyen havalimanı */
  exclude?: string | null
  autoFocus?: boolean
  onPick: (iata: string) => void
  /** Yazı değişti: önceki seçim artık geçerli değil. */
  onType?: () => void
}

export function AirportCombo({ id, ref, flags, selected, exclude, autoFocus, onPick, onType }: Props) {
  // null: arama yok, varsa seçili havalimanı gösterilir
  const [query, setQuery] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  const text = query ?? ''
  const results = searchAirports(text)
  const current = selected ? getAirport(selected) : undefined
  const showList = open && text.trim() !== ''

  const pick = (iata: string | undefined) => {
    if (!iata || iata === exclude) return
    onPick(iata)
    setQuery(null)
    setActive(0)
  }

  return (
    <div className="combo">
      <input
        ref={ref}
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
        autoFocus={autoFocus}
        value={query ?? (current ? `${current.city} (${current.iata})` : '')}
        onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); onType?.() }}
        onFocus={(e) => { setOpen(true); if (current) e.currentTarget.select() }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && showList) { e.preventDefault(); setOpen(false) }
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
              aria-disabled={a.iata === exclude}
              onPointerMove={() => setActive(i)}
              onClick={() => pick(a.iata)}
            >
              <span className="code">{a.iata}</span>
              <span className="place">
                <b>{flags && <Flag cc={a.cc} />}{a.city}</b>
                <small>{a.iata === exclude ? 'Zaten kalkış noktan' : `${a.name}, ${a.country}`}</small>
              </span>
            </li>
          ))}
          {results.length === 0 && <li className="none">“{text.trim()}” için havalimanı bulunamadı. Yalnızca tarifeli seferi olanlar listelenir.</li>}
        </ul>
      )}
    </div>
  )
}
