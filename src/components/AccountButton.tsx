import { useEffect, useRef, useState } from 'react'
import type { Account } from '../useAccount'

export function AccountButton({ account }: { account: Account }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const { state, name, email, photo, saving, error } = account

  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    addEventListener('pointerdown', outside)
    addEventListener('keydown', esc)
    return () => { removeEventListener('pointerdown', outside); removeEventListener('keydown', esc) }
  }, [open])
  useEffect(() => setOpen(false), [state])

  return (
    <div className="account" ref={box}>
      {state === 'in' ? (
        <button type="button" className="avatar" aria-expanded={open} aria-label={`Hesap: ${name}`} onClick={() => setOpen(!open)}>
          {photo ? <img src={photo} alt="" referrerPolicy="no-referrer" /> : name.charAt(0).toLocaleUpperCase('tr')}
        </button>
      ) : (
        <button type="button" className="quiet" disabled={state === 'loading'} onClick={account.signIn}>Giriş yap</button>
      )}
      {error && (
        <p className="account-pop" role="alert">{error} <button type="button" onClick={account.dismiss}>Tamam</button></p>
      )}
      {open && !error && (
        <div className="account-pop">
          <b>{name}</b>
          {email !== name && <small>{email}</small>}
          <small role="status">{saving ? 'Hesabına kaydediliyor…' : 'Uçuşların hesabına kayıtlı.'}</small>
          <button type="button" onClick={account.signOut}>Çıkış yap</button>
        </div>
      )}
    </div>
  )
}
