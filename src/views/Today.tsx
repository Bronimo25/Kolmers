import { useState } from 'react'
import { DayHeader } from '../components/DayHeader'
import { Viewer } from '../components/Attachments'
import { RoutineCard } from '../components/RoutineCard'
import { Avatar } from '../components/ui'
import { useAgenda } from '../lib/agenda'
import { usePeople, usePeopleMap, useToday, useNow } from '../lib/hooks'
import { useCollection } from '../lib/store'
import { activeOn, currentSlot, SLOTS } from '../lib/routines'
import { addDays, MONTHS, parseIso, toMinutes } from '../lib/dates'
import { TodoRow } from './Todos'
import type { Tab } from '../App'
import type { Attachment } from '../lib/types'

export function Today({ go }: { go: (t: Tab) => void }) {
  const [viewing, setViewing] = useState<Attachment | null>(null)
  const today = useToday()
  const now = useNow(60000)
  const people = usePeople()
  const map = usePeopleMap()
  const { byDate } = useAgenda(today, addDays(today, 2))
  const routines = useCollection('routines')
  const todos = useCollection('todos')
  const meals = useCollection('meals')
  const year = useCollection('yearwheel')
  const slot = currentSlot(now.getHours() * 60 + now.getMinutes())
  const slotInfo = SLOTS.find((s) => s.id === slot)!
  const nowMin = now.getHours() * 60 + now.getMinutes()

  const items = byDate[today] ?? []
  const tomorrow = byDate[addDays(today, 1)] ?? []
  const kidsRoutines = people
    .map((p) => ({ p, r: routines.find((r) => r.personId === p.id && r.slot === slot && activeOn(r, today)) }))
    .filter((x) => x.r)
  const dueTodos = todos.filter((t) => !t.done && t.due && t.due <= today).sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''))
  const meal = meals.find((m) => m.date === today)
  const month = parseIso(today).getMonth() + 1
  const yearOpen = year.filter((y) => y.month === month && !y.doneYears.includes(parseIso(today).getFullYear()))

  return (
    <div className="view today-view">
      <DayHeader date={today} />
      <div className="today-grid">
        <section className="card">
          <h2>📅 I dag</h2>
          {items.length === 0 && <p className="muted">Ingen aftaler i dag. En rolig dag 🌿</p>}
          <ul className="agenda">
            {items.map((i) => {
              const past = i.start && (toMinutes(i.end) ?? (toMinutes(i.start)! + 60)) < nowMin && (toMinutes(i.end) ?? 9999) > (toMinutes(i.start) ?? 0)
              return (
                <li key={i.key} className={`agenda-item kind-${i.kind} ${past ? 'past' : ''}`} style={{ ['--c' as string]: i.kind === 'event' ? (map[i.personIds[0]]?.color ?? '#a39a8c') : i.color }}>
                  <span className={`agenda-time ${i.start ? '' : 'allday'}`}>{i.start ?? 'Hele dagen'}</span>
                  <span className="agenda-title">
                    {i.kind === 'shift' ? `💼 ${map[i.personIds[0]]?.name ?? ''}: ${i.title}` : `${i.emoji ? i.emoji + ' ' : ''}${i.title}`}
                    {i.end && <span className="muted small"> · til {i.end}</span>}
                    {i.event?.attachments?.map((a) => (
                      <button key={a.id} className="att-mini" onClick={() => setViewing(a)} aria-label={`Vis ${a.name}`}>📎</button>
                    ))}
                  </span>
                  <span className="agenda-who">
                    {i.personIds.length === 0 ? <span title="Fælles">🏠</span> : i.personIds.map((id) => map[id] && <Avatar key={id} person={map[id]} size={26} />)}
                  </span>
                </li>
              )
            })}
          </ul>
          {tomorrow.length > 0 && (
            <div className="tomorrow">
              <h4>I morgen</h4>
              {tomorrow.slice(0, 4).map((i) => (
                <div key={i.key} className="small">{i.start ?? '•'} {i.kind === 'shift' ? `${map[i.personIds[0]]?.name}: ${i.title}` : i.title}</div>
              ))}
              {tomorrow.length > 4 && <button className="link-btn" onClick={() => go('kalender')}>+{tomorrow.length - 4} mere</button>}
            </div>
          )}
        </section>

        <section className="today-routines">
          <h2 className="section-title">{slotInfo.emoji} {slotInfo.label}</h2>
          {kidsRoutines.length === 0 && <div className="card muted">Ingen rutiner lige nu.</div>}
          <div className="today-routine-list">
            {kidsRoutines.map(({ p, r }) => <RoutineCard key={r!.id} routine={r!} person={p} date={today} compact />)}
          </div>
        </section>

        <section className="today-side">
          <button className="card meal-card" onClick={() => go('mad')}>
            <div className="small muted">Aftensmad</div>
            {meal ? <div className="meal-today"><span className="meal-emoji">{meal.emoji}</span><span>{meal.dish}</span></div> : <div className="muted">Ingen ret valgt endnu · tryk her</div>}
          </button>
          <div className="card">
            <h2>✅ Husk i dag</h2>
            {dueTodos.length === 0 && <p className="muted">Intet at huske i dag.</p>}
            {dueTodos.slice(0, 6).map((t) => <TodoRow key={t.id} todo={t} compact />)}
            {dueTodos.length > 6 && <button className="link-btn" onClick={() => go('todo')}>+{dueTodos.length - 6} mere</button>}
          </div>
          {yearOpen.length > 0 && (
            <button className="card year-peek" onClick={() => go('aarshjul')}>
              <div className="small muted">Årshjul · {MONTHS[month - 1]}</div>
              {yearOpen.slice(0, 3).map((y) => <div key={y.id}>{y.emoji} {y.title}</div>)}
              {yearOpen.length > 3 && <div className="small muted">+{yearOpen.length - 3} mere</div>}
            </button>
          )}
        </section>
      </div>
      {viewing && <Viewer att={viewing} onClose={() => setViewing(null)} />}
    </div>
  )
}
