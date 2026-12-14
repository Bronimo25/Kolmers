import { getOne, put } from './store'
import { nowMinutes, weekdayIndex } from './dates'
import type { Routine, RoutineSlot } from './types'

export const SLOTS: { id: RoutineSlot; label: string; emoji: string }[] = [
  { id: 'morning', label: 'Morgen', emoji: '🌅' },
  { id: 'afterschool', label: 'Efter skole', emoji: '🏡' },
  { id: 'evening', label: 'Aften', emoji: '🌙' },
]

export function currentSlot(min = nowMinutes()): RoutineSlot {
  if (min < 10 * 60) return 'morning'
  if (min < 17 * 60 + 30) return 'afterschool'
  return 'evening'
}

export function activeOn(r: Routine, date: string): boolean {
  return r.days.includes(weekdayIndex(date))
}

export function checkId(date: string, routineId: string) {
  return `${date}|${routineId}`
}

export function doneSteps(date: string, routineId: string): string[] {
  return getOne('checks', checkId(date, routineId))?.done ?? []
}

export function toggleStep(date: string, routineId: string, stepId: string): boolean {
  const cur = doneSteps(date, routineId)
  const on = !cur.includes(stepId)
  put('checks', { id: checkId(date, routineId), date, routineId, done: on ? [...cur, stepId] : cur.filter((s) => s !== stepId) })
  return on
}
