// "Voksen-lås": hvis der er sat en PIN under Indstillinger, kræver redigering af
// rutiner, lommepenge og indstillinger koden. Børnene kan stadig krydse af.
import { useSyncExternalStore } from 'react'
import { getOne } from './store'

let unlockedUntil = 0
let asking: null | ((ok: boolean) => void) = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

function pin(): string {
  return getOne('settings', 'main')?.pin ?? ''
}

export function isUnlocked(): boolean {
  return !pin() || Date.now() < unlockedUntil
}

/** Kør handlingen, evt. efter PIN */
export function withAdult(fn: () => void) {
  if (isUnlocked()) { fn(); return }
  asking = (ok) => { if (ok) fn() }
  emit()
}

export function usePinRequest(): boolean {
  return useSyncExternalStore(subscribe, () => asking !== null)
}

export function answerPin(code: string | null): boolean {
  const cb = asking
  if (code === null) { asking = null; emit(); cb?.(false); return true }
  if (code !== pin()) return false
  unlockedUntil = Date.now() + 10 * 60000
  asking = null
  emit()
  cb?.(true)
  return true
}

export function lockNow() {
  unlockedUntil = 0
  emit()
}
