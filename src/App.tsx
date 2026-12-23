import { useCallback, useEffect, useMemo, useState } from 'react'
import { Composer } from './components/Composer'
import { FlightList } from './components/FlightList'
import { HeroGlobe } from './components/HeroGlobe'
import { SharedPanel } from './components/SharedPanel'
import { Stage } from './components/Stage'
import type { Format } from './lib/formats'
import { flightKm, formatKm, loadFlights, makeFlight, MAX_FLIGHTS, saveFlights, YEAR, type Flight } from './lib/flights'
import { loadLook, saveLook, type Look } from './lib/look'
import { decodeRoute, type SharedRoute } from './lib/share'
import { createScene } from './lib/timeline'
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
  const [own, setOwn] = useState<Flight[]>(loadFlights)
  // undefined: son uçuşun vardığı yerden devam et · null: yeni kalkış seçilecek · kod: seçilmiş kalkış
  const [originChoice, setOriginChoice] = useState<string | null | undefined>(undefined)
  useEffect(() => saveFlights(own), [own])

  const flights = shared?.flights ?? own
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
    setOwn(update)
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

  const last = own.at(-1)
  const origin = originChoice === undefined ? (last?.to ?? null) : originChoice
  const totalKm = useMemo(() => own.reduce((sum, f) => sum + flightKm(f), 0), [own])
  const full = own.length >= MAX_FLIGHTS

  const addFlight = (from: string, to: string) => {
    if (full) return
    edit((fs) => [...fs, makeFlight(from, to)])
    setOriginChoice(undefined)
  }

  return (
    <div className="app">
      <main className="panel">
        <HeroGlobe scene={scene} world={assets.world} />
        <header className="masthead">
          <h1>{YEAR} {shared ? 'uçuşları' : 'uçuşlarım'}</h1>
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
            hasOwn={own.length > 0}
            onOwn={leaveShared}
            onAdopt={() => { setOwn(shared.flights); setOwnLook(shared.look); setOriginChoice(undefined); leaveShared() }}
          />
        ) : (
          <>
            <Composer
              origin={origin}
              full={full}
              flags={look.flags}
              lastFlight={originChoice === undefined ? last : undefined}
              canCancelFresh={originChoice !== undefined && own.length > 0}
              onPick={(iata) => (origin ? addFlight(origin, iata) : setOriginChoice(iata))}
              onFresh={() => setOriginChoice(null)}
              onCancelFresh={() => setOriginChoice(undefined)}
              onReturn={(f) => addFlight(f.to, f.from)}
            />
            {own.length > 0 ? (
              <>
                <div className="list-head">
                  <span>{own.length} uçuş</span>
                  <span>{formatKm(totalKm)}</span>
                </div>
                <FlightList flights={own} onChange={edit} />
              </>
            ) : (
              <p className="empty">
                Henüz uçuş yok. İlk kalkış havalimanını seç, sonra nereye uçtuğunu ekle. Her yeni seçim bir önceki varıştan devam eder.
              </p>
            )}
          </>
        )}
        <footer className="credits">
          Uçuşların yalnızca bu cihazda saklanır. Km, havalimanları arasındaki en kısa mesafedir. Veriler: OurAirports, Natural Earth, flag-icons. Uydu görüntüsü: NASA Earth Observatory.
        </footer>
      </main>
      <Stage scene={scene} fromLink={shared !== null} flights={flights} assets={assets} format={format} onFormat={setFormat} look={look} onLook={setLook} playing={playing} onPlaying={setPlaying} open={open} onClose={close} />
      {flights.length > 0 && !open && (
        <div className="play-bar">
          <button type="button" className="play" onClick={openStage}>Oynat</button>
        </div>
      )}
    </div>
  )
}
