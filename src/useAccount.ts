import { useCallback, useEffect, useRef, useState } from 'react'
import { firebaseConfig } from './firebaseConfig'
import { plainFlights, sanitizeFlights, type Flight, type PlainFlight } from './lib/flights'
import { loadMark, reconcile, sameFlights, saveMark, type Mark } from './lib/sync'

type Cloud = typeof import('./lib/cloud')
export interface Account {
  /** loading: oturum aranıyor · out: giriş yapılmamış · in: giriş yapılmış */
  state: 'loading' | 'out' | 'in'
  name: string
  email: string
  photo: string | null
  saving: boolean
  error: string | null
  signIn: () => void
  signOut: () => void
  dismiss: () => void
}

const configured = Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId)

const MESSAGES: Record<string, string | null> = {
  'auth/popup-closed-by-user': null,
  'auth/cancelled-popup-request': null,
  'auth/popup-blocked': 'Tarayıcı giriş penceresini engelledi. Açılır pencerelere izin verip yeniden dene.',
  'auth/unauthorized-domain': 'Bu adres Firebase\'de yetkili değil. Authentication ayarlarında yetkili alan adlarına ekle.',
  'auth/operation-not-allowed': 'Google ile giriş Firebase\'de açılmamış.',
  'auth/configuration-not-found': 'Firebase\'de Authentication henüz başlatılmamış.',
  'auth/network-request-failed': 'Bağlantı kurulamadı. İnternetini kontrol et.',
  'permission-denied': 'Hesaptaki uçuşlara erişilemedi. Firestore kurallarını kontrol et.',
}
function explain(err: unknown, fallback: string): string | null {
  console.error(err)
  const message = MESSAGES[(err as { code?: string } | null)?.code ?? '']
  return message === undefined ? fallback : message
}

/** Google hesabıyla giriş ve uçuşların hesapla eşitlenmesi. Giriş yapılmazsa her şey yalnızca bu cihazda kalır. */
export function useAccount(own: Flight[], setOwn: (flights: Flight[]) => void): Account {
  const [cloud, setCloud] = useState<Cloud | null>(null)
  const [user, setUser] = useState<import('./lib/cloud').User | null | undefined>(configured ? undefined : null)
  /** Hesaptaki liste okunmadan üstüne yazılmasın. */
  const [ready, setReady] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const local = useRef<PlainFlight[]>([])
  const mark = useRef<Mark | null>(null)
  const sent = useRef<PlainFlight[] | null>(null)
  local.current = plainFlights(own)

  const setMark = (next: Mark | null) => { mark.current = next; saveMark(next) }

  useEffect(() => {
    if (!configured) return
    let stop: (() => void) | undefined
    let alive = true
    import('./lib/cloud').then((c) => {
      if (!alive) return
      setCloud(c)
      let previous: string | null = null
      stop = c.watchUser((next) => {
        setReady(false)
        setSaving(false)
        setUser(next)
        // Çıkış yapıldı: hesaba kaydedilmiş liste ortak bilgisayarda kalmasın.
        if (!next && previous && mark.current?.uid === previous && sameFlights(local.current, mark.current.saved)) {
          setMark(null)
          setOwn([])
        }
        previous = next?.uid ?? null
      })
    }, (err) => { if (alive) { setUser(null); setError(explain(err, 'Giriş hizmeti yüklenemedi. Sayfayı yenileyip yeniden dene.')) } })
    return () => { alive = false; stop?.() }
  }, [setOwn])

  const uid = user?.uid
  useEffect(() => {
    if (!cloud || !uid) return
    mark.current = loadMark()
    sent.current = null
    return cloud.watchFlights(uid, (remote) => {
      // Kendi yazdığımızın yankısı; bu arada yapılan yeni değişiklik onun üstüne sayılır.
      if (sent.current && sameFlights(remote, sent.current)) setMark({ uid, saved: remote })
      const next = reconcile(local.current, remote, uid, mark.current)
      setMark({ uid, saved: remote })
      if (!sameFlights(next, local.current)) {
        local.current = next
        setOwn(sanitizeFlights(next))
      }
      setReady(true)
    }, (err) => setError(explain(err, 'Hesaptaki uçuşlar okunamadı. Sayfayı yenileyip yeniden dene.')))
  }, [cloud, uid, setOwn])

  const store = useCallback(async (c: Cloud, id: string) => {
    const flights = local.current
    sent.current = flights
    await c.storeFlights(id, flights)
    if (sent.current === flights) setMark({ uid: id, saved: flights })
  }, [])

  // Değişiklikler kısa bir beklemeyle hesaba yazılır.
  useEffect(() => {
    if (!cloud || !uid || !ready) return
    if (mark.current && sameFlights(local.current, mark.current.saved)) { setSaving(false); return }
    setSaving(true)
    let alive = true
    const timer = setTimeout(() => {
      store(cloud, uid).then(
        () => { if (alive) { setSaving(false); setError(null) } },
        (err) => { if (alive) { setSaving(false); setError(explain(err, 'Uçuşlar hesaba kaydedilemedi. Bu cihazda duruyor.')) } },
      )
    }, 600)
    return () => { alive = false; clearTimeout(timer) }
  }, [cloud, uid, ready, own, store])

  const signIn = () => {
    setError(null)
    if (!configured) return setError('Firebase ayarları henüz girilmemiş: src/firebaseConfig.ts')
    cloud?.signInWithGoogle().catch((err) => setError(explain(err, 'Giriş yapılamadı. Yeniden dene.')))
  }

  const signOut = async () => {
    if (!cloud || !uid) return
    setError(null)
    try {
      // Kaydedilmemiş değişiklik varsa çıkmadan önce yazılır; çevrimdışıyken sonsuza dek beklenmez.
      if (ready && !(mark.current && sameFlights(local.current, mark.current.saved))) {
        await Promise.race([store(cloud, uid), new Promise((_, no) => setTimeout(() => no(new Error('zaman aşımı')), 8000))])
      }
      await cloud.leave()
    } catch (err) {
      setError(explain(err, 'Son değişiklikler hesaba kaydedilemediği için çıkış yapılmadı. İnternetini kontrol et.'))
    }
  }

  return {
    state: user === undefined ? 'loading' : user ? 'in' : 'out',
    name: user?.displayName || user?.email || '',
    email: user?.email ?? '',
    photo: user?.photoURL ?? null,
    saving: saving || (!!user && !ready),
    error,
    signIn,
    signOut: () => void signOut(),
    dismiss: () => setError(null),
  }
}
