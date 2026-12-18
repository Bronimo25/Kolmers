export type Role = 'adult' | 'child'

export interface Person {
  id: string
  name: string
  emoji: string
  color: string
  role: Role
  order: number
  /** Vises som kolonne i kalenderen */
  inCalendar: boolean
  /** Belønning barnet sparer op til (null = næste belønning) */
  rewardGoalId?: string | null
}

export interface CalEvent {
  id: string
  title: string
  date: string // YYYY-MM-DD
  start: string | null // HH:MM, null = hele dagen
  end: string | null
  personIds: string[] // tom = hele familien / fælles
  note?: string
  emoji?: string
  repeat?: 'none' | 'weekly'
  repeatUntil?: string | null
  /** Datoer hvor en ugentlig gentagelse er aflyst */
  skip?: string[]
  /** Vedhæftede billeder og pdf'er (filerne ligger i Supabase Storage) */
  attachments?: Attachment[]
}

export interface Attachment {
  id: string
  /** Sti i bucket kolmers-files: `${familyId}/${id}.jpg` */
  path: string
  name: string
  mime: string
  size: number
  addedAt: string
}

export interface ShiftPreset {
  id: string
  name: string
  short: string
  start: string | null
  end: string | null
  color: string
}

export interface Shift {
  id: string // `${personId}|${date}`
  personId: string
  date: string
  presetId: string | null
  title?: string
  start: string | null
  end: string | null
}

export type RoutineSlot = 'morning' | 'afterschool' | 'evening'

export interface RoutineStep {
  id: string
  text: string
  emoji: string
  /** Stjerner for punktet (standard 1) */
  stars?: number
}

export interface Routine {
  id: string
  personId: string
  slot: RoutineSlot
  title: string
  steps: RoutineStep[]
  /** Ugedage hvor rutinen gælder, 0 = søndag */
  days: number[]
  order: number
}

/** Afkrydsning for én rutine på én dag. id = `${date}|${routineId}` */
export interface RoutineCheck {
  id: string
  date: string
  routineId: string
  done: string[]
}

export type RepeatEvery = 'none' | 'day' | 'week' | 'twoweeks' | 'month'

export interface Todo {
  id: string
  title: string
  emoji?: string
  personId: string | null
  due: string | null
  repeat: RepeatEvery
  done: boolean
  doneAt?: string | null
  lastDoneBy?: string | null
  createdAt: string
}

export interface YearItem {
  id: string
  month: number // 1-12
  title: string
  emoji: string
  note?: string
  /** År hvor punktet er klaret */
  doneYears: number[]
}

export type Pot = 'spend' | 'save'

export interface MoneyTx {
  id: string
  personId: string
  pot: Pot
  amount: number // positiv = ind, negativ = ud
  note: string
  date: string
}

export interface MoneyGoal {
  id: string
  personId: string
  title: string
  emoji: string
  target: number
}

export interface MoneySetup {
  id: string // = personId
  weekly: number
  savePct: number
  lastPaid: string | null
}

export interface Settings {
  id: 'main'
  familyName: string
  pin: string
  shiftPresets: ShiftPreset[]
  /** iCal-kalender-id → person-id (tom = fælles) */
  feedPeople: Record<string, string>
  weatherPlace: { name: string; lat: number; lon: number } | null
  workPersonIds: string[]
  dayStart: number // time
  dayEnd: number
  idleReturnMinutes: number
  mealPrefs: string
  mealPersons: number
  rewards: RewardSettings
  /** Claude læser vedhæftninger og foreslår note, to do'er og aftaler (standard fra) */
  aiDocs: boolean
}

/** off = kun flueben, badges = streaks og badges, stars = stjerner, belønninger og mål */
export type RewardMode = 'off' | 'badges' | 'stars'

export interface RewardSettings {
  mode: RewardMode
  /** Personer der ikke er med */
  offFor: string[]
  /** Morgenfrist, null = slået fra */
  morningDeadline: string | null
  morningBonus: number
  streakEvery: number
  streakBonus: number
  familyGoalOn: boolean
  /** Veksling til lommepenge: `stars` stjerner = `kr` kr., null = slået fra */
  exchange: { stars: number; kr: number } | null
}

/** Stjerneposteringer ud over afkrydsninger: bonus, håndgivne, indløste og vekslede */
export interface StarTx {
  id: string
  personId: string
  date: string
  stars: number
  kind: 'morning' | 'streak' | 'manual' | 'redeem' | 'exchange'
  note: string
  rewardId?: string
  createdAt: string
}

export interface Reward {
  id: string
  title: string
  emoji: string
  cost: number
  personId: string | null
  order: number
}

export type BadgeKind = 'step' | 'points' | 'streak' | 'days' | 'weekend'

export interface CustomBadge {
  id: string
  title: string
  emoji: string
  kind: BadgeKind
  /** `${routineId}|${stepId}` når kind = step */
  stepKey?: string
  need: number
  personId: string | null
}

export interface FamilyGoal {
  id: string
  title: string
  emoji: string
  target: number
  startedAt: string
  doneAt: string | null
}

export interface Ingredient { name: string; quantity: string; category: string }

export interface Meal {
  id: string // = dato
  date: string
  dish: string
  emoji: string
  description: string
  minutes: number
  ingredients: Ingredient[]
  steps: string[]
  source: 'ai' | 'manual'
}

export interface ShoppingItem {
  id: string
  name: string
  quantity: string
  category: string
  done: boolean
  source: 'manual' | 'meal'
  mealDate?: string
  createdAt: string
}

export interface Collections {
  people: Person
  events: CalEvent
  shifts: Shift
  routines: Routine
  checks: RoutineCheck
  todos: Todo
  yearwheel: YearItem
  money_tx: MoneyTx
  money_goals: MoneyGoal
  money_setup: MoneySetup
  settings: Settings
  meals: Meal
  shopping: ShoppingItem
  stars: StarTx
  rewards: Reward
  badges: CustomBadge
  family_goals: FamilyGoal
}

export type CollectionName = keyof Collections
