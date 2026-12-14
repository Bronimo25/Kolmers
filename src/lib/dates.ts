// Små dato-hjælpere. Alle datoer håndteres som lokale "YYYY-MM-DD"-strenge og "HH:MM"-tider.

export const WEEKDAYS = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag']
export const WEEKDAYS_SHORT = ['søn', 'man', 'tir', 'ons', 'tor', 'fre', 'lør']
export const MONTHS = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december']
export const MONTHS_SHORT = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']

const pad = (n: number) => String(n).padStart(2, '0')

export function iso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function todayIso(): string {
  return iso(new Date())
}

export function addDays(s: string, n: number): string {
  const d = parseIso(s)
  d.setDate(d.getDate() + n)
  return iso(d)
}

export function addMonths(s: string, n: number): string {
  const d = parseIso(s)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + n)
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, last))
  return iso(d)
}

/** Mandag i ugen for datoen */
export function startOfWeek(s: string): string {
  const d = parseIso(s)
  const dow = (d.getDay() + 6) % 7
  return addDays(s, -dow)
}

export function weekdayIndex(s: string): number {
  return parseIso(s).getDay()
}

/** ISO 8601 ugenummer */
export function weekNumber(s: string): number {
  const d = parseIso(s)
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  return Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

export function longDate(s: string): string {
  const d = parseIso(s)
  return `${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

export function shortDate(s: string): string {
  const d = parseIso(s)
  return `${d.getDate()}. ${MONTHS_SHORT[d.getMonth()]}`
}

export function relativeDay(s: string, today = todayIso()): string {
  const diff = daysBetween(today, s)
  if (diff === 0) return 'I dag'
  if (diff === 1) return 'I morgen'
  if (diff === -1) return 'I går'
  if (diff > 1 && diff < 7) return cap(WEEKDAYS[weekdayIndex(s)])
  return `${cap(WEEKDAYS_SHORT[weekdayIndex(s)])} ${shortDate(s)}`
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000)
}

export function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function nowMinutes(): number {
  const d = new Date()
  return d.getHours() * 60 + d.getMinutes()
}

export function toMinutes(t: string | null | undefined): number | null {
  if (!t) return null
  const m = t.match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return null
  return +m[1] * 60 + +m[2]
}

export function fromMinutes(m: number): string {
  const h = Math.floor(m / 60) % 24
  return `${pad(h)}:${pad(m % 60)}`
}

export type Season = 'vinter' | 'forår' | 'sommer' | 'efterår'

export function seasonOf(s: string): Season {
  const m = parseIso(s).getMonth()
  if (m === 11 || m <= 1) return 'vinter'
  if (m <= 4) return 'forår'
  if (m <= 7) return 'sommer'
  return 'efterår'
}

export type DayPart = 'nat' | 'morgen' | 'formiddag' | 'eftermiddag' | 'aften'

export function dayPart(min = nowMinutes()): DayPart {
  if (min < 5 * 60 || min >= 22 * 60) return 'nat'
  if (min < 9 * 60) return 'morgen'
  if (min < 12 * 60) return 'formiddag'
  if (min < 17 * 60 + 30) return 'eftermiddag'
  return 'aften'
}

export function formatKr(n: number): string {
  return `${n.toLocaleString('da-DK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} kr.`
}
