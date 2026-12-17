// Login-siden: Face ID (passkey), e-mail/adgangskode eller brug uden login.
import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Scene } from '../components/Scene'
import { dayPart, seasonOf, todayIso } from '../lib/dates'
import { supabase } from '../lib/supabase'
import {
  createFamily, joinFamily, supportFamily, setNewPassword, hasLocalPasskey, platformPasskeyAvailable, registerPasskey, setSkippedLogin, signInWithPasskey,
} from '../lib/auth'
import { Modal, toast } from '../components/ui'

export function biometricName(): string {
  const ua = navigator.userAgent
  if (/iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'Face ID'
  if (/Macintosh/.test(ua)) return 'Touch ID'
  return 'fingeraftryk'
}

type Mode = 'start' | 'email' | 'signup' | 'reset'

export function Login({ session, onSkip }: { session: Session | null; onSkip: () => void }) {
  const [mode, setMode] = useState<Mode>('start')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [name, setName] = useState('')
  const [famName, setFamName] = useState('Kolmers')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const bio = biometricName()
  const [platformOk, setPlatformOk] = useState(false)
  useEffect(() => { platformPasskeyAvailable().then(setPlatformOk) }, [])
  const known = hasLocalPasskey()

  // Passkey-forslag i e-mailfeltets autofyld: vises kun, hvis enheden har en nøgle (ingen QR-kode)
  useEffect(() => {
    if (session || mode !== 'email' || !platformOk) return
    const ctrl = new AbortController()
    signInWithPasskey(true, ctrl.signal).catch(() => { /* brugeren valgte e-mail i stedet */ })
    return () => ctrl.abort()
  }, [mode, platformOk, session])

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr(''); setMsg('')
    try { await fn() } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  const signIn = () => run(async () => {
    const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password: pw })
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Forkert e-mail eller adgangskode' : error.message)
  })
  const signUp = () => run(async () => {
    const { data, error } = await supabase!.auth.signUp({ email: email.trim(), password: pw, options: { emailRedirectTo: `${location.origin}/` } })
    if (error) throw new Error(error.message)
    if (!data.session) { setMsg('Tjek din e-mail og tryk på linket. Kom så tilbage og log ind.'); setMode('email') }
  })
  const reset = () => run(async () => {
    const { error } = await supabase!.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/` })
    if (error) throw new Error(error.message)
    setMsg('Vi har sendt en mail med et link til at vælge ny adgangskode.')
  })

  return (
    <div className="login">
      <Scene season={seasonOf(todayIso())} part={dayPart()} tall />
      <div className="login-card">
        <div className="login-logo">🏡</div>
        <h1>Kolmers</h1>
        {!session && <p className="muted center">Velkommen hjem</p>}

        {!session && mode === 'start' && (
          <div className="login-actions">
            {platformOk && known && (
              <button className="btn primary big" disabled={busy} onClick={() => run(() => signInWithPasskey())}>
                <span className="login-icon">🙂</span> Log ind med {bio}
              </button>
            )}
            <button className={`btn big ${platformOk && known ? '' : 'primary'}`} onClick={() => setMode('email')}>✉️ Log ind med e-mail</button>
            {platformOk && !known && (
              <button className="link-btn" disabled={busy} onClick={() => run(() => signInWithPasskey())}>🙂 Har du allerede {bio} til Kolmers? Log ind med det</button>
            )}
            <button className="link-btn" onClick={() => setMode('signup')}>Ny her? Opret konto</button>
          </div>
        )}

        {!session && (mode === 'email' || mode === 'signup' || mode === 'reset') && (
          <form className="login-form" onSubmit={(e) => { e.preventDefault(); if (mode === 'email') signIn(); else if (mode === 'signup') signUp(); else reset() }}>
            <input type="email" placeholder="E-mail" autoComplete="username webauthn" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
            {mode !== 'reset' && (
              <input type="password" placeholder={mode === 'signup' ? 'Vælg adgangskode (mindst 6 tegn)' : 'Adgangskode'}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={pw} onChange={(e) => setPw(e.target.value)} />
            )}
            <button className="btn primary big" type="submit" disabled={busy || !email || (mode !== 'reset' && pw.length < 6)}>
              {mode === 'email' ? 'Log ind' : mode === 'signup' ? 'Opret konto' : 'Send link'}
            </button>
            <div className="row between">
              <button type="button" className="link-btn" onClick={() => { setMode('start'); setErr(''); setMsg('') }}>‹ Tilbage</button>
              {mode === 'email' && <button type="button" className="link-btn" onClick={() => setMode('reset')}>Glemt adgangskode?</button>}
            </div>
          </form>
        )}

        {session && (
          <div className="login-form">
            <p className="center">Hej! Opret familien, eller tilslut med koden fra en anden enhed.</p>
            <input placeholder="Dit navn, fx Christina" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            <div className="row gap-s">
              <input className="grow" placeholder="Familiens navn" value={famName} onChange={(e) => setFamName(e.target.value)} />
              <button className="btn primary" disabled={busy || !name || !famName} onClick={() => run(() => createFamily(famName, name))}>Opret</button>
            </div>
            <div className="login-or">eller</div>
            <div className="row gap-s">
              <input className="grow code-input" placeholder="Familiekode" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
              <button className="btn" disabled={busy || !name || code.length < 6} onClick={() => run(() => joinFamily(code, name))}>Tilslut</button>
            </div>
            <button className="link-btn" disabled={busy || !name || code.length < 6} onClick={() => run(() => supportFamily(code, name))}>
              🛟 Jeg er hjælper (support) og vil bare kunne se og hjælpe
            </button>
            <button className="link-btn" onClick={() => supabase!.auth.signOut()}>Log ud</button>
          </div>
        )}

        {msg && <p className="login-msg">{msg}</p>}
        {err && <p className="error center">{err}</p>}

        {!session && (
          <button className="link-btn login-skip" onClick={() => { setSkippedLogin(true); onSkip() }}>
            Brug uden login (gemmes kun på denne enhed)
          </button>
        )}
      </div>
    </div>
  )
}

/** Tilbydes én gang efter login, så næste login kan ske med Face ID */
export function PasskeyOffer({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const bio = biometricName()
  const done = (v: string) => { localStorage.setItem('kolmers:passkeyOffer', v); onClose() }
  return (
    <Modal title={`Log ind med ${bio} næste gang?`} onClose={() => done('later')}>
      <div className="form center">
        <div style={{ fontSize: 54 }}>🙂</div>
        <p>Så slipper I for adgangskoden. Det tager to sekunder og kan altid fjernes under Indstillinger.</p>
        {err && <p className="error">{err}</p>}
        <div className="row gap end">
          <button className="btn ghost" onClick={() => done('no')}>Ikke nu</button>
          <button className="btn primary" disabled={busy} onClick={async () => {
            setBusy(true); setErr('')
            try { await registerPasskey(); done('yes') } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
          }}>Slå {bio} til</button>
        </div>
      </div>
    </Modal>
  )
}

/** Vises efter klik på linket i "glemt adgangskode"-mailen */
export function NewPassword() {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const mismatch = pw2.length > 0 && pw !== pw2
  return (
    <div className="login">
      <Scene season={seasonOf(todayIso())} part={dayPart()} tall />
      <div className="login-card">
        <div className="login-logo">🔑</div>
        <h1>Ny adgangskode</h1>
        {done ? <p className="login-msg">Adgangskoden er skiftet. Du er logget ind. 🎉</p> : (
          <form className="login-form" onSubmit={async (e) => {
            e.preventDefault()
            if (pw.length < 6 || pw !== pw2) return
            setBusy(true); setErr('')
            try { await setNewPassword(pw); setDone(true); setTimeout(() => toast('Adgangskoden er skiftet 🎉'), 400) } catch (x) { setErr(x instanceof Error ? x.message : String(x)) } finally { setBusy(false) }
          }}>
            <p className="muted center">Vælg en ny adgangskode til Kolmers.</p>
            <input type="password" autoComplete="new-password" placeholder="Ny adgangskode (mindst 6 tegn)" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
            <input type="password" autoComplete="new-password" placeholder="Gentag adgangskoden" value={pw2} onChange={(e) => setPw2(e.target.value)} />
            {mismatch && <p className="error center">De to adgangskoder er ikke ens</p>}
            <button className="btn primary big" type="submit" disabled={busy || pw.length < 6 || pw !== pw2}>Gem ny adgangskode</button>
          </form>
        )}
        {err && <p className="error center">{err}</p>}
      </div>
    </div>
  )
}
