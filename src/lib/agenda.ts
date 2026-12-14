import { useMemo } from 'react'
import { useCollection } from './store'
import { useSettings } from './hooks'
import { useIcal, localParts } from './ical'
import { addDays, daysBetween, parseIso, toMinutes } from './dates'
import type { CalEvent, Shift } from './types'

export interface AgendaItem {
  key: string
  date: string
  title: string
  emoji?: string
  start: string | null
  end: string | null
  personIds: string[]
  kind: 'event' | 'ical' | 'shift'
  color?: string
  source?: string
  event?: CalEvent
  shift?: Shift
}

export function sortAgenda(a: AgendaItem, b: AgendaItem): number {
  if (!a.start && b.start) return -1
  if (a.start && !b.start) return 1
  return (toMinutes(a.start) ?? 0) - (toMinutes(b.start) ?? 0) || a.title.localeCompare(b.title)
}

function expandEvent(e: CalEvent, from: string, to: string, out: AgendaItem[]) {
  const push = (date: string) => out.push({
    key: `ev:${e.id}:${date}`, date, title: e.title, emoji: e.emoji, start: e.start, end: e.end,
    personIds: e.personIds ?? [], kind: 'event', event: e,
  })
  if (e.repeat !== 'weekly') {
    if (e.date >= from && e.date < to) push(e.date)
    return
  }
  let d = e.date
  if (d < from) d = addDays(d, Math.ceil(daysBetween(d, from) / 7) * 7)
  for (; d < to; d = addDays(d, 7)) {
    if (e.repeatUntil && d > e.repeatUntil) break
    if (!e.skip?.includes(d)) push(d)
  }
}

/** Alle punkter i tidsrummet [from, to) grupperet pr. dato */
export function useAgenda(from: string, to: string): { byDate: Record<string, AgendaItem[]>; icalLoading: boolean; icalFailed: number } {
  const events = useCollection('events')
  const shifts = useCollection('shifts')
  const settings = useSettings()
  const ical = useIcal(from, to)

  const byDate = useMemo(() => {
    const out: AgendaItem[] = []
    for (const e of events) expandEvent(e, from, to, out)

    for (const s of shifts) {
      if (s.date < from || s.date >= to) continue
      const p = settings.shiftPresets.find((x) => x.id === s.presetId)
      out.push({
        key: `sh:${s.id}`, date: s.date, title: s.title || p?.name || 'Arbejde', start: s.start, end: s.end,
        personIds: [s.personId], kind: 'shift', color: p?.color ?? '#8a8f98', shift: s,
      })
    }

    for (const ev of ical.events) {
      const personId = settings.feedPeople[ev.feedId]
      const personIds = personId ? [personId] : []
      const base = { title: ev.title, personIds, kind: 'ical' as const, color: ev.feed.color, source: ev.feed.name }
      if (ev.all_day) {
        const first = localParts(ev.starts_at).date
        const endDate = ev.ends_at ? localParts(ev.ends_at).date : addDays(first, 1)
        for (let d = first, n = 0; (d < endDate || n === 0) && n < 60; d = addDays(d, 1), n++) {
          if (d >= from && d < to) out.push({ ...base, key: `ic:${ev.id}:${d}`, date: d, start: null, end: null })
        }
      } else {
        const st = localParts(ev.starts_at)
        const en = ev.ends_at ? localParts(ev.ends_at) : null
        if (st.date >= from && st.date < to) {
          out.push({ ...base, key: `ic:${ev.id}`, date: st.date, start: st.time, end: en ? en.time : null })
        }
      }
    }

    const grouped: Record<string, AgendaItem[]> = {}
    for (const i of out) (grouped[i.date] ??= []).push(i)
    Object.values(grouped).forEach((l) => l.sort(sortAgenda))
    return grouped
  }, [events, shifts, ical.events, settings.shiftPresets, settings.feedPeople, from, to])

  return { byDate, icalLoading: ical.loading, icalFailed: ical.failed }
}

export function timeLabel(i: { start: string | null; end: string | null }): string {
  if (!i.start) return 'Hele dagen'
  return i.end ? `${i.start}–${i.end}` : i.start
}

export function isWeekend(date: string): boolean {
  const d = parseIso(date).getDay()
  return d === 0 || d === 6
}
