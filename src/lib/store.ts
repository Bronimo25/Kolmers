// Lokal-først datalager.
// Alt gemmes straks i localStorage, så tavlen virker uden net og uden login.
// Når familien er logget ind, spejles hver ændring til Supabase-tabellen `home_items`
// (én række pr. element), og ændringer fra andre enheder kommer ind via realtime.
import { useSyncExternalStore } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { CollectionName, Collections } from './types'
import { addDays, todayIso } from './dates'

interface Row { data: unknown; deleted: boolean; updated_at: string }
type State = Record<string, Record<string, Row>>

export type SyncStatus = 'local' | 'syncing' | 'online' | 'offline' | 'error'

const LS_KEY = 'kolmers:data:v1'
const LS_META = 'kolmers:meta:v1'

interface Meta { linkedFamily: string | null; pending: string[] }

let state: State = {}
let meta: Meta = { linkedFamily: null, pending: [] }
const pending = new Set<string>()
const versions: Record<string, number> = {}
const snapshots: Record<string, { v: number; items: unknown[] }> = {}
const listeners = new Set<() => void>()
let familyId: string | null = null
let status: SyncStatus = 'local'
let statusMsg = ''
let channel: RealtimeChannel | null = null
let flushTimer: ReturnType<typeof setTimeout> | null = null

function load() {
  try {
    state = JSON.parse(localStorage.getItem(LS_KEY) || '{}')
    meta = { linkedFamily: null, pending: [], ...JSON.parse(localStorage.getItem(LS_META) || '{}') }
    meta.pending.forEach((k) => pending.add(k))
  } catch {
    state = {}
  }
}
load()

let saveTimer: ReturnType<typeof setTimeout> | null = null
function persist() {
  if (saveTimer) return
  saveTimer = setTimeout(() => {
    saveTimer = null
    meta.pending = [...pending]
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state))
      localStorage.setItem(LS_META, JSON.stringify(meta))
    } catch (e) {
      console.warn('Kunne ikke gemme lokalt', e)
    }
  }, 150)
}

function bump(coll: string) {
  versions[coll] = (versions[coll] ?? 0) + 1
  versions.__status = (versions.__status ?? 0) + 1
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

export function isEmpty(): boolean {
  return Object.values(state).every((c) => Object.keys(c).length === 0)
}

export function getAll<K extends CollectionName>(coll: K): Collections[K][] {
  const v = versions[coll] ?? 0
  const snap = snapshots[coll]
  if (snap && snap.v === v) return snap.items as Collections[K][]
  const rows = state[coll] ?? {}
  const items = Object.values(rows).filter((r) => !r.deleted).map((r) => r.data) as Collections[K][]
  snapshots[coll] = { v, items }
  return items
}

export function getOne<K extends CollectionName>(coll: K, id: string): Collections[K] | undefined {
  const r = state[coll]?.[id]
  return r && !r.deleted ? (r.data as Collections[K]) : undefined
}

export function useCollection<K extends CollectionName>(coll: K): Collections[K][] {
  return useSyncExternalStore(subscribe, () => getAll(coll))
}

export function useOne<K extends CollectionName>(coll: K, id: string): Collections[K] | undefined {
  useSyncExternalStore(subscribe, () => versions[coll] ?? 0)
  return getOne(coll, id)
}

function write(coll: string, id: string, data: unknown, deleted: boolean) {
  state[coll] ??= {}
  state[coll][id] = { data, deleted, updated_at: new Date().toISOString() }
  pending.add(`${coll}\u0000${id}`)
  persist()
  bump(coll)
  scheduleFlush()
}

export function put<K extends CollectionName>(coll: K, item: Collections[K]) {
  write(coll, (item as { id: string }).id, item, false)
}

export function remove(coll: CollectionName, id: string) {
  const cur = state[coll]?.[id]
  write(coll, id, cur?.data ?? {}, true)
}

/** Bruges kun ved første opstart: fyld standarddata ind uden at markere dem som ændringer */
export function seed(data: Partial<{ [K in CollectionName]: Collections[K][] }>) {
  const stamp = new Date(0).toISOString()
  for (const [coll, items] of Object.entries(data)) {
    state[coll] ??= {}
    for (const item of items as { id: string }[]) state[coll][item.id] = { data: item, deleted: false, updated_at: stamp }
    bump(coll)
  }
  persist()
}

// ---------- Synkronisering ----------

export function useSyncStatus(): { status: SyncStatus; message: string; familyId: string | null; pending: number } {
  useSyncExternalStore(subscribe, () => versions.__status ?? 0)
  return { status, message: statusMsg, familyId, pending: pending.size }
}

function setStatus(s: SyncStatus, msg = '') {
  status = s
  statusMsg = msg
  versions.__status = (versions.__status ?? 0) + 1
  listeners.forEach((l) => l())
}

function scheduleFlush(delay = 400) {
  if (!familyId || !supabase) return
  if (flushTimer) clearTimeout(flushTimer)
  flushTimer = setTimeout(flush, delay)
}

async function flush() {
  flushTimer = null
  if (!familyId || !supabase || pending.size === 0) return
  const keys = [...pending]
  const rows = keys.map((k) => {
    const [collection, id] = k.split('\u0000')
    const r = state[collection][id]
    return { family_id: familyId, collection, id, data: r.data, deleted: r.deleted, updated_at: r.updated_at }
  })
  setStatus('syncing')
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await supabase.from('home_items').upsert(rows.slice(i, i + 200))
    if (error) {
      setStatus(navigator.onLine ? 'error' : 'offline', error.message)
      flushTimer = setTimeout(flush, 15000)
      return
    }
  }
  keys.forEach((k) => {
    // Kun fjern, hvis den ikke er ændret igen imens
    const [c, id] = k.split('\u0000')
    const sent = rows.find((r) => r.collection === c && r.id === id)
    if (sent && state[c][id].updated_at === sent.updated_at) pending.delete(k)
  })
  persist()
  setStatus('online')
  if (pending.size) scheduleFlush()
}

interface RemoteRow { collection: string; id: string; data: unknown; deleted: boolean; updated_at: string }

function applyRemote(r: RemoteRow): boolean {
  const key = `${r.collection}\u0000${r.id}`
  const cur = state[r.collection]?.[r.id]
  if (cur && (cur.updated_at >= r.updated_at || pending.has(key))) return false
  state[r.collection] ??= {}
  state[r.collection][r.id] = { data: r.data, deleted: r.deleted, updated_at: r.updated_at }
  return true
}

async function pullAll(fid: string): Promise<RemoteRow[]> {
  if (!supabase) return []
  const out: RemoteRow[] = []
  const since = addDays(todayIso(), -14)
  for (const part of ['main', 'checks'] as const) {
    for (let from = 0; ; from += 1000) {
      let q = supabase.from('home_items').select('collection,id,data,deleted,updated_at').eq('family_id', fid)
      q = part === 'main' ? q.neq('collection', 'checks') : q.eq('collection', 'checks').gte('id', since)
      const { data, error } = await q.order('collection').order('id').range(from, from + 999)
      if (error) throw error
      out.push(...(data as RemoteRow[]))
      if (!data || data.length < 1000) break
    }
  }
  return out
}

/** Forbind lageret til en familie i Supabase */
export async function connect(fid: string) {
  if (!supabase) return
  // Send ventende ændringer til den familie, de hører til, før der skiftes
  if (familyId && familyId !== fid && pending.size) await flush()
  if (familyId && familyId !== fid) pending.clear()
  familyId = fid
  setStatus('syncing')
  try {
    const remote = await pullAll(fid)
    if (meta.linkedFamily !== fid) {
      if (remote.filter((r) => !r.deleted).length === 0 && meta.linkedFamily === null) {
        // Første gang tavlen kobles til en ny, tom familie: send alt det lokale op
        for (const [coll, rows] of Object.entries(state)) for (const id of Object.keys(rows)) pending.add(`${coll}\u0000${id}`)
        for (const rows of Object.values(state)) for (const r of Object.values(rows)) r.updated_at = new Date().toISOString()
      } else {
        // Familien har allerede data (eller vi skifter familie): brug skyens udgave
        state = {}
        pending.clear()
        remote.forEach(applyRemote)
      }
      meta.linkedFamily = fid
    } else {
      remote.forEach(applyRemote)
    }
    Object.keys({ ...state, ...versions }).forEach((c) => { versions[c] = (versions[c] ?? 0) + 1 })
    persist()
    listeners.forEach((l) => l())
    await flush()
    setStatus('online')
  } catch (e) {
    setStatus('error', e instanceof Error ? e.message : String(e))
  }

  channel?.unsubscribe()
  channel = supabase
    .channel(`home_items:${fid}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'home_items', filter: `family_id=eq.${fid}` }, (payload) => {
      const r = payload.new as RemoteRow
      if (r && r.collection && applyRemote(r)) {
        persist()
        bump(r.collection)
      }
    })
    .subscribe()
}

export function disconnect() {
  channel?.unsubscribe()
  channel = null
  familyId = null
  setStatus('local')
}

/** Hent igen fra skyen, fx når tavlen vågner */
export async function refresh() {
  if (!familyId || !supabase) return
  try {
    const remote = await pullAll(familyId)
    const touched = new Set<string>()
    remote.forEach((r) => { if (applyRemote(r)) touched.add(r.collection) })
    if (touched.size) { persist(); touched.forEach(bump) }
    await flush()
    setStatus('online')
  } catch (e) {
    setStatus(navigator.onLine ? 'error' : 'offline', e instanceof Error ? e.message : String(e))
  }
}

export function exportAll(): string {
  return JSON.stringify(state, null, 2)
}

export function importAll(json: string) {
  const parsed = JSON.parse(json) as State
  for (const [coll, rows] of Object.entries(parsed)) {
    for (const [id, r] of Object.entries(rows)) write(coll, id, r.data, r.deleted)
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => scheduleFlush(0))
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh() })
}
