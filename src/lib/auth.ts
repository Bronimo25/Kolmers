import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { connect, disconnect } from './store'

export interface Family { id: string; name: string; invite_code: string }

interface AuthState { ready: boolean; session: Session | null; family: Family | null; error: string }

let current: AuthState = { ready: !supabase, session: null, family: null, error: '' }
const subs = new Set<(s: AuthState) => void>()
function set(patch: Partial<AuthState>) {
  current = { ...current, ...patch }
  subs.forEach((f) => f(current))
}

export async function loadFamily() {
  if (!supabase || !current.session) return
  const { data, error } = await supabase
    .from('family_members')
    .select('family_id, families(id, name, invite_code)')
    .eq('user_id', current.session.user.id)
    .maybeSingle()
  if (error) { set({ error: error.message, ready: true }); return }
  const fam = (data?.families ?? null) as unknown as Family | null
  set({ family: fam, ready: true, error: '' })
  if (fam) connect(fam.id)
}

if (supabase) {
  supabase.auth.getSession().then(({ data }) => {
    set({ session: data.session })
    if (data.session) loadFamily(); else set({ ready: true })
  })
  supabase.auth.onAuthStateChange((event, session) => {
    const prev = current.session?.user.id
    set({ session })
    if (event === 'SIGNED_OUT') { set({ family: null }); disconnect() }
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
  if (error) throw new Error(error.message === 'invalid_code' ? 'Koden passer ikke' : error.message)
  await loadFamily()
}

// ---------- Passkeys (Face ID / Touch ID / fingeraftryk) ----------

export function passkeysSupported(): boolean {
  return typeof window !== 'undefined' && !!window.PublicKeyCredential && window.isSecureContext
}

function passkeyError(e: { message?: string; code?: string } | null | undefined): string {
  const code = (e as { code?: string } | null)?.code ?? ''
  const msg = e?.message ?? ''
  if (code === 'passkey_disabled' || /passkey_disabled/.test(msg)) return 'Face ID-login er ikke slået til i Supabase endnu'
  if (code === 'webauthn_credential_not_found') return 'Denne passkey kendes ikke. Log ind med e-mail og opret en ny.'
  if (code === 'webauthn_credential_exists') return 'Denne enhed har allerede en passkey'
  if (/abort|cancel|NotAllowed/i.test(msg + code)) return 'Annulleret'
  return msg || 'Det virkede ikke. Prøv igen.'
}

export async function signInWithPasskey() {
  if (!supabase) throw new Error('Ingen forbindelse')
  const { error } = await supabase.auth.signInWithPasskey()
  if (error) throw new Error(passkeyError(error))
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
