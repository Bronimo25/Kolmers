import { useEffect, useRef, useState } from 'react'
import { Today } from './views/Today'
import { Calendar } from './views/Calendar'
import { Routines } from './views/Routines'
import { Todos } from './views/Todos'
import { Meals } from './views/Meals'
import { YearWheel } from './views/YearWheel'
import { Money } from './views/Money'
import { SettingsView } from './views/Settings'
import { PinDialog, Toaster } from './components/ui'
import { useSettings } from './lib/hooks'
import { useSyncStatus } from './lib/store'
import { useAuth, skippedLogin, platformPasskeyAvailable } from './lib/auth'
import { supabase } from './lib/supabase'
import { Login, NewPassword, PasskeyOffer } from './views/Login'

export type Tab = 'idag' | 'kalender' | 'rutiner' | 'todo' | 'mad' | 'aarshjul' | 'lommepenge' | 'indstillinger'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'idag', label: 'I dag', icon: '☀️' },
  { id: 'kalender', label: 'Kalender', icon: '📅' },
  { id: 'rutiner', label: 'Rutiner', icon: '⭐' },
  { id: 'todo', label: 'To do', icon: '✅' },
  { id: 'mad', label: 'Madplan', icon: '🍽️' },
  { id: 'aarshjul', label: 'Årshjul', icon: '🗓️' },
  { id: 'lommepenge', label: 'Lommepenge', icon: '🐷' },
  { id: 'indstillinger', label: 'Indstillinger', icon: '⚙️' },
]

function initialTab(): Tab {
  const h = location.hash.replace('#', '') as Tab
  return TABS.some((t) => t.id === h) ? h : 'idag'
}

export default function App() {
  const [tab, setTabState] = useState<Tab>(initialTab)
  const settings = useSettings()
  const sync = useSyncStatus()
  const auth = useAuth()
  const [skipped, setSkipped] = useState(skippedLogin)
  const [platformOk, setPlatformOk] = useState(false)
  useEffect(() => { platformPasskeyAvailable().then(setPlatformOk) }, [])
  const [offerClosed, setOfferClosed] = useState(() => !!localStorage.getItem('kolmers:passkeyOffer') || !!localStorage.getItem('kolmers:hasPasskey'))
  const lastTouch = useRef(Date.now())
  const [awake, setAwake] = useState(false)
  const wakeLock = useRef<WakeLockSentinel | null>(null)

  const setTab = (t: Tab) => {
    setTabState(t)
    history.replaceState(null, '', t === 'idag' ? location.pathname : `#${t}`)
    document.querySelector('.content')?.scrollTo(0, 0)
  }

  // Gå tilbage til "I dag", når tavlen ikke har været rørt et stykke tid
  useEffect(() => {
    const touch = () => { lastTouch.current = Date.now() }
    window.addEventListener('pointerdown', touch)
    window.addEventListener('keydown', touch)
    const t = setInterval(() => {
      const mins = settings.idleReturnMinutes
      if (mins > 0 && Date.now() - lastTouch.current > mins * 60000 && !document.querySelector('.modal')) {
        setTabState((cur) => (cur === 'idag' ? cur : 'idag'))
        history.replaceState(null, '', location.pathname)
      }
    }, 20000)
    return () => { window.removeEventListener('pointerdown', touch); window.removeEventListener('keydown', touch); clearInterval(t) }
  }, [settings.idleReturnMinutes])

  // Hold skærmen tændt (genoptages når fanen bliver synlig igen)
  useEffect(() => {
    if (!awake) { wakeLock.current?.release().catch(() => {}); wakeLock.current = null; return }
    const req = () => navigator.wakeLock?.request('screen').then((l) => { wakeLock.current = l }).catch(() => setAwake(false))
    req()
    const vis = () => { if (document.visibilityState === 'visible') req() }
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, [awake])

  const syncIcon = { local: '💾', syncing: '🔄', online: '☁️', offline: '📴', error: '⚠️' }[sync.status]
  const syncText = { local: 'Gemmes kun på denne enhed', syncing: 'Synkroniserer', online: 'Synkroniseret', offline: 'Offline', error: `Fejl: ${sync.message}` }[sync.status]

  if (supabase && auth.recovery) return <><NewPassword /><Toaster /></>
  if (supabase && auth.ready && ((!auth.session && !skipped) || (auth.session && !auth.family))) {
    return <><Login session={auth.session} onSkip={() => setSkipped(true)} /><Toaster /></>
  }
  if (supabase && !auth.ready && !skipped) return <div className="login" />

  const offerPasskey = !!auth.family && !offerClosed && platformOk

  return (
    <div className="app">
      <nav className="rail" aria-label="Faner">
        <div className="rail-logo" title={settings.familyName}>🏡<span>{auth.family?.name ?? settings.familyName}</span>{auth.family?.role === 'supporter' && <span className="support-badge">🛟 Hjælper</span>}</div>
        {TABS.map((t) => (
          <button key={t.id} className={`rail-btn ${tab === t.id ? 'on' : ''} ${t.id === 'indstillinger' ? 'rail-settings' : ''}`} onClick={() => setTab(t.id)} aria-current={tab === t.id}>
            <span className="rail-icon">{t.icon}</span>
            <span className="rail-label">{t.label}</span>
          </button>
        ))}
        <div className="rail-foot">
          {'wakeLock' in navigator && (
            <button className={`icon-btn ${awake ? 'on' : ''}`} title={awake ? 'Skærmen holdes tændt' : 'Hold skærmen tændt'} onClick={() => setAwake(!awake)}>{awake ? '🔆' : '🔅'}</button>
          )}
          {document.fullscreenEnabled && (
            <button className="icon-btn" title="Fuld skærm" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}>⛶</button>
          )}
          <span className="sync" title={syncText}>{syncIcon}</span>
        </div>
      </nav>
      <main className="content">
        {tab === 'idag' && <Today go={setTab} />}
        {tab === 'kalender' && <Calendar />}
        {tab === 'rutiner' && <Routines />}
        {tab === 'todo' && <Todos />}
        {tab === 'mad' && <Meals />}
        {tab === 'aarshjul' && <YearWheel />}
        {tab === 'lommepenge' && <Money />}
        {tab === 'indstillinger' && <SettingsView />}
      </main>
      <PinDialog />
      {offerPasskey && <PasskeyOffer onClose={() => setOfferClosed(true)} />}
      <Toaster />
    </div>
  )
}
