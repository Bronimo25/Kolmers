import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { connect, disconnect } from './store'

export interface Family { id: string; name: string; invite_code: string; role: 'member' | 'supporter' }

interface AuthState { ready: boolean; session: Session | null; family: Family | null; families: Family[]; error: string; recovery: boolean }

// Kommer man ind via "glemt adgangskode"-linket, skal der vælges en ny adgangskode
const recoveryInUrl = typeof location !== 'undefined' && /type=recovery/.test(location.hash + location.search)
let current: AuthState = { ready: !supabase, session: null, family: null, families: [], error: '', recovery: recoveryInUrl }
const FAMILY_KEY = 'kolmers:familyId'
const subs = new Set<(s: AuthState) => void>()
function set(patch: Partial<AuthState>) {
  current = { ...current, ...patch }
  subs.forEach((f) => f(current))
}

export async function loadFamily() {
  if (!supabase || !current.session) return
  const uidv = current.session.user.id
  const [mem, sup] = await Promise.all([
    supabase.from('family_members').select('families(id, name, invite_code)').eq('user_id', uidv),
    supabase.from('family_supporters').select('families(id, name, invite_code)').eq('user_id', uidv),
  ])
  if (mem.error) { set({ error: mem.error.message, ready: true }); return }
  const pick = (rows: unknown[] | null, role: Family['role']) =>
    (rows ?? []).map((r) => (r as { families: Omit<Family, 'role'> | null }).families).filter(Boolean).map((f) => ({ ...f!, role }))
  const families = [...pick(mem.data, 'member'), ...pick(sup.data, 'supporter')]
  const wanted = localStorage.getItem(FAMILY_KEY)
  const fam = families.find((f) => f.id === wanted) ?? families.find((f) => f.role === 'member') ?? families[0] ?? null
  set({ family: fam, families, ready: true, error: '' })
  if (fam) connect(fam.id)
}

/** Skift mellem familier (fx Runes egen og Kolmers, som han hjælper) */
export function switchFamily(id: string) {
  const fam = current.families.find((f) => f.id === id)
  if (!fam) return
  localStorage.setItem(FAMILY_KEY, id)
  set({ family: fam })
  connect(id)
}

/** Bliv hjælper for en anden familie med deres familiekode */
export async function supportFamily(code: string, name: string) {
  if (!supabase) throw new Error('Ingen forbindelse')
  const { data, error } = await supabase.rpc('support_family', { code, member_name: name })
  if (error) throw new Error(error.message.includes('invalid_code') ? 'Koden passer ikke' : error.message)
  localStorage.setItem(FAMILY_KEY, data as string)
  await loadFamily()
}

export interface Supporter { user_id: string; display_name: string; created_at: string }

export async function listSupporters(familyId: string): Promise<Supporter[]> {
  if (!supabase) return []
  const { data } = await supabase.from('family_supporters').select('user_id, display_name, created_at').eq('family_id', familyId)
  return (data ?? []) as Supporter[]
}

export async function removeSupporter(familyId: string, userId: string) {
  if (!supabase) return
  const { error } = await supabase.from('family_supporters').delete().eq('family_id', familyId).eq('user_id', userId)
  if (error) throw new Error(error.message)
  if (userId === current.session?.user.id) { localStorage.removeItem(FAMILY_KEY); await loadFamily() }
}

if (supabase) {
  supabase.auth.getSession().then(({ data }) => {
    set({ session: data.session })
    if (data.session) loadFamily(); else set({ ready: true })
  })
  supabase.auth.onAuthStateChange((event, session) => {
    const prev = current.session?.user.id
    set({ session })
    if (event === 'PASSWORD_RECOVERY') set({ recovery: true })
    if (event === 'SIGNED_OUT') { set({ family: null, families: [] }); disconnect() }
    else if (session && session.user.id !== prev) loadFamily()
  })
}

export function useAuth(): AuthState {
  const [s, setS] = useState(current)
  useEffect(() => {
    subs.add(setS)
    setS(current)
    return () => { subs.delete(setS) }
  }, [])
  return s
}

export async function createFamily(name: string, memberName: string) {
  if (!supabase) throw new Error('Ingen forbindelse')
  const { error } = await supabase.rpc('create_family', { family_name: name, member_name: memberName })
  if (error) throw new Error(error.message)
  await loadFamily()
}

export async function joinFamily(code: string, memberName: string) {
  if (!supabase) throw new Error('Ingen forbindelse')
  const { error } = await supabase.rpc('join_family', { code, member_name: memberName })
  if (error) throw new Error(error.message.includes('invalid_code') ? 'Koden passer ikke' : error.message.includes('already_in_family') ? 'Du er allerede med i en familie. Brug "Hjælp en familie" i stedet.' : error.message)
  await loadFamily()
}

// ---------- Passkeys (Face ID / Touch ID / fingeraftryk) ----------

export function passkeysSupported(): boolean {
  return typeof window !== 'undefined' && !!window.PublicKeyCredential && window.isSecureContext
}

/** Kan enheden selv bruge Face ID/Touch ID/fingeraftryk her? (Falsk i fx app-browsere, der kun tilbyder QR-kode) */
let platformCache: Promise<boolean> | null = null
export function platformPasskeyAvailable(): Promise<boolean> {
  if (!passkeysSupported()) return Promise.resolve(false)
  platformCache ??= PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false)
  return platformCache
}

/** Har denne enhed (browser) oprettet eller brugt en passkey før? */
export function hasLocalPasskey(): boolean {
  return localStorage.getItem('kolmers:hasPasskey') === '1'
}

function passkeyError(e: { message?: string; code?: string } | null | undefined): string {
  const code = (e as { code?: string } | null)?.code ?? ''
  const msg = e?.message ?? ''
  if (code === 'passkey_disabled' || /passkey_disabled/.test(msg)) return 'Face ID-login er ikke slået til i Supabase endnu'
  if (code === 'webauthn_credential_not_found') return 'Denne passkey kendes ikke. Log ind med e-mail og opret en ny.'
  if (code === 'webauthn_credential_exists') return 'Denne enhed har allerede en passkey'
  if (/abort|cancel/i.test(msg + code)) return 'Annulleret'
  if (/NotAllowed|not allowed|denied permission/i.test(msg + code + ((e as { name?: string } | null)?.name ?? '')))
    return 'Face ID blev ikke gennemført. Har du ikke slået Face ID til på denne enhed endnu, så log ind med e-mail første gang. Bagefter tilbyder tavlen Face ID.'
  return msg || 'Det virkede ikke. Prøv igen.'
}

export async function signInWithPasskey(conditional = false, signal?: AbortSignal) {
  if (!supabase) throw new Error('Ingen forbindelse')
  const { error } = await supabase.auth.signInWithPasskey(conditional ? { options: { mediation: 'conditional', signal } } : undefined)
  if (error) throw new Error(passkeyError(error))
  localStorage.setItem('kolmers:hasPasskey', '1')
}

export async function registerPasskey() {
  if (!supabase) throw new Error('Ingen forbindelse')
  const { error } = await supabase.auth.registerPasskey()
  if (error) throw new Error(passkeyError(error))
  localStorage.setItem('kolmers:hasPasskey', '1')
}

export interface PasskeyInfo { id: string; friendly_name?: string; created_at: string; last_used_at?: string }

export async function listPasskeys(): Promise<PasskeyInfo[]> {
  if (!supabase) return []
  const { data, error } = await supabase.auth.passkey.list()
  if (error) throw new Error(passkeyError(error))
  return (data ?? []) as PasskeyInfo[]
}

export async function deletePasskey(id: string) {
  if (!supabase) return
  const { error } = await supabase.auth.passkey.delete({ passkeyId: id })
  if (error) throw new Error(passkeyError(error))
}

const SKIP_KEY = 'kolmers:skipLogin'
export function skippedLogin(): boolean { return localStorage.getItem(SKIP_KEY) === '1' }
export function setSkippedLogin(v: boolean) { if (v) localStorage.setItem(SKIP_KEY, '1'); else localStorage.removeItem(SKIP_KEY) }

export async function setNewPassword(password: string) {
  if (!supabase) throw new Error('Ingen forbindelse')
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw new Error(/same/i.test(error.message) ? 'Vælg en anden adgangskode end den gamle' : /weak|short|least/i.test(error.message) ? 'Adgangskoden er for svag. Brug mindst 6 tegn.' : error.message)
  set({ recovery: false })
  history.replaceState(null, '', location.pathname)
}
