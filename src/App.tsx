import { useCallback, useEffect, useMemo, useState } from 'react'
import { AccountButton } from './components/AccountButton'
import { Composer } from './components/Composer'
import { FlightList } from './components/FlightList'
import { HeroGlobe } from './components/HeroGlobe'
import { SharedPanel } from './components/SharedPanel'
import { Stage } from './components/Stage'
import type { Format } from './lib/formats'
import { flightKm, formatKm, groupByYear, loadFlights, makeFlight, MAX_FLIGHTS, replaceFlight, saveFlights, sortByDate, type Flight } from './lib/flights'
import { loadLook, saveLook, type Look } from './lib/look'
import { decodeRoute, type SharedRoute } from './lib/share'
import { createScene } from './lib/timeline'
import { useAccount } from './useAccount'
import { useAssets } from './useAssets'

const clearHash = () => history.replaceState(null, '', location.pathname + location.search)
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Adresteki rota; okunamayan bağlantı 'broken' döner. */
function readHash(): SharedRoute | 'broken' | null {
  const route = decodeRoute(location.hash)
  return route && route.flights.length === 0 ? 'broken' : route
}

export function App() {
  const assets = useAssets()
  const [initial] = useState(readHash)
  const [shared, setShared] = useState<SharedRoute | null>(initial === 'broken' ? null : initial)
  const [broken, setBroken] = useState(initial === 'broken')
  const [own, setOwn] = useState<Flight[]>(() => sortByDate(loadFlights()))
  // Yeni uçuşların ekleneceği yıl; açılışta uçuşu olan en yeni yıl
  const [ownYear, setOwnYear] = useState(() => (own.length ? Math.max(...own.map((f) => f.year)) : new Date().getFullYear()))
  const ofYear = useMemo(() => own.filter((f) => f.year === ownYear), [own, ownYear])
  const groups = useMemo(() => groupByYear(own), [own])
  // Kürede gösterilen yıl: seçili yılda uçuş yoksa uçuşu olan en yeni yıl
  const viewed = ofYear.length > 0 ? undefined : groups[0]
  // undefined: son uçuşun vardığı yerden devam et · null: yeni kalkış seçilecek · kod: seçilmiş kalkış
  const [originChoice, setOriginChoice] = useState<string | null | undefined>(undefined)
  useEffect(() => saveFlights(own), [own])
  const replaceOwn = useCallback((fs: Flight[]) => setOwn(sortByDate(fs)), [])
  const account = useAccount(own, replaceOwn)

  const flights = shared?.flights ?? viewed?.flights ?? ofYear
  const year = shared?.flights[0]?.year ?? viewed?.year ?? ownYear
  const [format, setFormat] = useState<Format>(shared?.format ?? '9:16')
  // Bağlantıyla gelen görünüm, izleyenin kendi seçimini değiştirmez.
  const [ownLook, setOwnLook] = useState<Look>(loadLook)
  useEffect(() => saveLook(ownLook), [ownLook])
  const look = shared?.look ?? ownLook
  const setLook = (next: Look) => (shared ? setShared({ ...shared, look: next }) : setOwnLook(next))
  // Bağlantıyı açan doğrudan izlemeye başlar.
  const [playing, setPlaying] = useState(shared !== null && !calm())
  const [open, setOpen] = useState(shared !== null)
  const scene = useMemo(() => createScene(flights), [flights])

  /** Liste değişince oynatma durur, önizleme yeni özeti gösterir. */
  const edit = (update: (fs: Flight[]) => Flight[]) => {
    setPlaying(false)
    setOwn((fs) => sortByDate(update(fs)))
  }

  const showYear = (next: number) => {
    setPlaying(false)
    setOwnYear(next)
    setOriginChoice(undefined)
  }
  const isFull = (y: number) => own.filter((f) => f.year === y).length >= MAX_FLIGHTS
  /** Yılı değişen uçuş yeni yılının listesinde gösterilir. */
  const saveFlight = (next: Flight) => {
    edit((fs) => replaceFlight(fs, next))
    if (next.year !== ownYear) showYear(next.year)
  }

  useEffect(() => {
    const onHash = () => {
      const next = readHash()
      setBroken(next === 'broken')
      if (!next || next === 'broken') return
      setShared(next)
      setFormat(next.format)
      setOpen(true)
      setPlaying(!calm())
    }
    // Telefonun geri tuşu siteden çıkmak yerine tam ekran sahneyi kapatsın.
    const onPop = () => { if (!history.state?.stage) { setOpen(false); setPlaying(false) } }
    addEventListener('hashchange', onHash)
    addEventListener('popstate', onPop)
    return () => { removeEventListener('hashchange', onHash); removeEventListener('popstate', onPop) }
  }, [])

  const openStage = () => {
    history.pushState({ stage: true }, '')
    setOpen(true)
    setPlaying(true)
  }
  const close = useCallback(() => {
    if (history.state?.stage) history.back()
    else { setOpen(false); setPlaying(false) }
  }, [])
  const leaveShared = () => {
    clearHash()
    setShared(null)
    setPlaying(false)
    setOpen(false)
  }

  const last = ofYear.at(-1)
  const origin = originChoice === undefined ? (last?.to ?? null) : originChoice
  const full = isFull(ownYear)

  const addFlight = (from: string, to: string) => {
    if (full) return
    edit((fs) => [...fs, makeFlight(from, to, ownYear)])
    setOriginChoice(undefined)
  }

  return (
    <div className="app">
      <AccountButton account={account} />
      <main className="panel">
        <HeroGlobe scene={scene} world={assets.world} />
        <header className="masthead">
          <h1>{shared ? `${year} uçuşları` : 'Uçuşlarım'}</h1>
          <p>{shared ? 'Bu rota seninle bir bağlantıyla paylaşıldı.' : 'Nereden nereye uçtuysan sırayla ekle, gerisini küre anlatsın.'}</p>
        </header>

        {broken && (
          <p className="notice" role="alert">
            Bu bağlantıdaki rota okunamadı. Eksik kopyalanmış olabilir, gönderenden yeniden iste.
            <button type="button" onClick={() => { clearHash(); setBroken(false) }}>Tamam</button>
          </p>
        )}

        {shared ? (
          <SharedPanel
            flights={flights}
            year={year}
            hasOwn={own.length > 0}
            replaces={own.some((f) => f.year === year)}
            onOwn={leaveShared}
            onAdopt={() => { setOwn((fs) => sortByDate([...fs.filter((f) => f.year !== year), ...shared.flights])); setOwnLook(shared.look); showYear(year); leaveShared() }}
          />
        ) : (
          <>
            <Composer
              year={ownYear}
              origin={origin}
              full={full}
              flags={look.flags}
              lastFlight={originChoice === undefined ? last : undefined}
              canCancelFresh={originChoice !== undefined && ofYear.length > 0}
              onPick={(iata) => (origin ? addFlight(origin, iata) : setOriginChoice(iata))}
              onFresh={() => setOriginChoice(null)}
              onCancelFresh={() => setOriginChoice(undefined)}
              onReturn={(f) => addFlight(f.to, f.from)}
            />
            {groups.map((g) => (
              <section key={g.year} className="year-group" aria-label={`${g.year} uçuşları`}>
                <div className="list-head">
                  <h2>{g.year} <small>{g.flights.length} uçuş</small></h2>
                  {groups.length > 1 && (
                    <button type="button" aria-pressed={g.year === year} onClick={() => showYear(g.year)}>
                      {g.year === year ? 'Kürede' : 'Kürede göster'}
                    </button>
                  )}
                  <span>{formatKm(g.flights.reduce((sum, f) => sum + flightKm(f), 0))}</span>
                </div>
                <FlightList flights={g.flights} flags={look.flags} isFull={isFull} onSave={saveFlight} onChange={edit} />
              </section>
            ))}
            {groups.length === 0 && (
              <p className="empty">
                Henüz uçuş yok. İlk kalkış havalimanını seç, sonra nereye uçtuğunu ekle. Her yeni seçim bir önceki varıştan devam eder.
              </p>
            )}
          </>
        )}
      </main>
      <Stage scene={scene} fromLink={shared !== null} flights={flights} assets={assets} format={format} onFormat={setFormat} look={look} onLook={setLook} playing={playing} onPlaying={setPlaying} open={open} onClose={close} />
      {flights.length > 0 && !open && (
        <div className="play-bar">
          <button type="button" className="play" onClick={openStage}>{!shared && groups.length > 1 ? `${year} uçuşlarını oynat` : 'Oynat'}</button>
        </div>
      )}
    </div>
  )
}
