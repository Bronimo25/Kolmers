import { useEffect, useState } from 'react'
import { usePeople, useSettings, updateSettings } from '../lib/hooks'
import { put, remove, exportAll, importAll, useSyncStatus, useCollection } from '../lib/store'
import { REWARD_SUGGESTIONS, startFamilyGoal } from '../lib/rewards'
import { useAuth, createFamily, joinFamily, supportFamily, switchFamily, listSupporters, removeSupporter, type Supporter, setSkippedLogin, passkeysSupported, listPasskeys, registerPasskey, deletePasskey, type PasskeyInfo } from '../lib/auth'
import { biometricName } from './Login'
import { supabase } from '../lib/supabase'
import { addFeed, deleteFeed, listFeeds, type Feed } from '../lib/ical'
import { searchPlace } from '../lib/weather'
import { withAdult, lockNow } from '../lib/lock'
import { uid } from '../lib/id'
import { PALETTE } from '../lib/seed'
import { EmojiPicker, Field, toast } from '../components/ui'
import type { BadgeKind, Person, RewardSettings, ShiftPreset } from '../lib/types'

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
      <RewardsSection />
      <AiSection />
      <BoardSection />
      <DataSection />
    </div>
  )
}

function CloudSection() {
  const { session, family, ready, error } = useAuth()
  const sync = useSyncStatus()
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
          <p className="muted">Tavlen bruges lige nu uden login, så alt ligger kun på denne enhed. Log ind for at dele med telefonerne, hente kalender-links og få madforslag fra Claude.</p>
          <button className="btn primary" onClick={() => { setSkippedLogin(false); location.reload() }}>Gå til login</button>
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
          <p>✅ Forbundet til familien <strong>{family.name}</strong> som {session.user.email}{family.role === 'supporter' ? ' (hjælper)' : ''}.</p>
          <p>Familiekode til andre enheder: <code className="code">{family.invite_code}</code></p>
          <FamiliesSection />
          <p className="muted small">Status: {({ local: 'kun lokalt', syncing: 'synkroniserer…', online: 'synkroniseret', offline: 'offline, gemmer lokalt', error: 'fejl' } as const)[sync.status]}{sync.pending ? ` · ${sync.pending} ændringer venter` : ''}{sync.message ? ` · ${sync.message}` : ''}</p>
          <PasskeySection />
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
  const reload = () => { listFeeds(family!.id).then(setFeeds).catch((e) => toast(e.message)) }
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
                const list = await listFeeds(family.id)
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

function PasskeySection() {
  const [keys, setKeys] = useState<PasskeyInfo[] | null>(null)
  const [err, setErr] = useState('')
  const bio = biometricName()
  const reload = () => listPasskeys().then(setKeys).catch((e) => setErr(e.message))
  useEffect(() => { reload() }, [])
  if (!passkeysSupported()) return null
  return (
    <div className="field">
      <span>Log ind med {bio} (passkeys)</span>
      {keys && keys.length === 0 && <p className="muted small">Ingen endnu.</p>}
      <ul className="edit-list">
        {(keys ?? []).map((k) => (
          <li key={k.id}>
            <span className="grow">🔑 {k.friendly_name || 'Passkey'} <span className="muted small">· oprettet {new Date(k.created_at).toLocaleDateString('da-DK')}{k.last_used_at ? ` · brugt ${new Date(k.last_used_at).toLocaleDateString('da-DK')}` : ''}</span></span>
            <button className="icon-btn" aria-label="Fjern" onClick={() => deletePasskey(k.id).then(reload).catch((e) => toast(e.message))}>✕</button>
          </li>
        ))}
      </ul>
      <div><button className="btn" onClick={() => registerPasskey().then(() => { toast(`${bio} er slået til 🙂`); reload() }).catch((e) => toast(e.message))}>+ Tilføj {bio} på denne enhed</button></div>
      {err && <p className="muted small">{err}</p>}
    </div>
  )
}

function FamiliesSection() {
  const { family, families, session } = useAuth()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [supporters, setSupporters] = useState<Supporter[]>([])
  const reload = () => { if (family) listSupporters(family.id).then(setSupporters) }
  useEffect(reload, [family])
  if (!family) return null
  return (
    <>
      {families.length > 1 && (
        <Field label="Vis familie">
          <div className="chip-row">
            {families.map((f) => (
              <button key={f.id} className={`chip ${f.id === family.id ? 'chip-on' : ''}`} onClick={() => switchFamily(f.id)}>
                {f.role === 'supporter' ? '🛟' : '🏠'} {f.name}
              </button>
            ))}
          </div>
        </Field>
      )}
      {supporters.length > 0 && (
        <div className="field"><span>Hjælpere med adgang</span>
          <ul className="edit-list">
            {supporters.map((h) => (
              <li key={h.user_id}>
                <span className="grow">🛟 {h.display_name || 'Hjælper'} <span className="muted small">· siden {new Date(h.created_at).toLocaleDateString('da-DK')}</span></span>
                {(family.role === 'member' || h.user_id === session?.user.id) && (
                  <button className="btn ghost" onClick={() => removeSupporter(family.id, h.user_id).then(reload).catch((e) => toast(e.message))}>
                    {h.user_id === session?.user.id ? 'Forlad' : 'Fjern adgang'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <details className="help">
        <summary>Hjælp en anden familie (support)</summary>
        <p className="muted small">Med familiens kode får du adgang til deres tavle uden at blive vist som person. Familien kan altid fjerne adgangen igen.</p>
        <div className="row gap wrap">
          <Field label="Dit navn"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Fx Rune" /></Field>
          <Field label="Familiekode"><input value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase())} /></Field>
          <button className="btn" disabled={!name || code.length < 6} onClick={() => supportFamily(code, name).then(() => { toast('Du har nu adgang som hjælper 🛟'); setCode('') }).catch((e) => toast(e.message))}>Få adgang</button>
        </div>
      </details>
    </>
  )
}

function AiSection() {
  const s = useSettings()
  const { family } = useAuth()
  return (
    <section className="card">
      <h2>✨ Hjælp fra Claude til kalenderen</h2>
      <div className="seg">
        <button className={!s.aiDocs ? 'on' : ''} onClick={() => updateSettings({ aiDocs: false })}>Fra</button>
        <button className={s.aiDocs ? 'on' : ''} onClick={() => updateSettings({ aiDocs: true })}>Til</button>
      </div>
      <p className="muted small">
        {s.aiDocs
          ? 'Ved vedhæftede billeder og pdf\'er kommer knappen "✨ Læs for mig", og i kalenderen kan I tage et billede af en seddel ("📷 Fra billede"). Claude foreslår en kort note, dato og tid, og ting I skal huske, fx "Bag kage" dagen før. Intet gemmes, før I har sagt ja.'
          : 'Slået fra. Billeder og pdf\'er kan stadig vedhæftes aftaler, men Claude læser dem ikke.'}
      </p>
      <p className="muted small">Filen sendes kun til Claude, når I trykker på knappen. Der er et loft på 30 læsninger om måneden, uafhængigt af madforslagene.</p>
      {s.aiDocs && !family && <p className="error small">Kræver at tavlen er logget ind (se Sky og deling øverst).</p>}
    </section>
  )
}

function RewardsSection() {
  const s = useSettings()
  const rs = s.rewards
  const people = usePeople()
  const routines = useCollection('routines')
  const rewards = [...useCollection('rewards')].sort((a, b) => a.order - b.order)
  const badges = useCollection('badges')
  const goals = useCollection('family_goals')
  const goal = [...goals].sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]
  const [ng, setNg] = useState({ title: 'Pizzaaften', emoji: '🍕', target: 150 })
  const set = (patch: Partial<RewardSettings>) => updateSettings({ rewards: { ...rs, ...patch } })
  const stepOptions = routines.flatMap((r) => r.steps.map((st) => ({ key: `${r.id}|${st.id}`, label: `${people.find((p) => p.id === r.personId)?.name ?? ''}: ${st.emoji} ${st.text} (${r.title})` })))
  const KIND_LABEL: Record<BadgeKind, string> = { step: 'Antal gange et punkt', points: 'Punkter i alt', streak: 'Dage i træk', days: 'Aktive dage', weekend: 'Weekenddage' }
  return (
    <section className="card">
      <h2>⭐ Stjerner og belønninger</h2>
      <div className="seg">
        {([['off', 'Fra'], ['badges', 'Kun badges'], ['stars', 'Stjerner og belønninger']] as const).map(([v, l]) => (
          <button key={v} className={rs.mode === v ? 'on' : ''} onClick={() => set({ mode: v })}>{l}</button>
        ))}
      </div>
      <p className="muted small">
        {rs.mode === 'off' && 'Rutinerne er bare flueben.'}
        {rs.mode === 'badges' && 'Børnene får streaks 🔥, badges og fejring, men ingen stjerner eller præmier.'}
        {rs.mode === 'stars' && 'Hvert punkt giver stjerner, som kan spares op og byttes til belønninger. Streaks, badges og familiemål er med.'}
      </p>
      {rs.mode !== 'off' && (
        <>
          <Field label="Hvem er med">
            <div className="chip-row">
              {people.map((p) => {
                const on = !rs.offFor.includes(p.id)
                return <button key={p.id} type="button" className={`chip ${on ? 'chip-on' : ''}`} onClick={() => set({ offFor: on ? [...rs.offFor, p.id] : rs.offFor.filter((x) => x !== p.id) })}>{p.emoji} {p.name}</button>
              })}
            </div>
          </Field>
          <p className="muted small">Kun børn vises med stjernekort på Rutiner, men voksne med egne rutiner kan også samle.</p>
        </>
      )}
      {rs.mode === 'stars' && (
        <>
          <h3>⏰ Morgenfrist</h3>
          <div className="row gap wrap">
            <label className="check-label"><input type="checkbox" checked={!!rs.morningDeadline} onChange={(e) => set({ morningDeadline: e.target.checked ? '07:45' : null })} /> Bonus når morgenrutinen er klaret inden</label>
            {rs.morningDeadline && <input type="time" value={rs.morningDeadline} onChange={(e) => e.target.value && set({ morningDeadline: e.target.value })} />}
            {rs.morningDeadline && <label className="row gap-s">+<input type="number" min={0} max={50} style={{ width: 64 }} value={rs.morningBonus} onChange={(e) => set({ morningBonus: Math.max(0, +e.target.value) })} />⭐</label>}
          </div>

          <h3>🔥 Streak-bonus</h3>
          <div className="row gap wrap">
            <label className="row gap-s">Hver<input type="number" min={0} max={60} style={{ width: 64 }} value={rs.streakEvery} onChange={(e) => set({ streakEvery: Math.max(0, +e.target.value) })} />dage i træk giver +</label>
            <label className="row gap-s"><input type="number" min={0} max={100} style={{ width: 64 }} value={rs.streakBonus} onChange={(e) => set({ streakBonus: Math.max(0, +e.target.value) })} />⭐ (0 = ingen bonus)</label>
          </div>

          <h3>👨‍👩‍👧‍👦 Familiemål</h3>
          <label className="check-label"><input type="checkbox" checked={rs.familyGoalOn} onChange={(e) => set({ familyGoalOn: e.target.checked })} /> Alle stjerner tæller også mod et fælles mål (trækkes ikke fra saldoen)</label>
          {rs.familyGoalOn && (
            <>
              {goal && <p className="small">Nuværende: {goal.emoji} {goal.title}, {goal.target} ⭐{goal.doneAt ? ' (klaret)' : ''}</p>}
              <div className="row gap wrap">
                <EmojiPicker value={ng.emoji} onChange={(v) => setNg({ ...ng, emoji: v })} />
                <input value={ng.title} onChange={(e) => setNg({ ...ng, title: e.target.value })} aria-label="Familiemål" />
                <input type="number" min={10} style={{ width: 80 }} value={ng.target} onChange={(e) => setNg({ ...ng, target: Math.max(1, +e.target.value) })} aria-label="Stjerner" />⭐
                <button className="btn" disabled={!ng.title.trim()} onClick={() => { startFamilyGoal(ng.title.trim(), ng.emoji, ng.target); toast('Nyt familiemål er startet') }}>Start nyt mål</button>
              </div>
            </>
          )}

          <h3>💰 Veksling til lommepenge</h3>
          <div className="row gap wrap">
            <label className="check-label"><input type="checkbox" checked={!!rs.exchange} onChange={(e) => set({ exchange: e.target.checked ? { stars: 10, kr: 5 } : null })} /> Stjerner kan veksles</label>
            {rs.exchange && (
              <>
                <input type="number" min={1} style={{ width: 64 }} value={rs.exchange.stars} onChange={(e) => set({ exchange: { ...rs.exchange!, stars: Math.max(1, +e.target.value) } })} aria-label="Stjerner" />⭐ =
                <input type="number" min={1} style={{ width: 64 }} value={rs.exchange.kr} onChange={(e) => set({ exchange: { ...rs.exchange!, kr: Math.max(1, +e.target.value) } })} aria-label="Kroner" />kr.
              </>
            )}
          </div>

          <h3>🎁 Belønninger</h3>
          <ul className="edit-list">
            {rewards.map((r) => (
              <li key={r.id}>
                <EmojiPicker value={r.emoji} onChange={(v) => put('rewards', { ...r, emoji: v })} />
                <input className="grow" value={r.title} onChange={(e) => put('rewards', { ...r, title: e.target.value })} aria-label="Belønning" />
                <input type="number" min={1} style={{ width: 70 }} value={r.cost} onChange={(e) => put('rewards', { ...r, cost: Math.max(1, +e.target.value) })} aria-label="Pris" />⭐
                <select value={r.personId ?? ''} onChange={(e) => put('rewards', { ...r, personId: e.target.value || null })} aria-label="For hvem">
                  <option value="">Alle</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <button className="icon-btn" onClick={() => { if (confirmDelete(r.title)) remove('rewards', r.id) }} aria-label="Slet">✕</button>
              </li>
            ))}
          </ul>
          <div className="row gap wrap">
            <button className="btn" onClick={() => put('rewards', { id: uid('rw'), title: 'Ny belønning', emoji: '🎁', cost: 20, personId: null, order: rewards.length })}>+ Belønning</button>
            {rewards.length === 0 && <button className="btn ghost" onClick={() => REWARD_SUGGESTIONS.forEach((r, i) => put('rewards', { ...r, id: uid('rw'), order: i }))}>Tilføj forslag</button>}
          </div>
        </>
      )}
      {rs.mode !== 'off' && (
        <>
          <h3>🏅 Egne badges</h3>
          <p className="muted small">Der er allerede mange automatiske badges (streaks, morgenhelt, fuldt hus, 10/25/50/100 × hvert punkt). Her kan I lave jeres egne.</p>
          <ul className="edit-list">
            {badges.map((b) => (
              <li key={b.id}>
                <EmojiPicker value={b.emoji} onChange={(v) => put('badges', { ...b, emoji: v })} />
                <input className="grow" value={b.title} onChange={(e) => put('badges', { ...b, title: e.target.value })} aria-label="Badge" />
                <select value={b.kind} onChange={(e) => put('badges', { ...b, kind: e.target.value as BadgeKind })} aria-label="Type">
                  {(Object.keys(KIND_LABEL) as BadgeKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </select>
                {b.kind === 'step' && (
                  <select value={b.stepKey ?? ''} onChange={(e) => put('badges', { ...b, stepKey: e.target.value })} aria-label="Punkt">
                    <option value="">Vælg punkt</option>
                    {stepOptions.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                  </select>
                )}
                <label className="row gap-s">Mål<input type="number" min={1} style={{ width: 64 }} value={b.need} onChange={(e) => put('badges', { ...b, need: Math.max(1, +e.target.value) })} /></label>
                <select value={b.personId ?? ''} onChange={(e) => put('badges', { ...b, personId: e.target.value || null })} aria-label="For hvem">
                  <option value="">Alle</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <button className="icon-btn" onClick={() => { if (confirmDelete(b.title)) remove('badges', b.id) }} aria-label="Slet">✕</button>
              </li>
            ))}
          </ul>
          <button className="btn" onClick={() => put('badges', { id: uid('bd'), title: 'Nyt badge', emoji: '🏅', kind: 'step', need: 20, personId: null })}>+ Badge</button>
        </>
      )}
    </section>
  )
}
