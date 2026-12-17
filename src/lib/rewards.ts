// Stjerner, streaks, badges og belønninger til rutinerne.
// Bygget efter systemet på home.bronimo.dk (chores.js), men på Kolmers' rutiner:
// hvert punkt giver stjerner, hele dage giver streaks, og alt regnes ud fra historikken,
// så det synker mellem enheder og kan rettes. Kun bonusser, indløsninger og veksling gemmes som posteringer.
import { getAll, getOne, put, remove } from './store'
import { addDays, nowMinutes, toMinutes, todayIso, weekdayIndex } from './dates'
import { uid } from './id'
import type { CustomBadge, FamilyGoal, Person, Reward, RewardSettings, Routine, RoutineCheck, StarTx } from './types'

export const DEFAULT_REWARDS: RewardSettings = {
  mode: 'badges', offFor: [], morningDeadline: null, morningBonus: 3,
  streakEvery: 7, streakBonus: 5, familyGoalOn: true, exchange: { stars: 10, kr: 5 },
}

export const REWARD_SUGGESTIONS: Omit<Reward, 'id' | 'order'>[] = [
  { title: 'Vælg aftensmad', emoji: '🍕', cost: 30, personId: null },
  { title: '30 min. ekstra skærmtid', emoji: '🎮', cost: 20, personId: null },
  { title: 'Vælg familiefilm', emoji: '🎬', cost: 25, personId: null },
  { title: 'Bliv oppe 30 min. længere', emoji: '🌙', cost: 40, personId: null },
  { title: 'Is-tur', emoji: '🍦', cost: 50, personId: null },
  { title: 'Biograftur', emoji: '🍿', cost: 150, personId: null },
]

export function rewardSettings(): RewardSettings {
  return { ...DEFAULT_REWARDS, ...(getOne('settings', 'main')?.rewards ?? {}) }
}

export function isPlaying(p: Person | undefined, rs = rewardSettings()): boolean {
  return !!p && rs.mode !== 'off' && !rs.offFor.includes(p.id)
}

export const stepStars = (s: { stars?: number }) => (typeof s.stars === 'number' ? s.stars : 1)

// ---------- Statistik ----------

export interface Stats {
  streak: number
  best: number
  /** Optjente stjerner (punkter + positive posteringer) */
  earned: number
  balance: number
  points: number
  perStep: Record<string, number>
  okDays: number
  activeDays: number
  weekendDays: number
  maxDay: number
  kinds: number
  fullBySlot: Record<string, number>
  /** Optjent siden familiemålet startede */
  sinceGoal: number
  doneToday: boolean
}

type DayState = 'ok' | 'miss' | 'none' | 'open'

function dayState(date: string, mine: Routine[], checks: Map<string, RoutineCheck>, today: string): DayState {
  const wd = weekdayIndex(date)
  const active = mine.filter((r) => r.steps.length > 0 && r.days.includes(wd))
  if (active.length === 0) return 'none'
  const all = active.every((r) => {
    const done = checks.get(`${date}|${r.id}`)?.done ?? []
    return r.steps.every((s) => done.includes(s.id))
  })
  if (all) return 'ok'
  return date === today ? 'open' : 'miss'
}

export function statsOf(personId: string, today = todayIso()): Stats {
  const routines = getAll('routines').filter((r) => r.personId === personId)
  const byId = new Map(routines.map((r) => [r.id, r]))
  const allChecks = getAll('checks').filter((c) => byId.has(c.routineId))
  const checks = new Map(allChecks.map((c) => [c.id, c]))
  const tx = getAll('stars').filter((t) => t.personId === personId)
  const goal = activeFamilyGoal()

  let points = 0; let stepStarsSum = 0; let sinceGoal = 0
  const perStep: Record<string, number> = {}
  const perDay: Record<string, number> = {}
  const fullBySlot: Record<string, number> = {}
  for (const c of allChecks) {
    const r = byId.get(c.routineId)!
    let dayStars = 0
    for (const sid of c.done) {
      const st = r.steps.find((s) => s.id === sid)
      if (!st) continue
      points++
      dayStars += stepStars(st)
      perStep[`${r.id}|${sid}`] = (perStep[`${r.id}|${sid}`] ?? 0) + 1
      perDay[c.date] = (perDay[c.date] ?? 0) + 1
    }
    stepStarsSum += dayStars
    if (goal && c.date >= goal.startedAt.slice(0, 10)) sinceGoal += dayStars
    if (r.steps.length > 0 && r.steps.every((s) => c.done.includes(s.id))) fullBySlot[r.slot] = (fullBySlot[r.slot] ?? 0) + 1
  }
  const bonus = tx.filter((t) => t.stars > 0)
  const earned = stepStarsSum + bonus.reduce((a, t) => a + t.stars, 0)
  if (goal) sinceGoal += bonus.filter((t) => t.createdAt >= goal.startedAt).reduce((a, t) => a + t.stars, 0)
  const balance = stepStarsSum + tx.reduce((a, t) => a + t.stars, 0)

  const days = Object.keys(perDay).sort()
  let streak = 0; let best = 0; let okDays = 0
  if (days.length) {
    let run = 0
    for (let d = days[0]; d <= today; d = addDays(d, 1)) {
      const st = dayState(d, routines, checks, today)
      if (st === 'ok') { run++; okDays++; best = Math.max(best, run) } else if (st === 'miss') run = 0
    }
    // Nuværende streak: i dag tæller med når alt er klaret, men bryder ikke før dagen er omme
    const t = dayState(today, routines, checks, today)
    streak = t === 'ok' ? 1 : 0
    for (let d = addDays(today, -1), n = 0; d >= days[0] && n < 1000; d = addDays(d, -1), n++) {
      const st = dayState(d, routines, checks, today)
      if (st === 'miss') break
      if (st === 'ok') streak++
    }
  }
  return {
    streak, best, earned, balance, points, perStep, okDays,
    activeDays: days.length,
    weekendDays: days.filter((d) => { const w = weekdayIndex(d); return w === 0 || w === 6 }).length,
    maxDay: Math.max(0, ...Object.values(perDay)),
    kinds: Object.keys(perStep).length,
    fullBySlot, sinceGoal,
    doneToday: dayState(today, routines, checks, today) === 'ok',
  }
}

// ---------- Badges ----------

export type Tier = '' | 'bronze' | 'silver' | 'gold' | 'diamond' | 'custom'
export interface Badge { key: string; emoji: string; title: string; have: number; need: number; got: boolean; tier: Tier }

const TIERS: [number, Tier][] = [[10, 'bronze'], [25, 'silver'], [50, 'gold'], [100, 'diamond']]

export function badgesOf(personId: string, st = statsOf(personId), rs = rewardSettings()): Badge[] {
  const list: Badge[] = []
  const add = (key: string, emoji: string, title: string, have: number, need: number, tier: Tier = '') =>
    list.push({ key, emoji, title, have: Math.min(have, need), need, got: have >= need, tier })
  add('first', '⭐', 'Første punkt', st.points, 1)
  ;([[3, '🔥', '3 dage i træk', 'bronze'], [7, '🏆', 'En hel uge i træk', 'silver'], [14, '🚀', '14 dage i træk', 'gold'], [30, '👑', 'Månedsmester', 'diamond']] as const)
    .forEach(([n, e, t, tier]) => add(`streak${n}`, e, t, st.best, n, tier))
  if (st.best >= 30) ([[60, '🌋', '60 dage i træk'], [100, '🦸', '100 dage i træk']] as const).forEach(([n, e, t]) => add(`streak${n}`, e, t, st.best, n, 'diamond'))
  add('morning', '🌅', 'Morgenhelt: 10 hele morgener', st.fullBySlot.morning ?? 0, 10, 'gold')
  add('afterschool', '🏡', 'Efter skole-helt: 10 gange', st.fullBySlot.afterschool ?? 0, 10, 'silver')
  add('evening', '🌙', 'Godnathelt: 10 hele aftener', st.fullBySlot.evening ?? 0, 10, 'silver')
  add('weekend', '🏖️', 'Weekendkriger: 10 weekenddage', st.weekendDays, 10, 'gold')
  add('busy', '⚡', 'Lynet: 10 punkter på én dag', st.maxDay, 10, 'silver')
  add('allround', '🌈', 'Alsidig: 10 forskellige punkter', st.kinds, 10, 'bronze')
  ;([[10, '✅', 'Fuldt hus: alt klaret 10 dage', 'bronze'], [50, '🏅', 'Fuldt hus: alt klaret 50 dage', 'gold']] as const)
    .forEach(([n, e, t, tier]) => add(`okdays${n}`, e, t, st.okDays, n, tier))
  ;([[30, '📅', 'Flittig: aktiv 30 dage', 'silver'], [100, '🗓️', 'Trofast: aktiv 100 dage', 'diamond']] as const)
    .forEach(([n, e, t, tier]) => add(`active${n}`, e, t, st.activeDays, n, tier))
  if (rs.mode === 'stars') {
    ;([[100, '💯', 'Stjernesamler: 100 ⭐', 'silver'], [250, '🌠', 'Stjerneregn: 250 ⭐', 'gold'], [500, '💎', 'Stjernekonge: 500 ⭐', 'diamond'], [1000, '🪐', 'Galakse: 1000 ⭐', 'diamond']] as const)
      .forEach(([n, e, t, tier]) => add(`earned${n}`, e, t, st.earned, n, tier))
    if (rs.familyGoalOn && activeFamilyGoal()) add('team', '🤝', 'Holdspiller: 25 ⭐ til familiemålet', st.sinceGoal, 25, 'silver')
  } else {
    ;([[100, '💯', '100 punkter klaret', 'silver'], [500, '💎', '500 punkter klaret', 'diamond']] as const)
      .forEach(([n, e, t, tier]) => add(`points${n}`, e, t, st.points, n, tier))
  }
  const KIND: Record<string, number> = { points: st.points, streak: st.best, days: st.activeDays, weekend: st.weekendDays }
  getAll('badges').filter((b) => !b.personId || b.personId === personId).forEach((b: CustomBadge) => {
    if (b.kind === 'step' && !b.stepKey) return
    const have = b.kind === 'step' ? (st.perStep[b.stepKey!] ?? 0) : (KIND[b.kind] ?? 0)
    add(`custom${b.id}-${b.need}`, b.emoji, b.title, have, b.need, 'custom')
  })
  // Niveauer pr. punkt: 10/25/50/100 × "Børst tænder"
  for (const r of getAll('routines').filter((x) => x.personId === personId)) {
    for (const s of r.steps) {
      const n = st.perStep[`${r.id}|${s.id}`] ?? 0
      const i = TIERS.findIndex(([need]) => n < need)
      const reached = i === -1 ? TIERS.length : i
      if (reached > 0) add(`step${r.id}|${s.id}-${TIERS[reached - 1][0]}`, s.emoji, `${TIERS[reached - 1][0]} × ${s.text}`, n, TIERS[reached - 1][0], TIERS[reached - 1][1])
      if (reached < TIERS.length && n > 0) add(`step${r.id}|${s.id}-${TIERS[reached][0]}`, s.emoji, `${TIERS[reached][0]} × ${s.text}`, n, TIERS[reached][0], TIERS[reached][1])
    }
  }
  return list
}

// ---------- Familiemål ----------

export function activeFamilyGoal(): FamilyGoal | null {
  const goals = getAll('family_goals').sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  return goals[0] ?? null
}

export function familyProgress(people: Person[]) {
  const goal = activeFamilyGoal()
  if (!goal) return null
  const rs = rewardSettings()
  const per: Record<string, number> = {}
  for (const p of people) if (isPlaying(p, rs)) per[p.id] = statsOf(p.id).sinceGoal
  const total = Object.values(per).reduce((a, b) => a + b, 0)
  return { goal, per, total, ready: total >= goal.target }
}

export function startFamilyGoal(title: string, emoji: string, target: number) {
  put('family_goals', { id: uid('fg'), title, emoji, target, startedAt: new Date().toISOString(), doneAt: null })
}

// ---------- Posteringer ----------

function addTx(t: Omit<StarTx, 'createdAt'>) {
  put('stars', { ...t, createdAt: new Date().toISOString() })
}

export function giveStars(personId: string, stars: number, note: string) {
  addTx({ id: uid('st'), personId, date: todayIso(), stars, kind: 'manual', note })
}

export function redeem(personId: string, reward: Reward) {
  addTx({ id: uid('st'), personId, date: todayIso(), stars: -reward.cost, kind: 'redeem', note: `${reward.emoji} ${reward.title}`, rewardId: reward.id })
  const p = getOne('people', personId)
  if (p?.rewardGoalId === reward.id) put('people', { ...p, rewardGoalId: null })
}

/** Veksler stjerner til lommepenge (i hele "pakker" efter kursen) */
export function exchange(personId: string, packs: number) {
  const rs = rewardSettings()
  if (!rs.exchange || packs <= 0) return
  const stars = packs * rs.exchange.stars
  const kr = packs * rs.exchange.kr
  addTx({ id: uid('st'), personId, date: todayIso(), stars: -stars, kind: 'exchange', note: `Vekslet til ${kr} kr.` })
  put('money_tx', { id: uid('m'), personId, pot: 'spend', amount: kr, note: `⭐ ${stars} stjerner vekslet`, date: todayIso() })
}

export function undoTx(id: string) {
  remove('stars', id)
}

export function rewardsFor(personId: string): Reward[] {
  return getAll('rewards').filter((r) => !r.personId || r.personId === personId).sort((a, b) => a.cost - b.cost || a.order - b.order)
}

export function goalOf(p: Person): Reward | null {
  const list = rewardsFor(p.id)
  if (p.rewardGoalId) { const g = list.find((r) => r.id === p.rewardGoalId); if (g) return g }
  const bal = statsOf(p.id).balance
  return list.find((r) => r.cost > bal) ?? list[list.length - 1] ?? null
}

// ---------- Efter en afkrydsning ----------

/**
 * Kaldes efter hvert tryk på et punkt. Giver eller fjerner bonusser for morgenfrist og streak,
 * og returnerer beskeder om nye badges og bonusser til fejringen.
 */
export function afterToggle(personId: string, routine: Routine, date: string, before: Badge[]): string[] {
  const rs = rewardSettings()
  const p = getOne('people', personId)
  if (!isPlaying(p, rs)) return []
  const msgs: string[] = []
  const today = todayIso()
  if (rs.mode === 'stars' && date === today) {
    // Morgenfrist
    if (routine.slot === 'morning') {
      const id = `mb|${date}|${personId}`
      const done = getOne('checks', `${date}|${routine.id}`)?.done ?? []
      const complete = routine.steps.length > 0 && routine.steps.every((s) => done.includes(s.id))
      const dl = toMinutes(rs.morningDeadline)
      if (!complete) { if (getOne('stars', id)) remove('stars', id) }
      else if (dl !== null && rs.morningBonus > 0 && !getOne('stars', id)) {
        if (nowMinutes() <= dl) {
          addTx({ id, personId, date, stars: rs.morningBonus, kind: 'morning', note: `Klar inden ${rs.morningDeadline}` })
          msgs.push(`⏰ Klar inden ${rs.morningDeadline}: +${rs.morningBonus} ⭐`)
        } else msgs.push(`Det blev efter ${rs.morningDeadline}, så ingen morgenbonus i dag.`)
      }
    }
    // Streak-bonus
    const id = `sb|${date}|${personId}`
    const st = statsOf(personId, today)
    if (!st.doneToday) { if (getOne('stars', id)) remove('stars', id) }
    else if (rs.streakBonus > 0 && rs.streakEvery > 0 && st.streak > 0 && st.streak % rs.streakEvery === 0 && !getOne('stars', id)) {
      addTx({ id, personId, date, stars: rs.streakBonus, kind: 'streak', note: `${st.streak} dage i træk` })
      msgs.push(`🔥 ${st.streak} dage i træk: +${rs.streakBonus} ⭐ bonus!`)
    }
  }
  const had = new Set(before.filter((b) => b.got).map((b) => b.key))
  for (const b of badgesOf(personId)) if (b.got && !had.has(b.key)) msgs.push(`${b.emoji} Nyt badge: ${b.title}`)
  return msgs
}
