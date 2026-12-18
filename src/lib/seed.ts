// Startdata første gang tavlen åbnes. Alt kan rettes under Indstillinger og i de enkelte faner.
import type { Person, Routine, Settings, Todo, YearItem, MoneySetup, MoneyGoal, ShiftPreset } from './types'
import { addDays, startOfWeek, todayIso } from './dates'
import { isEmpty, seed } from './store'
import { DEFAULT_REWARDS, REWARD_SUGGESTIONS } from './rewards'

export const PALETTE = ['#e07a5f', '#3d8a7a', '#6b7fd7', '#e2a93b', '#b8607e', '#5a9a4a', '#8a6fb8', '#4a8fb8']

export const DEFAULT_PRESETS: ShiftPreset[] = [
  { id: 'dag', name: 'Dagvagt', short: 'Dag', start: '07:00', end: '15:00', color: '#e2a93b' },
  { id: 'aften', name: 'Aftenvagt', short: 'Aften', start: '15:00', end: '23:00', color: '#d0794f' },
  { id: 'nat', name: 'Nattevagt', short: 'Nat', start: '23:00', end: '07:00', color: '#5b6aa8' },
  { id: 'fri', name: 'Fri', short: 'Fri', start: null, end: null, color: '#6aa36f' },
]

const step = (id: string, emoji: string, text: string) => ({ id, emoji, text })
const WEEKDAYS = [1, 2, 3, 4, 5]
const ALL = [0, 1, 2, 3, 4, 5, 6]

function kidRoutines(personId: string, prefix: string, short = false): Routine[] {
  return [
    {
      id: `${prefix}-morgen`, personId, slot: 'morning', title: 'Godmorgen', days: WEEKDAYS, order: 0,
      steps: [
        step('m1', '👕', 'Tøj på'),
        step('m2', '🥣', 'Spis morgenmad'),
        step('m3', '🪥', 'Børst tænder'),
        step('m4', '🎒', 'Madpakke i tasken'),
      ],
    },
    {
      id: `${prefix}-hjem`, personId, slot: 'afterschool', title: 'Hjem fra skole', days: WEEKDAYS, order: 1,
      steps: short
        ? [step('h1', '🧼', 'Vask hænder'), step('h2', '🎒', 'Tøm din taske'), step('h3', '🍎', 'Frugt og pause')]
        : [
          step('h1', '🧼', 'Vask hænder'),
          step('h2', '🎒', 'Tøm din taske'),
          step('h3', '🍱', 'Madkasse i køkkenet'),
          step('h4', '🍎', 'Frugt og pause'),
          step('h5', '✏️', 'Lektier'),
        ],
    },
    {
      id: `${prefix}-aften`, personId, slot: 'evening', title: 'Godnat', days: ALL, order: 2,
      steps: [
        step('a1', '🛁', 'Vask dig'),
        step('a2', '😴', 'Nattøj på'),
        step('a3', '🪥', 'Børst tænder'),
        step('a4', '📖', 'Læs eller hør historie'),
      ],
    },
  ]
}

export function seedIfEmpty() {
  if (!isEmpty()) return
  const t = todayIso()
  const people: Person[] = [
    { id: 'christina', name: 'Christina', emoji: '👩', color: PALETTE[0], role: 'adult', order: 0, inCalendar: true },
    { id: 'mikkel', name: 'Mikkel', emoji: '👨', color: PALETTE[1], role: 'adult', order: 1, inCalendar: true },
    { id: 'andreas', name: 'Andreas', emoji: '🧒', color: PALETTE[2], role: 'child', order: 2, inCalendar: true },
    { id: 'anton', name: 'Anton', emoji: '👦', color: PALETTE[3], role: 'child', order: 3, inCalendar: true },
  ]
  // Næste tirsdag til skraldespanden, som eksempel
  const mon = startOfWeek(t)
  let trash = addDays(mon, 1)
  if (trash < t) trash = addDays(trash, 7)
  const todos: Todo[] = [
    { id: 'skrald', title: 'Skraldespand ud til vejen', emoji: '🗑️', personId: 'mikkel', due: trash, repeat: 'week', done: false, createdAt: t },
    { id: 'gave', title: 'Køb gave til mormor', emoji: '🎁', personId: null, due: null, repeat: 'none', done: false, createdAt: t },
    { id: 'blomster', title: 'Vand blomster', emoji: '🪴', personId: 'andreas', due: t, repeat: 'week', done: false, createdAt: t },
    { id: 'sengetoj', title: 'Skift sengetøj', emoji: '🛏️', personId: null, due: addDays(t, 3), repeat: 'twoweeks', done: false, createdAt: t },
  ]
  const y = (id: string, month: number, emoji: string, title: string, note = ''): YearItem => ({ id, month, emoji, title, note, doneYears: [] })
  const yearwheel: YearItem[] = [
    y('y1', 1, '🧾', 'Gennemgå abonnementer og faste udgifter'),
    y('y2', 1, '⛷️', 'Planlæg vinterferien', 'Vinterferie er typisk uge 7 eller 8'),
    y('y3', 2, '🎭', 'Fastelavn: kostumer og tønde'),
    y('y4', 3, '🧾', 'Tjek årsopgørelsen på skat.dk'),
    y('y5', 3, '🕐', 'Sommertid sidste søndag i marts'),
    y('y6', 4, '🚗', 'Skift til sommerdæk', 'Efter påske, når nattefrosten er væk'),
    y('y7', 4, '🌱', 'Forårsklar have og cykler'),
    y('y8', 5, '☀️', 'Book sommerferie og pas til børnene'),
    y('y9', 6, '🔥', 'Sankthans 23. juni'),
    y('y10', 6, '🎓', 'Sommerafslutning i skolen'),
    y('y11', 7, '🏖️', 'Sommerferie'),
    y('y12', 8, '🎒', 'Skolestart: skoletaske, penalhus, idrætstøj'),
    y('y13', 8, '🧥', 'Tjek størrelser på regntøj og gummistøvler'),
    y('y14', 9, '📸', 'Skolefoto og forældremøder'),
    y('y15', 10, '🚗', 'Skift til vinterdæk', 'Senest 1. november'),
    y('y16', 10, '🍂', 'Efterårsferie (uge 42)'),
    y('y17', 10, '🕐', 'Vintertid sidste søndag i oktober'),
    y('y18', 11, '🧤', 'Tjek vintertøj: flyverdragt, hue, vanter'),
    y('y19', 11, '🍂', 'Rens tagrender'),
    y('y20', 11, '📝', 'Ønskesedler til jul'),
    y('y21', 12, '🎄', 'Julegaver og julekalendere'),
    y('y22', 12, '🧾', 'Tjek forskudsopgørelsen for næste år'),
  ]
  const money_setup: MoneySetup[] = [
    { id: 'andreas', weekly: 30, savePct: 20, lastPaid: null },
    { id: 'anton', weekly: 20, savePct: 20, lastPaid: null },
  ]
  const money_goals: MoneyGoal[] = [
    { id: 'goal-andreas', personId: 'andreas', title: 'Noget at spare op til', emoji: '🎯', target: 300 },
  ]
  const settings: Settings = {
    id: 'main', familyName: 'Kolmers', pin: '', shiftPresets: DEFAULT_PRESETS, feedPeople: {},
    weatherPlace: null, workPersonIds: ['mikkel'], dayStart: 6, dayEnd: 22, idleReturnMinutes: 5, mealPrefs: '', mealPersons: 4,
    rewards: DEFAULT_REWARDS, aiDocs: false,
  }
  seed({
    people,
    routines: [...kidRoutines('andreas', 'andreas'), ...kidRoutines('anton', 'anton', true)],
    todos,
    yearwheel,
    money_setup,
    money_goals,
    settings: [settings],
    rewards: REWARD_SUGGESTIONS.map((r, i) => ({ ...r, id: `rw${i + 1}`, order: i })),
    family_goals: [{ id: 'fg1', title: 'Pizzaaften', emoji: '🍕', target: 150, startedAt: new Date().toISOString(), doneAt: null }],
  })
}
