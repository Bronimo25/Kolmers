import { put } from './store'
import { addDays, addMonths, relativeDay, todayIso } from './dates'
import type { RepeatEvery, Todo } from './types'
import { toast } from '../components/ui'

export const REPEAT_LABEL: Record<RepeatEvery, string> = {
  none: 'Én gang', day: 'Hver dag', week: 'Hver uge', twoweeks: 'Hver 2. uge', month: 'Hver måned',
}

export function nextDue(due: string, every: RepeatEvery): string {
  if (every === 'day') return addDays(due, 1)
  if (every === 'week') return addDays(due, 7)
  if (every === 'twoweeks') return addDays(due, 14)
  if (every === 'month') return addMonths(due, 1)
  return due
}

export function completeTodo(t: Todo) {
  const today = todayIso()
  if (t.repeat !== 'none') {
    let next = nextDue(t.due ?? today, t.repeat)
    while (next <= today) next = nextDue(next, t.repeat)
    put('todos', { ...t, due: next, doneAt: today })
    toast(`Klaret! ${t.emoji ?? ''} Næste gang: ${relativeDay(next).toLowerCase()}`)
  } else {
    put('todos', { ...t, done: true, doneAt: today })
    toast('Klaret! ✓')
  }
}

export function undoTodo(t: Todo) {
  put('todos', { ...t, done: false, doneAt: null })
}
