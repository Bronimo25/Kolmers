import { useEffect, useState } from 'react'
import { usePeople, useSettings, updateSettings } from '../lib/hooks'
import { put, remove, exportAll, importAll, useSyncStatus } from '../lib/store'
import { useAuth, createFamily, joinFamily } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { addFeed, deleteFeed, listFeeds, type Feed } from '../lib/ical'
import { searchPlace } from '../lib/weather'
import { withAdult, lockNow } from '../lib/lock'
import { uid } from '../lib/id'
import { PALETTE } from '../lib/seed'
import { EmojiPicker, Field, toast } from '../components/ui'
import type { Person, ShiftPreset } from '../lib/types'

export function SettingsView() {
  const [unlocked, setUnlocked] = useState(false)
  useEffect(() => { withAdult(() => setUnlocked(true)) }, [])
  if (!unlocked) return <div className="view"><div className="card center">🔒 Indstillinger kræver voksen-koden. <button className="btn" onClick={() => withAdult(() => setUnlocked(true))}>Lås op</button></div></div>
  return (
    <div className="view settings">
      <CloudSection />
      <FamilySection />
      <WorkSection />
      <FeedsSection />
      <BoardSection />
      <DataSection />
    </div>
  )
}

function CloudSection() {
  const { session, family, ready, error } = useAuth()
  const sync = useSyncStatus()
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [name, setName] = useState('')
  const [famName, setFamName] = useState('Kolmers')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try { await fn() } catch (e) { toast(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  if (!supabase) return null
  return (
    <section className="card">
      <h2>☁️ Sky og deling</h2>
      {!ready && <p className="muted">Henter…</p>}
      {ready && !session && (
        <>
          <p className="muted">Tavlen virker uden login, men så ligger alt kun på denne enhed. Log ind for at dele med telefonerne, hente kalender-links og få madforslag fra Claude.</p>
          <div className="row gap wrap">
            <Field label="E-mail"><input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label="Adgangskode"><input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          </div>
          <div className="row gap">
            <button className="btn primary" disabled={busy || !email || !pw} onClick={() => run(async () => {
              const { error } = await supabase!.auth.signInWithPassword({ email, password: pw })
              if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Forkert e-mail eller adgangskode' : error.message)
            })}>Log ind</button>
            <button className="btn" disabled={busy || !email || pw.length < 6} onClick={() => run(async () => {
              const { data, error } = await supabase!.auth.signUp({ email, password: pw, options: { emailRedirectTo: location.origin } })
              if (error) throw new Error(error.message)
              if (!data.session) toast('Tjek din e-mail og bekræft kontoen, og log så ind her')
            })}>Opret konto</button>
          </div>
        </>
      )}
      {ready && session && !family && (
        <>
          <p>Logget ind som <strong>{session.user.email}</strong>. Opret familien, eller tilslut med en kode fra en anden enhed.</p>
          <div className="row gap wrap">
            <Field label="Dit navn"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Fx Christina" /></Field>
            <Field label="Familiens navn"><input value={famName} onChange={(e) => setFamName(e.target.value)} /></Field>
            <button className="btn primary" disabled={busy || !name || !famName} onClick={() => run(() => createFamily(famName, name))}>Opret familie</button>
          </div>
          <div className="row gap wrap">
            <Field label="Familiekode"><input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} /></Field>
            <button className="btn" disabled={busy || !name || code.length < 6} onClick={() => run(() => joinFamily(code, name))}>Tilslut</button>
          </div>
          <button className="link-btn" onClick={() => supabase!.auth.signOut()}>Log ud</button>
        </>
      )}
      {ready && session && family && (
        <>
          <p>✅ Forbundet til familien <strong>{family.name}</strong> som {session.user.email}.</p>
          <p>Familiekode til andre enheder: <code className="code">{family.invite_code}</code></p>
          <p className="muted small">Status: {({ local: 'kun lokalt', syncing: 'synkroniserer…', online: 'synkroniseret', offline: 'offline, gemmer lokalt', error: 'fejl' } as const)[sync.status]}{sync.pending ? ` · ${sync.pending} ændringer venter` : ''}{sync.message ? ` · ${sync.message}` : ''}</p>
          <button className="btn ghost" onClick={() => supabase!.auth.signOut()}>Log ud</button>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  )
}

function FamilySection() {
  const people = usePeople()
  const move = (p: Person, d: number) => {
    const i = people.findIndex((x) => x.id === p.id)
    const other = people[i + d]
    if (!other) return
    put('people', { ...p, order: other.order })
    put('people', { ...other, order: p.order })
  }
  return (
    <section className="card">
      <h2>👨‍👩‍👧‍👦 Familien</h2>
      <ul className="edit-list people-edit">
        {people.map((p) => (
          <li key={p.id}>
            <EmojiPicker value={p.emoji} onChange={(v) => put('people', { ...p, emoji: v })} />
            <input className="grow" value={p.name} onChange={(e) => put('people', { ...p, name: e.target.value })} aria-label="Navn" />
            <input type="color" value={p.color} onChange={(e) => put('people', { ...p, color: e.target.value })} aria-label="Farve" />
            <select value={p.role} onChange={(e) => put('people', { ...p, role: e.target.value as Person['role'] })}>
              <option value="adult">Voksen</option>
              <option value="child">Barn</option>
            </select>
            <label className="check-label small"><input type="checkbox" checked={p.inCalendar} onChange={(e) => put('people', { ...p, inCalendar: e.target.checked })} /> Kalender</label>
            <button className="icon-btn" onClick={() => move(p, -1)} aria-label="Op">↑</button>
            <button className="icon-btn" onClick={() => move(p, 1)} aria-label="Ned">↓</button>
            <button className="icon-btn" onClick={() => { if (confirmDelete(p.name)) remove('people', p.id) }} aria-label="Slet">✕</button>
          </li>
        ))}
      </ul>
      <button className="btn" onClick={() => put('people', { id: uid('p'), name: 'Ny', emoji: '🙂', color: PALETTE[people.length % PALETTE.length], role: 'child', order: people.length, inCalendar: true })}>+ Person</button>
    </section>
  )
}

// Bevidst uden browserens confirm-dialog, som kan blokere en fastlåst tablet: dobbelttryk inden 3 sek.
let pendingDelete = ''
let pendingAt = 0
function confirmDelete(name: string): boolean {
  if (pendingDelete === name && Date.now() - pendingAt < 3000) { pendingDelete = ''; return true }
  pendingDelete = name
  pendingAt = Date.now()
  toast(`Tryk ✕ igen for at slette ${name}`)
  return false
}

function WorkSection() {
  const people = usePeople()
  const s = useSettings()
  const setPreset = (p: ShiftPreset) => updateSettings({ shiftPresets: s.shiftPresets.map((x) => (x.id === p.id ? p : x)) })
  return (
    <section className="card">
      <h2>💼 Arbejde og vagter</h2>
      <Field label="Hvis vagter vises i Arbejde-kolonnen">
        <div className="chip-row">
          {people.filter((p) => p.role === 'adult').map((p) => {
            const on = s.workPersonIds.includes(p.id)
            return <button key={p.id} className={`chip ${on ? 'chip-on' : ''}`} onClick={() => updateSettings({ workPersonIds: on ? s.workPersonIds.filter((x) => x !== p.id) : [...s.workPersonIds, p.id] })}>{p.emoji} {p.name}</button>
          })}
        </div>
      </Field>
      <div className="field"><span>Vagttyper</span>
        <ul className="edit-list">
          {s.shiftPresets.map((p) => (
            <li key={p.id}>
              <input type="color" value={p.color} onChange={(e) => setPreset({ ...p, color: e.target.value })} aria-label="Farve" />
              <input className="grow" value={p.name} onChange={(e) => setPreset({ ...p, name: e.target.value })} aria-label="Navn" />
              <input className="short" value={p.short} onChange={(e) => setPreset({ ...p, short: e.target.value })} aria-label="Kort navn" maxLength={6} />
              <input type="time" value={p.start ?? ''} onChange={(e) => setPreset({ ...p, start: e.target.value || null })} aria-label="Fra" />
              <input type="time" value={p.end ?? ''} onChange={(e) => setPreset({ ...p, end: e.target.value || null })} aria-label="Til" />
              <button className="icon-btn" onClick={() => updateSettings({ shiftPresets: s.shiftPresets.filter((x) => x.id !== p.id) })} aria-label="Slet">✕</button>
            </li>
          ))}
        </ul>
        <button className="btn" onClick={() => updateSettings({ shiftPresets: [...s.shiftPresets, { id: uid('v'), name: 'Ny vagt', short: 'Ny', start: '08:00', end: '16:00', color: '#7a8fa8' }] })}>+ Vagttype</button>
        <p className="muted small">Tomme tider betyder hele dagen (fx Fri eller Kursus).</p>
      </div>
    </section>
  )
}

function FeedsSection() {
  const { family } = useAuth()
  const people = usePeople()
  const s = useSettings()
  const [feeds, setFeeds] = useState<Feed[]>([])
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [color, setColor] = useState('#6b7fd7')
  const [who, setWho] = useState('')
  const reload = () => { listFeeds().then(setFeeds).catch((e) => toast(e.message)) }
  useEffect(() => { if (family) reload() }, [family])

  return (
    <section className="card">
      <h2>🔗 Kalender-links (kun til info)</h2>
      {!family && <p className="muted">Kræver at tavlen er logget ind (se Sky og deling).</p>}
      {family && (
        <>
          <ul className="edit-list">
            {feeds.map((f) => (
              <li key={f.id}>
                <span className="dot" style={{ background: f.color }} />
                <span className="grow"><strong>{f.name}</strong><br /><span className="muted small ellipsis">{f.url.replace(/^(https:\/\/[^/]+).*/, '$1/…')}</span></span>
                <select value={s.feedPeople[f.id] ?? ''} onChange={(e) => updateSettings({ feedPeople: { ...s.feedPeople, [f.id]: e.target.value } })}>
                  <option value="">Fælles</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <button className="icon-btn" onClick={() => deleteFeed(f.id).then(reload).catch((e) => toast(e.message))} aria-label="Fjern">✕</button>
              </li>
            ))}
          </ul>
          <div className="row gap wrap">
            <Field label="Navn"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Fx Viggo – Andreas" /></Field>
            <Field label="iCal-link"><input className="wide" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="webcal://… eller https://….ics" /></Field>
            <Field label="Farve"><input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></Field>
            <Field label="Hvem">
              <select value={who} onChange={(e) => setWho(e.target.value)}>
                <option value="">Fælles</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <button className="btn primary" disabled={!name || !url} onClick={async () => {
              try {
                await addFeed(family.id, name, url, color)
                const list = await listFeeds()
                const added = list.find((f) => !feeds.some((o) => o.id === f.id))
                if (added && who) updateSettings({ feedPeople: { ...s.feedPeople, [added.id]: who } })
                setFeeds(list); setName(''); setUrl('')
              } catch (e) { toast(e instanceof Error ? e.message : String(e)) }
            }}>Tilføj</button>
          </div>
          <details className="help">
            <summary>Hvor finder jeg linket?</summary>
            <ul>
              <li><strong>Viggo:</strong> Log ind på skolens Viggo → Kalender → "Abonnér"/"Eksportér kalender" → kopiér iCal-linket.</li>
              <li><strong>Google Kalender:</strong> calendar.google.com på computer → Indstillinger for kalenderen → "Hemmelig adresse i iCal-format".</li>
              <li><strong>Apple/iCloud:</strong> Kalender-appen → tryk ⓘ ved kalenderen → slå "Offentlig kalender" til → del linket.</li>
            </ul>
            <p className="muted small">Begivenhederne vises med 🔗 og kan ikke rettes her. De opdateres ca. hvert 10. minut.</p>
          </details>
        </>
      )}
    </section>
  )
}

function BoardSection() {
  const s = useSettings()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<{ name: string; lat: number; lon: number }[]>([])
  const [pin, setPin] = useState(s.pin)
  return (
    <section className="card">
      <h2>📱 Tavlen</h2>
      <div className="row gap wrap">
        <Field label="Kalender fra kl."><input type="number" min={0} max={12} value={s.dayStart} onChange={(e) => updateSettings({ dayStart: Math.max(0, Math.min(12, +e.target.value)) })} /></Field>
        <Field label="til kl."><input type="number" min={14} max={24} value={s.dayEnd} onChange={(e) => updateSettings({ dayEnd: Math.max(14, Math.min(24, +e.target.value)) })} /></Field>
        <Field label="Tilbage til I dag efter (min.)"><input type="number" min={0} max={60} value={s.idleReturnMinutes} onChange={(e) => updateSettings({ idleReturnMinutes: +e.target.value })} /></Field>
      </div>
      <Field label={`Vejr${s.weatherPlace ? `: ${s.weatherPlace.name}` : ' (slået fra)'}`}>
        <div className="row gap-s">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Søg by" onKeyDown={(e) => e.key === 'Enter' && searchPlace(q).then(setResults)} />
          <button className="btn" onClick={() => searchPlace(q).then(setResults).catch(() => toast('Kunne ikke søge'))}>Søg</button>
          {s.weatherPlace && <button className="btn ghost" onClick={() => updateSettings({ weatherPlace: null })}>Slå fra</button>}
        </div>
      </Field>
      {results.length > 0 && (
        <div className="chip-row">{results.map((r) => <button key={`${r.lat},${r.lon}`} className="chip" onClick={() => { updateSettings({ weatherPlace: r }); setResults([]) }}>{r.name}</button>)}</div>
      )}
      <Field label="Voksen-kode (4–6 cifre, tom = ingen lås)">
        <div className="row gap-s">
          <input type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
          <button className="btn" disabled={pin.length > 0 && pin.length < 4} onClick={() => { updateSettings({ pin }); lockNow(); toast(pin ? 'Voksen-koden er gemt' : 'Låsen er slået fra') }}>Gem kode</button>
        </div>
      </Field>
      <p className="muted small">Koden beskytter rutiner, lommepenge og indstillinger mod små fingre. Børnene kan stadig krydse af.</p>
    </section>
  )
}

function DataSection() {
  return (
    <section className="card">
      <h2>💾 Data</h2>
      <div className="row gap wrap">
        <button className="btn" onClick={() => {
          const blob = new Blob([exportAll()], { type: 'application/json' })
          const a = document.createElement('a')
          a.href = URL.createObjectURL(blob)
          a.download = `kolmers-backup-${new Date().toISOString().slice(0, 10)}.json`
          a.click()
        }}>Hent backup</button>
        <label className="btn">Indlæs backup<input type="file" accept="application/json" hidden onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          try { importAll(await f.text()); toast('Backup indlæst') } catch { toast('Filen kunne ikke læses') }
        }} /></label>
      </div>
    </section>
  )
}
