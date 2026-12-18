import { useEffect, useMemo, useState } from 'react'
import { getOne, put, useCollection, useOne } from './store'
import type { Person, Settings } from './types'
import { DEFAULT_PRESETS } from './seed'
import { DEFAULT_REWARDS } from './rewards'
import { todayIso } from './dates'

const DEFAULT_SETTINGS: Settings = {
  id: 'main', familyName: 'Kolmers', pin: '', shiftPresets: DEFAULT_PRESETS, feedPeople: {},
  weatherPlace: null, workPersonIds: [], dayStart: 6, dayEnd: 22, idleReturnMinutes: 5, mealPrefs: '', mealPersons: 4,
  rewards: DEFAULT_REWARDS, aiDocs: false,
}

export function useSettings(): Settings {
  const s = useOne('settings', 'main')
  return useMemo(() => ({ ...DEFAULT_SETTINGS, ...(s ?? {}), rewards: { ...DEFAULT_REWARDS, ...(s?.rewards ?? {}) } }), [s])
}

export function updateSettings(patch: Partial<Settings>) {
  const cur = getOne('settings', 'main') ?? DEFAULT_SETTINGS
  put('settings', { ...DEFAULT_SETTINGS, ...cur, ...patch, id: 'main' })
}

export function usePeople(): Person[] {
  const people = useCollection('people')
  return useMemo(() => [...people].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)), [people])
}

export function usePeopleMap(): Record<string, Person> {
  const people = usePeople()
  return useMemo(() => Object.fromEntries(people.map((p) => [p.id, p])), [people])
}

/** Opdaterer hvert minut (eller oftere) så ur og "nu" følger med */
export function useNow(intervalMs = 30000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

export function useToday(): string {
  const now = useNow(60000)
  return useMemo(() => todayIso(), [now]) // eslint-disable-line react-hooks/exhaustive-deps
}
