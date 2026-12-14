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
