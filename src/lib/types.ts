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
}

export type CollectionName = keyof Collections
