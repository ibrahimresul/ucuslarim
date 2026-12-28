// Firebase ile konuşan tek dosya. Yalnızca ayar girilmişse ve ayrı bir parça olarak yüklenir.
import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth'
import { doc, getFirestore, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { firebaseConfig } from '../firebaseConfig'
import { plainFlights, sanitizeFlights, type PlainFlight } from './flights'

export type { User }

const app = initializeApp(firebaseConfig)
const auth = getAuth(app)
auth.languageCode = 'tr'
const db = getFirestore(app)

const userDoc = (uid: string) => doc(db, 'users', uid)

export const watchUser = (onUser: (user: User | null) => void) => onAuthStateChanged(auth, onUser)

export async function signInWithGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  await signInWithPopup(auth, provider)
}

export const leave = () => signOut(auth)

/** Hesaptaki uçuşları izler; yalnızca sunucunun onayladığı hâli bildirir. */
export const watchFlights = (uid: string, onFlights: (flights: PlainFlight[]) => void, onError: (err: unknown) => void) =>
  onSnapshot(userDoc(uid), { includeMetadataChanges: true }, (snap) => {
    if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return
    onFlights(plainFlights(sanitizeFlights(snap.data()?.flights)))
  }, onError)

export const storeFlights = (uid: string, flights: PlainFlight[]) =>
  setDoc(userDoc(uid), { flights, updatedAt: serverTimestamp() })
