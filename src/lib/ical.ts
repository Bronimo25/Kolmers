// Eksterne kalendere (Viggo, Google, Apple/iCloud …) som skrivebeskyttede iCal-links.
// Links gemmes i Smartfamilies `calendar_feeds`-tabel, og hentes gennem den eksisterende
// edge function `calendar-feeds`, som kan læse links uden browserens CORS-begrænsninger.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'

export interface Feed { id: string; name: string; url: string; color: string }

export interface IcalEvent {
  id: string
  feedId: string
  title: string
  starts_at: string
  ends_at: string | null
  all_day: boolean
  feed: { name: string; color: string }
}

const CACHE_KEY = 'kolmers:ical:v1'
interface CacheEntry { at: number; events: IcalEvent[]; failed: number }
const mem = new Map<string, CacheEntry>()
try {
  const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') as Record<string, CacheEntry>
  Object.entries(saved).forEach(([k, v]) => mem.set(k, v))
} catch { /* tom cache */ }

function saveCache() {
  const recent = [...mem.entries()].sort((a, b) => b[1].at - a[1].at).slice(0, 6)
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(recent))) } catch { /* fuld */ }
}

let feedsVersion = 0
const feedSubs = new Set<() => void>()
export function feedsChanged() {
  feedsVersion++
  mem.clear()
  feedSubs.forEach((f) => f())
}

/** Henter iCal-begivenheder for et tidsrum (fra/til som YYYY-MM-DD, til eksklusiv) */
export function useIcal(from: string, to: string): { events: IcalEvent[]; failed: number; loading: boolean } {
  const { session, family } = useAuth()
  const key = `${family?.id ?? ''}|${from}|${to}`
  const [, force] = useState(0)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const f = () => force((n) => n + 1)
    feedSubs.add(f)
    return () => { feedSubs.delete(f) }
  }, [])

  useEffect(() => {
    if (!supabase || !session || !family) return
    const hit = mem.get(key)
    if (hit && Date.now() - hit.at < 10 * 60000) return
    let cancelled = false
    setLoading(true)
    const fromD = new Date(from + 'T00:00:00')
    const toD = new Date(to + 'T00:00:00')
    Promise.all([
      supabase.functions.invoke('calendar-feeds', { body: { from: fromD.toISOString(), to: toD.toISOString(), family_id: family.id } }),
      supabase.from('calendar_feeds').select('id').eq('family_id', family.id),
    ])
      .then(([{ data, error }, feedRes]) => {
        if (cancelled) return
        if (!error && data) {
          // En hjælper kan se flere familiers kalendere: vis kun den valgte families
          const mine = new Set((feedRes.data ?? []).map((f: { id: string }) => f.id))
          const events = (data.events as Omit<IcalEvent, 'feedId'>[]).map((e) => ({ ...e, feedId: e.id.split(':')[0] })).filter((e) => mine.has(e.feedId))
          mem.set(key, { at: Date.now(), events, failed: data.failed ?? 0 })
          saveCache()
        }
      })
      .finally(() => { if (!cancelled) { setLoading(false); force((n) => n + 1) } })
    return () => { cancelled = true }
  }, [key, session, family, from, to, feedsVersion]) // eslint-disable-line react-hooks/exhaustive-deps

  const hit = mem.get(key)
  return { events: hit?.events ?? [], failed: hit?.failed ?? 0, loading }
}

export async function listFeeds(familyId: string): Promise<Feed[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from('calendar_feeds').select('id,name,url,color').eq('family_id', familyId).order('created_at')
  if (error) throw new Error(error.message)
  return data as Feed[]
}

export async function addFeed(familyId: string, name: string, url: string, color: string) {
  if (!supabase) return
  const clean = url.trim().replace(/^webcal:\/\//i, 'https://')
  if (!/^https:\/\//i.test(clean)) throw new Error('Linket skal starte med https:// eller webcal://')
  const { error } = await supabase.from('calendar_feeds').insert({ family_id: familyId, name: name.trim(), url: clean, color })
  if (error) throw new Error(error.message)
  feedsChanged()
}

export async function deleteFeed(id: string) {
  if (!supabase) return
  const { error } = await supabase.from('calendar_feeds').delete().eq('id', id)
  if (error) throw new Error(error.message)
  feedsChanged()
}

/** Lokal dato (YYYY-MM-DD) og klokkeslæt for et ISO-tidspunkt */
export function localParts(isoTs: string): { date: string; time: string } {
  const d = new Date(isoTs)
  const p = (n: number) => String(n).padStart(2, '0')
  return { date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, time: `${p(d.getHours())}:${p(d.getMinutes())}` }
}
